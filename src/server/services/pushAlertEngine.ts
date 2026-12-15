import { getAdmin } from './supabase.js';
import { listTrackersAndLogs } from './trackerStore.js';
import { getFirebaseAdminStatus, sendFcmPushToTokens, type PushDispatchResult } from './firebaseAdmin.js';
import { listPushTokensForUser, removeInvalidPushTokens } from './pushTokenStore.js';

interface AlertCandidate {
  type: 'task_reminder' | 'overdue' | 'upcoming_deadline' | 'project_milestone' | 'goal_reminder' | 'system';
  categoryKey: string;
  title: string;
  message: string;
  link: string;
  dedupKey: string;
  urgent?: boolean;
  tag: string;
}

export interface SyncAlertsSummary {
  created: number;
  alerts: Array<{ type: string; title: string; message: string; link: string }>;
  push: {
    adminConfigured: boolean;
    devices: number;
    sent: number;
    failed: number;
    reason?: string;
  };
}

function getDatePartsInTimeZone(date: Date, timeZone: string): {
  isoDate: string;
  monthKey: string;
  dayOfWeek: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;

    const year = map.year || String(date.getUTCFullYear());
    const month = map.month || String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = map.day || String(date.getUTCDate()).padStart(2, '0');
    const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayOfWeek = weekdayMap[map.weekday] ?? date.getUTCDay();

    return {
      isoDate: `${year}-${month}-${day}`,
      monthKey: `${year}-${month}`,
      dayOfWeek,
    };
  } catch {
    const isoDate = date.toISOString().slice(0, 10);
    return {
      isoDate,
      monthKey: isoDate.slice(0, 7),
      dayOfWeek: date.getUTCDay(),
    };
  }
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const ms = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.round(ms / 86400000);
}

function prefEnabled(prefs: Record<string, unknown>, key: string): boolean {
  if (prefs[key] === false) return false;
  return true;
}

/**
 * Scans a user's real Supabase records (Daily Tracker, Project Deadlines, Tasks,
 * Calendar Events, Project Milestones, and Goals), creates de-duplicated in-app
 * notifications, and dispatches real Firebase Cloud Messaging pushes to their devices.
 */
export async function syncAndDispatchAlertsForUser(
  userId: string,
  options: { sendPush?: boolean; origin?: string } = {},
): Promise<SyncAlertsSummary> {
  const sendPush = options.sendPush !== false;
  const db = getAdmin();

  const { data: settingsRow } = await db
    .from('user_settings')
    .select('timezone, notification_preferences')
    .eq('user_id', userId)
    .maybeSingle();

  const timeZone =
    typeof settingsRow?.timezone === 'string' && settingsRow.timezone.trim()
      ? settingsRow.timezone.trim()
      : 'Africa/Mogadishu';

  const rawPrefs =
    settingsRow?.notification_preferences && typeof settingsRow.notification_preferences === 'object'
      ? (settingsRow.notification_preferences as Record<string, unknown>)
      : {};

  const now = new Date();
  const { isoDate: todayIso, monthKey: todayMonth, dayOfWeek: todayDow } = getDatePartsInTimeZone(now, timeZone);
  const plus3 = addDaysToIso(todayIso, 3);
  const plus7 = addDaysToIso(todayIso, 7);
  const minus14 = addDaysToIso(todayIso, -14);
  const next24hIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  // Pull existing notifications from the last 14 days for smart deduplication
  const recentCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const { data: existingRows } = await db
    .from('notifications')
    .select('title, link, created_at')
    .eq('user_id', userId)
    .gte('created_at', recentCutoff)
    .limit(400);

  const existingKeys = new Set<string>();
  const existingLinks = new Set<string>();
  for (const row of (existingRows ?? []) as Array<{ title: string | null; link: string | null }>) {
    if (row.link) existingLinks.add(row.link);
    if (row.link && row.title) existingKeys.add(`${row.link}::${row.title}`);
  }

  const [
    trackerData,
    overdueTasksRes,
    soonTasksRes,
    projectsRes,
    milestonesRes,
    goalsRes,
    eventsRes,
  ] = await Promise.all([
    prefEnabled(rawPrefs, 'daily_tracker')
      ? listTrackersAndLogs(userId, todayMonth).catch(() => null)
      : Promise.resolve(null),
    prefEnabled(rawPrefs, 'overdue')
      ? db
          .from('tasks')
          .select('id,title,due_date,priority')
          .eq('user_id', userId)
          .lt('due_date', todayIso)
          .in('status', ['To Do', 'In Progress', 'Review'])
          .order('due_date', { ascending: true })
          .limit(20)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'task_reminder') && prefEnabled(rawPrefs, 'task_reminders')
      ? db
          .from('tasks')
          .select('id,title,due_date,priority')
          .eq('user_id', userId)
          .gte('due_date', todayIso)
          .lte('due_date', plus3)
          .in('status', ['To Do', 'In Progress', 'Review'])
          .order('due_date', { ascending: true })
          .limit(20)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'upcoming_deadline')
      ? db
          .from('projects')
          .select('id,name,deadline,status,progress')
          .eq('user_id', userId)
          .not('status', 'in', '(Completed,Archived)')
          .gte('deadline', minus14)
          .lte('deadline', plus7)
          .order('deadline', { ascending: true })
          .limit(20)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'project_milestone')
      ? db
          .from('project_milestones')
          .select('id,title,due_date,project_id')
          .eq('user_id', userId)
          .eq('completed', false)
          .gte('due_date', todayIso)
          .lte('due_date', plus7)
          .order('due_date', { ascending: true })
          .limit(20)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'goal_reminder')
      ? db
          .from('goals')
          .select('id,title,target_date,progress')
          .eq('user_id', userId)
          .neq('status', 'Completed')
          .gte('target_date', todayIso)
          .lte('target_date', plus7)
          .order('target_date', { ascending: true })
          .limit(15)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'calendar_event')
      ? db
          .from('calendar_events')
          .select('id,title,start_at,location,all_day')
          .eq('user_id', userId)
          .gte('start_at', now.toISOString())
          .lte('start_at', next24hIso)
          .order('start_at', { ascending: true })
          .limit(15)
      : Promise.resolve({ data: [] }),
  ]);

  const candidates: AlertCandidate[] = [];

  // 1. Daily Habit Tracker (scheduled for today's weekday and not yet checked off today)
  if (trackerData && trackerData.trackers.length > 0) {
    const doneToday = new Set(
      trackerData.logs
        .filter((l) => l.completed && l.log_date === todayIso)
        .map((l) => l.tracker_id),
    );
    const pendingToday = trackerData.trackers.filter(
      (t) => t.active && t.assigned_days.includes(todayDow) && !doneToday.has(t.id),
    );
    if (pendingToday.length > 0) {
      const preview = pendingToday.slice(0, 3).map((t) => t.title).join(', ');
      const extra = pendingToday.length > 3 ? ` +${pendingToday.length - 3} more` : '';
      const link = `/tracker?date=${todayIso}`;
      const title =
        pendingToday.length === 1
          ? `Daily Tracker: ${pendingToday[0].title}`
          : `Daily Tracker: ${pendingToday.length} habits waiting today`;
      candidates.push({
        type: 'task_reminder',
        categoryKey: 'daily_tracker',
        title,
        message: `Unchecked today: ${preview}${extra}. Check them off to keep your streak alive!`,
        link,
        dedupKey: link,
        urgent: true,
        tag: `daily-tracker-${todayIso}`,
      });
    }
  }

  // 2. Project Deadlines (overdue, due today, or within 7 days)
  for (const row of (projectsRes.data ?? []) as Array<{ id: string; name: string; deadline: string; progress?: number | null }>) {
    const daysLeft = diffDaysIso(todayIso, row.deadline.slice(0, 10));
    const pct = Math.round(Number(row.progress ?? 0));
    const title =
      daysLeft < 0
        ? `Project deadline overdue: ${row.name}`
        : daysLeft === 0
          ? `Project deadline TODAY: ${row.name}`
          : daysLeft === 1
            ? `Project deadline tomorrow: ${row.name}`
            : `Project deadline in ${daysLeft} days: ${row.name}`;
    const message =
      daysLeft < 0
        ? `Was due ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} ago (${row.deadline}) · ${pct}% complete`
        : `Deadline ${row.deadline} · ${pct}% complete`;
    const link = `/projects/${row.id}`;
    candidates.push({
      type: 'upcoming_deadline',
      categoryKey: 'upcoming_deadline',
      title,
      message,
      link,
      dedupKey: `${link}::${title}`,
      urgent: daysLeft <= 1,
      tag: `project-deadline-${row.id}-${daysLeft <= 0 ? 'urgent' : 'soon'}`,
    });
  }

  // 3. Overdue Tasks
  for (const row of (overdueTasksRes.data ?? []) as Array<{ id: string; title: string; due_date: string }>) {
    const link = `/tasks/${row.id}`;
    const title = `Overdue task: ${row.title}`;
    candidates.push({
      type: 'overdue',
      categoryKey: 'overdue',
      title,
      message: `Was due ${row.due_date}. Open AYUOB OS to complete or reschedule.`,
      link,
      dedupKey: link,
      urgent: true,
      tag: `task-overdue-${row.id}`,
    });
  }

  // 4. Tasks Due Today & Upcoming 3 Days
  for (const row of (soonTasksRes.data ?? []) as Array<{ id: string; title: string; due_date: string }>) {
    const daysLeft = diffDaysIso(todayIso, row.due_date.slice(0, 10));
    const link = `/tasks/${row.id}`;
    const title = daysLeft === 0 ? `Task due TODAY: ${row.title}` : `Task due soon: ${row.title}`;
    candidates.push({
      type: 'task_reminder',
      categoryKey: 'task_reminder',
      title,
      message: daysLeft === 0 ? 'Scheduled for today.' : `Due ${row.due_date} (in ${daysLeft} day${daysLeft === 1 ? '' : 's'}).`,
      link,
      dedupKey: `${link}::${title}`,
      urgent: daysLeft === 0,
      tag: `task-due-${row.id}-${daysLeft === 0 ? 'today' : 'soon'}`,
    });
  }

  // 5. Upcoming Calendar Events (next 24 hours)
  for (const row of (eventsRes.data ?? []) as Array<{ id: string; title: string; start_at: string; location?: string | null; all_day?: boolean }>) {
    const startMs = Date.parse(row.start_at);
    const minsUntil = Math.max(0, Math.round((startMs - now.getTime()) / 60000));
    const timeLabel = row.all_day
      ? 'All day'
      : new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(startMs));
    const whenText =
      minsUntil <= 60
        ? `Starts in ${Math.max(1, minsUntil)} min (${timeLabel})`
        : `Upcoming at ${timeLabel}`;
    const locSuffix = row.location ? ` · ${row.location}` : '';
    const link = `/calendar?event=${row.id}`;
    const title = `Calendar event: ${row.title}`;
    candidates.push({
      type: 'upcoming_deadline',
      categoryKey: 'calendar_event',
      title,
      message: `${whenText}${locSuffix}`,
      link,
      dedupKey: link,
      urgent: minsUntil <= 90,
      tag: `calendar-event-${row.id}`,
    });
  }

  // 6. Project Milestones (next 7 days)
  for (const row of (milestonesRes.data ?? []) as Array<{ id: string; title: string; due_date: string; project_id?: string | null }>) {
    const link = row.project_id ? `/projects/${row.project_id}` : '/projects';
    const title = `Milestone upcoming: ${row.title}`;
    candidates.push({
      type: 'project_milestone',
      categoryKey: 'project_milestone',
      title,
      message: `Milestone due ${row.due_date}.`,
      link,
      dedupKey: `${link}::${title}`,
      urgent: diffDaysIso(todayIso, row.due_date.slice(0, 10)) <= 1,
      tag: `milestone-${row.id}`,
    });
  }

  // 7. Goals approaching target date (next 7 days)
  for (const row of (goalsRes.data ?? []) as Array<{ id: string; title: string; target_date: string; progress?: number | null }>) {
    const link = '/goals';
    const title = `Goal target approaching: ${row.title}`;
    const pct = Math.round(Number(row.progress ?? 0));
    candidates.push({
      type: 'goal_reminder',
      categoryKey: 'goal_reminder',
      title,
      message: `Target date ${row.target_date} · ${pct}% progress.`,
      link,
      dedupKey: `${link}::${title}`,
      urgent: diffDaysIso(todayIso, row.target_date.slice(0, 10)) <= 1,
      tag: `goal-${row.id}`,
    });
  }

  // Filter out alerts already created recently
  const freshCandidates = candidates.filter((c) => {
    if (c.dedupKey.includes('::')) {
      return !existingKeys.has(c.dedupKey);
    }
    return !existingLinks.has(c.dedupKey);
  });

  let created = 0;
  if (freshCandidates.length > 0) {
    const rowsToInsert = freshCandidates.map((c) => ({
      user_id: userId,
      type: c.type,
      title: c.title,
      message: c.message,
      link: c.link,
      read: false,
    }));
    const { data: inserted, error: insertError } = await db
      .from('notifications')
      .insert(rowsToInsert)
      .select('id');
    if (insertError) {
      throw new Error(insertError.message);
    }
    created = inserted?.length ?? rowsToInsert.length;
  }

  // Dispatch Firebase Cloud Messaging push alerts for new reminders
  const adminStatus = getFirebaseAdminStatus();
  const deviceRecords = sendPush ? await listPushTokensForUser(userId) : [];
  const tokens = deviceRecords.map((d) => d.token);

  let totalSent = 0;
  let totalFailed = 0;
  let pushReason: string | undefined = adminStatus.reason;

  if (sendPush && freshCandidates.length > 0 && tokens.length > 0 && adminStatus.configured) {
    const invalidTokens = new Set<string>();
    const sorted = [...freshCandidates].sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)));

    // Send up to 3 individual alerts cleanly in parallel, or top 2 + 1 digest if more than 3
    const toSend = sorted.length <= 3 ? sorted : sorted.slice(0, 2);
    const pushJobs: Array<Promise<PushDispatchResult>> = toSend.map((alert) =>
      sendFcmPushToTokens(tokens, {
        title: alert.title,
        body: alert.message,
        link: alert.link,
        type: alert.categoryKey,
        tag: alert.tag,
        urgent: alert.urgent,
        origin: options.origin,
      }),
    );

    if (sorted.length > 3) {
      const remaining = sorted.length - 2;
      pushJobs.push(
        sendFcmPushToTokens(tokens, {
          title: `AYUOB OS: +${remaining} more alerts`,
          body: sorted.slice(2, 5).map((a) => a.title).join(' · '),
          link: '/notifications',
          type: 'system',
          tag: `ayuob-digest-${todayIso}`,
          urgent: false,
          origin: options.origin,
        }),
      );
    }

    const results = await Promise.all(pushJobs);

    for (const r of results) {
      totalSent += r.sent;
      totalFailed += r.failed;
      r.invalidTokens.forEach((t) => invalidTokens.add(t));
    }

    if (invalidTokens.size > 0) {
      await removeInvalidPushTokens(userId, [...invalidTokens]);
    }
    pushReason = undefined;
  } else if (sendPush && tokens.length === 0) {
    pushReason = 'Enable Push Notifications on this device to receive alerts.';
  }

  return {
    created,
    alerts: freshCandidates.map((c) => ({
      type: c.type,
      title: c.title,
      message: c.message,
      link: c.link,
    })),
    push: {
      adminConfigured: adminStatus.configured,
      devices: tokens.length,
      sent: totalSent,
      failed: totalFailed,
      reason: pushReason,
    },
  };
}

export async function sendTestPushForUser(
  userId: string,
  options: { origin?: string } = {},
): Promise<{
  adminConfigured: boolean;
  devices: number;
  sent: number;
  failed: number;
  latencyMs?: number;
  reason?: string;
}> {
  const deviceRecords = await listPushTokensForUser(userId);
  const tokens = deviceRecords.map((d) => d.token);
  const res = await sendFcmPushToTokens(tokens, {
    title: 'AYUOB OS · Alerts Active!',
    body: 'Daily Tracker, Project Deadlines, Tasks & Calendar push alerts are live on your device.',
    link: '/notifications',
    type: 'daily_tracker',
    tag: `ayuob-test-${Date.now()}`,
    urgent: true,
    origin: options.origin,
  });

  if (res.invalidTokens.length > 0) {
    await removeInvalidPushTokens(userId, res.invalidTokens);
  }

  return {
    adminConfigured: res.adminConfigured,
    devices: tokens.length,
    sent: res.sent,
    failed: res.failed,
    latencyMs: res.latencyMs,
    reason: res.reason,
  };
}
