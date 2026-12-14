import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getAdmin } from '../services/supabase.js';
import { AppError, ok } from '../utils/response.js';
import { parse } from '../utils/validate.js';

const SYNC_ACTION = 'ayuob_calendar_sync';

interface CalendarSyncConfig {
  token: string;
  default_reminder_minutes: number;
  include_tasks: boolean;
  updated_at: string;
}

const updateConfigSchema = z.object({
  default_reminder_minutes: z.number().int().min(0).max(10080).optional(),
  include_tasks: z.boolean().optional(),
});

function generateFeedToken(): string {
  return randomBytes(24).toString('hex');
}

function getRequestOrigin(req: Request): { origin: string; host: string; protocol: string } {
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const protocol = rawProto === 'http' ? 'http' : 'https';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:4321').split(',')[0].trim();
  return { origin: `${protocol}://${host}`, host, protocol };
}

async function getOrCreateSyncConfig(userId: string): Promise<{ rowId: string; config: CalendarSyncConfig }> {
  const db = getAdmin();
  const { data: existing, error } = await db
    .from('activity_logs')
    .select('id, metadata')
    .eq('user_id', userId)
    .eq('action', SYNC_ACTION)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

  if (existing?.id) {
    const md = (existing.metadata as Record<string, unknown>) ?? {};
    const token = typeof md.token === 'string' && md.token.length >= 24 ? md.token : generateFeedToken();
    const config: CalendarSyncConfig = {
      token,
      default_reminder_minutes:
        typeof md.default_reminder_minutes === 'number' && Number.isFinite(md.default_reminder_minutes)
          ? Math.max(0, Math.min(10080, Math.round(md.default_reminder_minutes)))
          : 15,
      include_tasks: md.include_tasks !== false,
      updated_at: typeof md.updated_at === 'string' ? md.updated_at : new Date().toISOString(),
    };
    if (md.token !== token) {
      await db.from('activity_logs').update({ metadata: config }).eq('id', existing.id).eq('user_id', userId);
    }
    return { rowId: String(existing.id), config };
  }

  const config: CalendarSyncConfig = {
    token: generateFeedToken(),
    default_reminder_minutes: 15,
    include_tasks: true,
    updated_at: new Date().toISOString(),
  };

  const { data: inserted, error: insErr } = await db
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: SYNC_ACTION,
      entity_type: 'calendar_sync',
      metadata: config,
    })
    .select('id')
    .single();

  if (insErr || !inserted) throw new AppError(insErr?.message || 'Could not initialize calendar sync', 500, 'DATABASE_ERROR');
  return { rowId: String(inserted.id), config };
}

function buildFeedUrls(req: Request, token: string) {
  const { origin, host } = getRequestOrigin(req);
  const path = `/api/public/calendar-feed/${encodeURIComponent(token)}.ics`;
  const httpsUrl = `${origin}${path}`;
  const webcalUrl = `webcal://${host}${path}`;
  const googleSubscribeUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
  return { httpsUrl, webcalUrl, googleSubscribeUrl };
}

/* ============================================================================
   RFC 5545 iCalendar (.ics) Formatter with VALARM Reminders & RRULE Repeats
   ============================================================================ */

function escapeIcsText(raw: string): string {
  return String(raw ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** RFC 5545 requires folding lines > 75 octets with CRLF + single space */
function foldIcsLine(line: string): string {
  if (line.length <= 72) return line;
  const parts: string[] = [];
  let remaining = line;
  parts.push(remaining.slice(0, 72));
  remaining = remaining.slice(72);
  while (remaining.length > 0) {
    parts.push(` ${remaining.slice(0, 71)}`);
    remaining = remaining.slice(71);
  }
  return parts.join('\r\n');
}

function formatUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function formatAllDayDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** Extracts reminder lead time in minutes from description (e.g. "Reminder: 30 minutes before", "Reminder: 1 hour before"). */
function parseReminderMinutes(description: string | null | undefined, fallbackMinutes: number): number | null {
  const text = String(description ?? '');
  const match = text.match(/Reminder:\s*([^·\n]+)/i);
  if (!match) return fallbackMinutes;
  const val = match[1].trim().toLowerCase();
  if (val.includes('none') || val.includes('off')) return null;
  if (val.includes('at time') || val === '0' || val.startsWith('0 ')) return 0;
  const numMatch = val.match(/(\d+)/);
  const num = numMatch ? Number(numMatch[1]) : fallbackMinutes;
  if (!Number.isFinite(num)) return fallbackMinutes;
  if (val.includes('day')) return num * 1440;
  if (val.includes('hour') || val.includes('hr')) return num * 60;
  return num;
}

/** Extracts optional recurrence rule from description (e.g. "Repeat: Weekly" or "Recurring: Daily"). */
function parseRecurrenceRule(description: string | null | undefined): string | null {
  const text = String(description ?? '');
  const match = text.match(/(?:Repeat|Recurring):\s*(Daily|Weekly|Monthly)/i);
  if (!match) return null;
  const freq = match[1].toUpperCase();
  if (freq === 'DAILY') return 'FREQ=DAILY;COUNT=60';
  if (freq === 'WEEKLY') return 'FREQ=WEEKLY;COUNT=26';
  if (freq === 'MONTHLY') return 'FREQ=MONTHLY;COUNT=12';
  return null;
}

function formatTriggerMinutes(minutes: number): string {
  if (minutes <= 0) return 'PT0S';
  if (minutes % 1440 === 0) return `-P${minutes / 1440}D`;
  if (minutes % 60 === 0) return `-PT${minutes / 60}H`;
  return `-PT${minutes}M`;
}

function buildAlarmBlock(title: string, minutesBefore: number | null): string[] {
  if (minutesBefore === null) return [];
  const label =
    minutesBefore === 0
      ? `${title} is starting now`
      : minutesBefore >= 1440
        ? `${title} in ${Math.round(minutesBefore / 1440)} day(s)`
        : minutesBefore >= 60
          ? `${title} in ${Math.round(minutesBefore / 60)} hour(s)`
          : `${title} in ${minutesBefore} min`;

  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(label)}`,
    `TRIGGER:${formatTriggerMinutes(minutesBefore)}`,
    'END:VALARM',
  ];
}

export const calendarSyncController = {
  async getConfig(req: Request, res: Response) {
    const { config } = await getOrCreateSyncConfig(req.userId);
    ok(res, {
      ...config,
      ...buildFeedUrls(req, config.token),
    });
  },

  async updateConfig(req: Request, res: Response) {
    const patch = parse(updateConfigSchema, req.body);
    const { rowId, config } = await getOrCreateSyncConfig(req.userId);
    const next: CalendarSyncConfig = {
      ...config,
      ...(patch.default_reminder_minutes !== undefined ? { default_reminder_minutes: patch.default_reminder_minutes } : {}),
      ...(patch.include_tasks !== undefined ? { include_tasks: patch.include_tasks } : {}),
      updated_at: new Date().toISOString(),
    };

    const { error } = await getAdmin()
      .from('activity_logs')
      .update({ metadata: next })
      .eq('id', rowId)
      .eq('user_id', req.userId);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

    ok(res, {
      ...next,
      ...buildFeedUrls(req, next.token),
    });
  },

  async regenerateToken(req: Request, res: Response) {
    const { rowId, config } = await getOrCreateSyncConfig(req.userId);
    const next: CalendarSyncConfig = {
      ...config,
      token: generateFeedToken(),
      updated_at: new Date().toISOString(),
    };
    const { error } = await getAdmin()
      .from('activity_logs')
      .update({ metadata: next })
      .eq('id', rowId)
      .eq('user_id', req.userId);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

    ok(res, {
      ...next,
      ...buildFeedUrls(req, next.token),
    });
  },

  /**
   * Public token-authenticated RFC 5545 iCalendar feed for Apple Calendar, Google Calendar, Samsung Calendar & Outlook.
   * Strictly scoped to the single user who owns `token`.
   */
  async publicFeed(req: Request, res: Response) {
    const rawToken = String(req.params.token ?? '').replace(/\.ics$/i, '').trim();
    if (!/^[a-f0-9]{24,128}$/i.test(rawToken)) {
      res.status(404).type('text/plain').send('Calendar feed not found.');
      return;
    }

    const db = getAdmin();
    const { data: syncRows, error: syncErr } = await db
      .from('activity_logs')
      .select('user_id, metadata')
      .eq('action', SYNC_ACTION)
      .contains('metadata', { token: rawToken })
      .limit(1);

    if (syncErr || !syncRows || syncRows.length === 0) {
      res.status(404).type('text/plain').send('Calendar feed not found or link was revoked.');
      return;
    }

    const ownerUserId = String(syncRows[0].user_id);
    const md = (syncRows[0].metadata as Record<string, unknown>) ?? {};
    const defaultReminder =
      typeof md.default_reminder_minutes === 'number' && Number.isFinite(md.default_reminder_minutes)
        ? md.default_reminder_minutes
        : 15;
    const includeTasks = md.include_tasks !== false;

    const { data: profileRow } = await db
      .from('profiles')
      .select('full_name')
      .eq('user_id', ownerUserId)
      .maybeSingle();

    const ownerFirstName = typeof profileRow?.full_name === 'string' && profileRow.full_name.trim()
      ? profileRow.full_name.trim().split(/\s+/)[0]
      : 'AYUOB OS';

    const rangeStart = new Date(Date.now() - 90 * 864e5).toISOString();
    const { data: eventRows } = await db
      .from('calendar_events')
      .select('*')
      .eq('user_id', ownerUserId)
      .gte('start_at', rangeStart)
      .order('start_at', { ascending: true })
      .limit(1000);

    const nowStamp = formatUtcStamp(new Date());
    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AYUOB OS//Personal Schedule & Reminders//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeIcsText(`${ownerFirstName} — AYUOB OS Schedule`)}`,
      'X-WR-CALDESC:Live synced schedule & reminders from AYUOB OS',
      'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
      'X-PUBLISHED-TTL:PT15M',
    ];

    for (const ev of (eventRows ?? []) as Array<Record<string, unknown>>) {
      const id = String(ev.id);
      const title = String(ev.title ?? 'Scheduled Event').trim();
      const type = String(ev.type ?? 'Personal').trim();
      const desc = typeof ev.description === 'string' ? ev.description : '';
      const location = typeof ev.location === 'string' ? ev.location : '';
      const allDay = ev.all_day === true;
      const startDt = new Date(String(ev.start_at));
      if (Number.isNaN(startDt.getTime())) continue;
      const endDt = ev.end_at ? new Date(String(ev.end_at)) : new Date(startDt.getTime() + 60 * 60 * 1000);
      const safeEnd = Number.isNaN(endDt.getTime()) || endDt <= startDt ? new Date(startDt.getTime() + 60 * 60 * 1000) : endDt;

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:event-${id}@ayuobos.app`);
      lines.push(`DTSTAMP:${nowStamp}`);
      if (allDay) {
        lines.push(`DTSTART;VALUE=DATE:${formatAllDayDate(startDt)}`);
        const nextDay = new Date(Date.UTC(safeEnd.getUTCFullYear(), safeEnd.getUTCMonth(), safeEnd.getUTCDate() + 1));
        lines.push(`DTEND;VALUE=DATE:${formatAllDayDate(nextDay)}`);
      } else {
        lines.push(`DTSTART:${formatUtcStamp(startDt)}`);
        lines.push(`DTEND:${formatUtcStamp(safeEnd)}`);
      }
      lines.push(`SUMMARY:${escapeIcsText(title)}`);
      lines.push(`CATEGORIES:${escapeIcsText(type)}`);
      if (location) lines.push(`LOCATION:${escapeIcsText(location)}`);
      if (desc) lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);

      const rrule = parseRecurrenceRule(desc);
      if (rrule) lines.push(`RRULE:${rrule}`);

      const reminderMins = parseReminderMinutes(desc, defaultReminder);
      lines.push(...buildAlarmBlock(title, reminderMins));
      // Add an extra exact-start reminder if user chose a lead reminder (e.g. 15m before + at start)
      if (reminderMins !== null && reminderMins > 0 && !allDay) {
        lines.push(...buildAlarmBlock(title, 0));
      }

      lines.push('END:VEVENT');
    }

    if (includeTasks) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const { data: taskRows } = await db
        .from('tasks')
        .select('id, title, priority, status, category, due_date, description')
        .eq('user_id', ownerUserId)
        .not('due_date', 'is', null)
        .not('status', 'in', '(Completed,Cancelled)')
        .gte('due_date', todayIso)
        .order('due_date', { ascending: true })
        .limit(200);

      for (const task of (taskRows ?? []) as Array<Record<string, unknown>>) {
        const dueStr = String(task.due_date ?? '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) continue;
        const [y, m, d] = dueStr.split('-').map(Number);
        const startDt = new Date(Date.UTC(y, m - 1, d, 9, 0, 0));
        const endDt = new Date(Date.UTC(y, m - 1, d, 9, 30, 0));
        const title = `Task Due: ${String(task.title ?? 'Task').trim()}`;
        const desc = [
          `Priority: ${String(task.priority ?? 'Medium')} · Category: ${String(task.category ?? 'General')}`,
          typeof task.description === 'string' && task.description.trim() ? task.description.trim() : '',
        ]
          .filter(Boolean)
          .join('\n');

        lines.push('BEGIN:VEVENT');
        lines.push(`UID:task-${String(task.id)}@ayuobos.app`);
        lines.push(`DTSTAMP:${nowStamp}`);
        lines.push(`DTSTART:${formatUtcStamp(startDt)}`);
        lines.push(`DTEND:${formatUtcStamp(endDt)}`);
        lines.push(`SUMMARY:${escapeIcsText(title)}`);
        lines.push('CATEGORIES:Task Deadline');
        lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
        lines.push(...buildAlarmBlock(title, defaultReminder));
        lines.push('END:VEVENT');
      }
    }

    lines.push('END:VCALENDAR');

    const icsBody = `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="ayuob-os-schedule.ics"');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.status(200).send(icsBody);
  },
};
