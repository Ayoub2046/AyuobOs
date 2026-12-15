import type { Request, Response } from 'express';
import { getAdmin } from './supabase.js';
import { sendFcmPushToTokens } from './firebaseAdmin.js';
import { listPushTokensForUser, removeInvalidPushTokens } from './pushTokenStore.js';
import { listTrackersAndLogs } from './trackerStore.js';

export type MotivationKind =
  | 'habit'
  | 'project'
  | 'task'
  | 'subtask'
  | 'milestone'
  | 'goal'
  | 'university'
  | 'learning'
  | 'research'
  | 'focus'
  | 'achievement';

export interface MotivationEvent {
  kind: MotivationKind;
  title: string;
  link: string;
  extra?: string;
  logDate?: string;
  durationMinutes?: number;
}

function getRequestOrigin(req: Request): string | undefined {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '').split(',')[0].trim().toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (host && proto === 'https') return `https://${host}`;
  return undefined;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function firstNameOf(fullName?: string | null): string {
  const clean = (fullName || '').trim();
  if (!clean) return 'Champion';
  const first = clean.split(/\s+/)[0];
  return first || 'Champion';
}

function buildMotivationCopy(
  event: MotivationEvent,
  name: string,
  habitStats?: { done: number; total: number; allDone: boolean },
): { title: string; body: string; badgeLabel: string } {
  const item = event.title.trim() || 'your item';

  switch (event.kind) {
    case 'habit': {
      if (habitStats && habitStats.allDone && habitStats.total > 0) {
        return {
          title: `100% Daily Habits Complete! 🏆`,
          body: `Incredible discipline, ${name}! You crushed all ${habitStats.total}/${habitStats.total} habits today — including "${item}". Keep this unstoppable streak alive!`,
          badgeLabel: '100% Streak 🏆',
        };
      }
      const progressText =
        habitStats && habitStats.total > 0
          ? `${habitStats.done}/${habitStats.total} habits checked today! `
          : '';
      const lines = [
        `${progressText}Way to stay consistent, ${name}! Small daily wins build an extraordinary life.`,
        `${progressText}Awesome discipline, ${name}! Every check strengthens your streak and momentum.`,
        `${progressText}You showed up today, ${name}! Champions are built one checked box at a time.`,
        `${progressText}Momentum unlocked, ${name}! Keep going — your future self will thank you.`,
      ];
      return {
        title: `Habit Checked: ${item} 🔥`,
        body: pick(lines),
        badgeLabel: 'Daily Habit Win 🔥',
      };
    }

    case 'project': {
      const lines = [
        `Massive milestone, ${name}! Finishing "${item}" proves your vision and execution power. Take a breath, celebrate, and level up!`,
        `Outstanding finish, ${name}! "${item}" is complete — this is how builders make real impact.`,
        `You shipped "${item}", ${name}! Turning ideas into completed projects is your superpower.`,
      ];
      return {
        title: `Project Completed: ${item} 🚀`,
        body: pick(lines),
        badgeLabel: 'Project Shipped 🚀',
      };
    }

    case 'task': {
      const lines = [
        `Great execution, ${name}! "${item}" is off your list — keep that unstoppable momentum rolling.`,
        `Nice work, ${name}! One more win locked in. Every completed task moves your biggest goals forward.`,
        `Crushed it, ${name}! Consistency beats perfection — on to the next win!`,
      ];
      return {
        title: `Task Completed: ${item} ✅`,
        body: pick(lines),
        badgeLabel: 'Task Crushed ✅',
      };
    }

    case 'subtask': {
      const lines = [
        `Step complete, ${name}! "${item}" is done — step by step, big work gets finished fast.`,
        `Smooth progress, ${name}! Checking off "${item}" keeps your momentum sharp.`,
      ];
      return {
        title: `Step Done: ${item} ⚡`,
        body: pick(lines),
        badgeLabel: 'Progress Step ⚡',
      };
    }

    case 'milestone': {
      const lines = [
        `Major checkpoint cleared, ${name}! Unlocking "${item}" brings the finish line even closer.`,
        `Brilliant work, ${name}! "${item}" is complete — keep riding this wave of focus!`,
      ];
      return {
        title: `Milestone Unlocked: ${item} 🎯`,
        body: pick(lines),
        badgeLabel: 'Milestone 🎯',
      };
    }

    case 'goal': {
      const lines = [
        `You set the target and hit it, ${name}! Achieving "${item}" is proof of your dedication. Time to dream even bigger!`,
        `Goal conquered, ${name}! "${item}" is officially done — celebrate this victory!`,
      ];
      return {
        title: `Goal Achieved: ${item} 🏆`,
        body: pick(lines),
        badgeLabel: 'Goal Achieved 🏆',
      };
    }

    case 'university': {
      const lines = [
        `Academic win, ${name}! Finishing "${item}"${event.extra ? ` (${event.extra})` : ''} pushes your excellence forward.`,
        `Great study execution, ${name}! "${item}" is complete — knowledge + consistency always wins!`,
      ];
      return {
        title: `University Win: ${item} 🎓`,
        body: pick(lines),
        badgeLabel: 'Study Win 🎓',
      };
    }

    case 'learning': {
      const lines = [
        `Level up, ${name}! Completing "${item}" compounds your skills every single day.`,
        `New mastery unlocked, ${name}! Finishing "${item}" is an investment that pays forever.`,
      ];
      return {
        title: `Learning Completed: ${item} 📚`,
        body: pick(lines),
        badgeLabel: 'Skill Level Up 📚',
      };
    }

    case 'research': {
      const lines = [
        `Outstanding scholarly progress, ${name}! Completing "${item}" creates lasting impact.`,
        `Research milestone reached, ${name}! Your curiosity and discipline are paying off.`,
      ];
      return {
        title: `Research Milestone: ${item} 🔬`,
        body: pick(lines),
        badgeLabel: 'Research Win 🔬',
      };
    }

    case 'focus': {
      const mins = event.durationMinutes ? `${event.durationMinutes} minutes` : 'a deep work session';
      const lines = [
        `Pure focus, ${name}! You completed ${mins} of distraction-free work. Discipline wins every time.`,
        `Locked in, ${name}! ${mins} logged — deep focus is how extraordinary work gets built.`,
      ];
      return {
        title: `Deep Focus Complete! ⏱️`,
        body: pick(lines),
        badgeLabel: 'Focus Session ⏱️',
      };
    }

    case 'achievement':
    default: {
      return {
        title: `Achievement Unlocked: ${item} ⭐`,
        body: `Celebrate your hard work, ${name}! Every milestone adds to your legacy.`,
        badgeLabel: 'Achievement ⭐',
      };
    }
  }
}

/**
 * Fires an instant motivational celebration alert:
 * 1. Sends a HIGH-priority Firebase push to all registered devices (phone + PC)
 * 2. Saves a notification entry in Supabase Postgres
 * 3. Attaches the X-Ayuob-Motivation header so the active UI immediately animates the celebration popup
 */
export async function celebrateCompletion(
  req: Request,
  res: Response,
  event: MotivationEvent,
): Promise<void> {
  try {
    const db = getAdmin();
    const userId = req.userId;
    if (!userId) return;

    const [settingsRes, profileRes, deviceRecords] = await Promise.all([
      db.from('user_settings').select('notification_preferences').eq('user_id', userId).maybeSingle(),
      db.from('profiles').select('full_name').eq('user_id', userId).maybeSingle(),
      listPushTokensForUser(userId).catch(() => []),
    ]);

    const rawPrefs =
      settingsRes.data?.notification_preferences && typeof settingsRes.data.notification_preferences === 'object'
        ? (settingsRes.data.notification_preferences as Record<string, unknown>)
        : {};
    if (rawPrefs.motivation_alerts === false) return;

    let habitStats: { done: number; total: number; allDone: boolean } | undefined;
    if (event.kind === 'habit' && event.logDate && /^\d{4}-\d{2}-\d{2}$/.test(event.logDate)) {
      try {
        const month = event.logDate.slice(0, 7);
        const trackerData = await listTrackersAndLogs(userId, month);
        const [y, m, d] = event.logDate.split('-').map(Number);
        const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
        const scheduled = trackerData.trackers.filter((t) => t.active && t.assigned_days.includes(dow));
        const doneSet = new Set(
          trackerData.logs.filter((l) => l.completed && l.log_date === event.logDate).map((l) => l.tracker_id),
        );
        const done = scheduled.filter((t) => doneSet.has(t.id)).length;
        const total = scheduled.length;
        habitStats = { done, total, allDone: total > 0 && done >= total };
      } catch {
        // Non-fatal
      }
    }

    const firstName = firstNameOf((profileRes.data as { full_name?: string | null } | null)?.full_name);
    const copy = buildMotivationCopy(event, firstName, habitStats);

    // Attach header for immediate animated in-app celebration popup (before res.json runs)
    if (!res.headersSent) {
      const headerPayload = encodeURIComponent(
        JSON.stringify({
          title: copy.title,
          message: copy.body,
          type: 'motivation',
          link: event.link,
          badgeLabel: copy.badgeLabel,
        }),
      );
      res.setHeader('X-Ayuob-Motivation', headerPayload);
    }

    const tokens = deviceRecords.map((d) => d.token);
    const origin = getRequestOrigin(req);

    // Save notification & dispatch HIGH-priority FCM push in parallel (awaited so Vercel serverless completes both)
    const [, pushRes] = await Promise.all([
      db.from('notifications').insert({
        user_id: userId,
        type: 'goal_reminder',
        title: copy.title,
        message: copy.body,
        link: event.link,
        read: false,
      }),
      tokens.length > 0
        ? sendFcmPushToTokens(tokens, {
            title: copy.title,
            body: copy.body,
            link: event.link,
            type: 'motivation',
            tag: `ayuob-motivation-${event.kind}-${Date.now()}`,
            urgent: true,
            origin,
          })
        : Promise.resolve(null),
    ]);

    if (pushRes && pushRes.invalidTokens.length > 0) {
      await removeInvalidPushTokens(userId, pushRes.invalidTokens).catch(() => undefined);
    }
  } catch (err) {
    // Motivation alerts must never break normal user writes
    console.warn('[motivation] alert skipped:', err instanceof Error ? err.message : err);
  }
}

const COMPLETED_STATUSES = new Set(['completed', 'published', 'submitted', 'done']);

export function isCompletionWrite(table: string, original: Record<string, unknown>): boolean {
  if (table === 'focus_sessions' || table === 'learning_sessions' || table === 'achievements') return true;
  if (original.completed === true) return true;
  if (Number(original.progress) >= 100) return true;
  if (typeof original.status === 'string' && COMPLETED_STATUSES.has(original.status.trim().toLowerCase())) {
    return true;
  }
  return false;
}

function wasAlreadyCompleted(row: Record<string, unknown> | null): boolean {
  if (!row) return false;
  if (row.completed === true) return true;
  if (typeof row.status === 'string' && COMPLETED_STATUSES.has(row.status.trim().toLowerCase())) return true;
  if (typeof row.progress === 'number' && row.progress >= 100) return true;
  return false;
}

/**
 * Automatically detects newly completed records across genericCrud tables and fires
 * a tailored motivation celebration alert.
 */
export async function maybeCelebrateGenericCrud(
  req: Request,
  res: Response,
  table: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  original: Record<string, unknown>,
  mode: 'create' | 'update',
): Promise<void> {
  const id = String(after.id ?? '');
  const title = String(after.name ?? after.title ?? '').trim();

  if (mode === 'create') {
    if (table === 'focus_sessions' && after.completed === true && after.session_type === 'focus') {
      await celebrateCompletion(req, res, {
        kind: 'focus',
        title: title || 'Deep Focus Session',
        link: '/focus',
        durationMinutes: Number(after.duration_minutes) || undefined,
      });
    } else if (table === 'learning_sessions') {
      const mins = Number(after.duration_minutes) || 0;
      await celebrateCompletion(req, res, {
        kind: 'learning',
        title: title || (mins > 0 ? `${mins}m Study Session` : 'Study Session'),
        link: '/learning',
      });
    } else if (table === 'achievements') {
      await celebrateCompletion(req, res, {
        kind: 'achievement',
        title: title || 'New Achievement',
        link: '/achievements',
      });
    }
    return;
  }

  // Update mode: only celebrate newly completed transitions
  if (!isCompletionWrite(table, original)) return;
  if (wasAlreadyCompleted(before)) return;

  const isNowComplete =
    after.completed === true ||
    Number(after.progress) >= 100 ||
    (typeof after.status === 'string' && COMPLETED_STATUSES.has(after.status.trim().toLowerCase()));
  if (!isNowComplete) return;

  switch (table) {
    case 'projects':
      await celebrateCompletion(req, res, { kind: 'project', title: title || 'Project', link: `/projects/${id}` });
      return;
    case 'tasks':
      await celebrateCompletion(req, res, { kind: 'task', title: title || 'Task', link: `/tasks/${id}` });
      return;
    case 'goals':
      await celebrateCompletion(req, res, { kind: 'goal', title: title || 'Goal', link: '/goals' });
      return;
    case 'project_milestones':
      await celebrateCompletion(req, res, {
        kind: 'milestone',
        title: title || 'Project Milestone',
        link: after.project_id ? `/projects/${String(after.project_id)}` : '/projects',
      });
      return;
    case 'goal_milestones':
      await celebrateCompletion(req, res, { kind: 'milestone', title: title || 'Goal Milestone', link: '/goals' });
      return;
    case 'learning_paths':
    case 'courses':
      await celebrateCompletion(req, res, { kind: 'learning', title: title || 'Course', link: '/learning' });
      return;
    case 'research_projects':
    case 'research_papers':
    case 'research_experiments':
      await celebrateCompletion(req, res, { kind: 'research', title: title || 'Research', link: '/research' });
      return;
    case 'focus_sessions':
      if (after.session_type === 'focus') {
        await celebrateCompletion(req, res, {
          kind: 'focus',
          title: 'Deep Focus Session',
          link: '/focus',
          durationMinutes: Number(after.duration_minutes) || undefined,
        });
      }
      return;
    default:
      return;
  }
}
