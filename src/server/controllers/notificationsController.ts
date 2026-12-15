import type { Request, Response } from 'express';
import { z } from 'zod';
import { genericCrud } from './generic.js';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse } from '../utils/validate.js';
import { notificationCreate, notificationUpdate } from '../validators/schemas.js';
import { getFirebaseAdminStatus } from '../services/firebaseAdmin.js';
import {
  listPushTokensForUser,
  listUsersWithPushTokens,
  registerPushToken,
  removePushToken,
  removePushTokenById,
} from '../services/pushTokenStore.js';
import {
  dispatchMissingWorkReminderForUser,
  getMissingWorkSnapshotForUser,
  MISSING_WORK_LINK,
  sendTestPushForUser,
  syncAndDispatchAlertsForUser,
} from '../services/pushAlertEngine.js';
import { env } from '../config/env.js';

function getRequestOrigin(req: Request): string | undefined {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '').split(',')[0].trim().toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host && proto === 'https') return `https://${host}`;
  return undefined;
}

const pushRegisterSchema = z.object({
  token: z.string().trim().min(20, 'Invalid Firebase device token').max(1024),
  device_label: z.string().trim().max(120).optional(),
});

const pushUnregisterSchema = z.object({
  token: z.string().trim().min(10).max(1024).optional(),
  id: z.string().uuid().optional(),
});

const base = genericCrud({
  table: 'notifications', entity: 'notification',
  createSchema: notificationCreate, updateSchema: notificationUpdate,
  list: {
    table: 'notifications',
    allowedSort: ['created_at'],
    defaultSort: 'created_at',
    allowedFilters: ['type', 'read'],
    searchColumns: ['title', 'message'],
    dateColumn: 'created_at',
  },
});

export const notificationsController = {
  ...base,

  async unreadCount(req: Request, res: Response) {
    const { count, error } = await getAdmin().from('notifications').select('id', { count: 'exact', head: true })
      .eq('user_id', req.userId).eq('read', false);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, { count: count ?? 0 });
  },

  async readAll(req: Request, res: Response) {
    const { error } = await getAdmin().from('notifications').update({ read: true }).eq('user_id', req.userId).eq('read', false);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, { updated: true });
  },

  /**
   * Generates reminders strictly from real database records (Daily Tracker,
   * Project Deadlines, Overdue/Due Tasks, Calendar Events, Milestones, Goals)
   * and dispatches Firebase Cloud Messaging pushes to all registered devices.
   */
  async sync(req: Request, res: Response) {
    try {
      const sendPush = req.body?.send_push !== false;
      const summary = await syncAndDispatchAlertsForUser(req.userId, {
        sendPush,
        origin: getRequestOrigin(req),
      });
      ok(res, summary);
    } catch (err) {
      throw new AppError(err instanceof Error ? err.message : 'Failed to sync reminders', 500, 'DATABASE_ERROR');
    }
  },

  /** Returns Firebase push configuration & this user's registered devices. */
  async pushStatus(req: Request, res: Response) {
    const [devices, adminStatus] = await Promise.all([
      listPushTokensForUser(req.userId),
      Promise.resolve(getFirebaseAdminStatus()),
    ]);
    ok(res, {
      webConfigured: true,
      projectId: adminStatus.projectId,
      adminConfigured: adminStatus.configured,
      adminReason: adminStatus.reason ?? null,
      deviceCount: devices.length,
      devices: devices.map((d) => ({
        id: d.id,
        device_label: d.device_label,
        token_preview: `${d.token.slice(0, 10)}…${d.token.slice(-6)}`,
        created_at: d.created_at,
        last_seen_at: d.last_seen_at,
      })),
    });
  },

  /** Registers or refreshes an FCM device token for the signed-in user. */
  async registerPush(req: Request, res: Response) {
    const values = parse(pushRegisterSchema, req.body);
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300) || null;
    const saved = await registerPushToken(
      req.userId,
      values.token,
      values.device_label || 'Web Device',
      ua,
    );
    ok(res, {
      id: saved.id,
      device_label: saved.device_label,
      registered: true,
      last_seen_at: saved.last_seen_at,
    }, undefined, 201);
  },

  /** Removes a registered FCM device token (by token or device id). */
  async unregisterPush(req: Request, res: Response) {
    const values = parse(pushUnregisterSchema, req.body ?? {});
    if (values.id) {
      await removePushTokenById(req.userId, values.id);
    } else if (values.token) {
      await removePushToken(req.userId, values.token);
    } else {
      throw new AppError('Provide token or id to unregister', 400, 'VALIDATION_ERROR');
    }
    ok(res, { removed: true });
  },

  /** Returns live breakdown of everything missing today across the entire application. */
  async missingToday(req: Request, res: Response) {
    const db = getAdmin();
    const [{ snapshot, enabled, intervalMinutes }, lastRowRes] = await Promise.all([
      getMissingWorkSnapshotForUser(req.userId),
      db
        .from('notifications')
        .select('created_at')
        .eq('user_id', req.userId)
        .eq('link', MISSING_WORK_LINK)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const lastSentAt = (lastRowRes.data as { created_at?: string } | null)?.created_at ?? null;
    const intervalMs = Math.max(1, intervalMinutes) * 60_000;
    const elapsedMs = lastSentAt ? Math.max(0, Date.now() - Date.parse(lastSentAt)) : Number.POSITIVE_INFINITY;
    const nextReminderInSeconds =
      !enabled || intervalMinutes <= 0 || snapshot.totalMissing === 0
        ? 0
        : elapsedMs >= intervalMs
          ? 0
          : Math.ceil((intervalMs - elapsedMs) / 1000);

    ok(res, {
      enabled,
      intervalMinutes,
      lastSentAt,
      nextReminderInSeconds,
      snapshot,
    });
  },

  /** Triggers an immediate or 5-minute-gated missing-work reminder push to all registered devices. */
  async remindNow(req: Request, res: Response) {
    const force = req.body?.force === true;
    const result = await dispatchMissingWorkReminderForUser(req.userId, {
      force,
      origin: getRequestOrigin(req),
    });
    ok(res, result);
  },

  /** Sends an immediate (or optionally 5s-delayed for lock-screen testing) push notification. */
  async testPush(req: Request, res: Response) {
    const rawDelay = Number(req.body?.delay_seconds ?? 0);
    const delaySec = Number.isFinite(rawDelay) ? Math.min(8, Math.max(0, Math.round(rawDelay))) : 0;
    if (delaySec > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaySec * 1000));
    }
    const result = await sendTestPushForUser(req.userId, { origin: getRequestOrigin(req) });
    ok(res, result);
  },

  /**
   * Scheduled Cron endpoint (called by Vercel Cron or external cron scheduler).
   * Scans every user who has registered FCM devices and dispatches due reminders.
   */
  async cronDispatch(req: Request, res: Response) {
    const configuredSecret = env.CRON_SECRET?.trim();
    const authHeader = String(req.headers.authorization ?? '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerSecret = String(req.headers['x-cron-secret'] ?? '').trim();
    const querySecret = String(req.query.secret ?? '').trim();
    const isVercelCron = String(req.headers['user-agent'] ?? '').toLowerCase().includes('vercel-cron');

    if (configuredSecret) {
      const provided = bearer || headerSecret || querySecret;
      if (provided !== configuredSecret) {
        throw new AppError('Unauthorized cron request', 401, 'UNAUTHORIZED');
      }
    } else if (env.NODE_ENV === 'production' && !isVercelCron) {
      throw new AppError('CRON_SECRET is required for manual cron calls in production', 401, 'UNAUTHORIZED');
    }

    const userIds = await listUsersWithPushTokens();
    const origin = getRequestOrigin(req);
    const mode = String(req.query.mode ?? '').toLowerCase();
    const force = req.query.force === '1' || req.query.force === 'true';
    const results: Array<{ userId: string; created: number; sent: number; failed: number; skipped?: boolean; error?: string }> = [];

    await Promise.all(
      userIds.map(async (userId) => {
        try {
          if (mode === 'missing-work') {
            const rem = await dispatchMissingWorkReminderForUser(userId, { force, origin });
            results.push({
              userId,
              created: rem.skipped ? 0 : 1,
              sent: rem.push.sent,
              failed: rem.push.failed,
              skipped: rem.skipped,
            });
            return;
          }

          const [syncRes, remRes] = await Promise.all([
            syncAndDispatchAlertsForUser(userId, { sendPush: true, origin }),
            dispatchMissingWorkReminderForUser(userId, { force, origin }),
          ]);
          results.push({
            userId,
            created: syncRes.created + (remRes.skipped ? 0 : 1),
            sent: syncRes.push.sent + remRes.push.sent,
            failed: syncRes.push.failed + remRes.push.failed,
          });
        } catch (err) {
          results.push({
            userId,
            created: 0,
            sent: 0,
            failed: 0,
            error: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      }),
    );

    ok(res, {
      mode: mode || 'full',
      usersProcessed: userIds.length,
      totalCreated: results.reduce((s, r) => s + r.created, 0),
      totalPushesSent: results.reduce((s, r) => s + r.sent, 0),
      adminConfigured: getFirebaseAdminStatus().configured,
      ranAt: new Date().toISOString(),
    });
  },
};
