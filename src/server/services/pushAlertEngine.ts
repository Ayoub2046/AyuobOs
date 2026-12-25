import { getAdmin } from './supabase.js';
import { listTrackersAndLogs } from './trackerStore.js';
import { listUniversityItems } from './universityStore.js';
import { getFirebaseAdminStatus, sendFcmPushToTokens, type PushDispatchResult } from './firebaseAdmin.js';
import { listPushTokensForUser, removeInvalidPushTokens } from './pushTokenStore.js';

export const MISSING_WORK_LINK = '/dashboard?reminder=missing-work';

export interface MissingWorkItem {
  id: string;
  title: string;
  link: string;
  meta?: string;
}

export interface MissingWorkSnapshot {
  date: string;
  timeZone: string;
  isRestDay?: boolean;
  totalMissing: number;
  habits: MissingWorkItem[];
  tasks: MissingWorkItem[];
  deadlines: MissingWorkItem[];
  milestones: MissingWorkItem[];
  events: MissingWorkItem[];
  university: MissingWorkItem[];
  goals: MissingWorkItem[];
  focus: {
    goalMinutes: number;
    loggedMinutes: number;
    remainingMinutes: number;
  };
  summaryTitle: string;
  summaryBody: string;
}

export interface MissingWorkReminderResult {
  enabled: boolean;
  intervalMinutes: number;
  allCaughtUp: boolean;
  skipped: boolean;
  lastSentAt: string | null;
  nextReminderInSeconds: number;
  snapshot: MissingWorkSnapshot;
  push: {
    adminConfigured: boolean;
    devices: number;
    sent: number;
    failed: number;
    latencyMs?: number;
    reason?: string;
  };
}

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

function readUiPrefsFromSettingsRow(row: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!row) return {};
  const rawNotifs = row.notification_preferences && typeof row.notification_preferences === 'object'
    ? (row.notification_preferences as Record<string, unknown>)
    : {};
  const fallbackUi = rawNotifs._ui && typeof rawNotifs._ui === 'object'
    ? (rawNotifs._ui as Record<string, unknown>)
    : {};
  const colUi = row.ui_preferences && typeof row.ui_preferences === 'object'
    ? (row.ui_preferences as Record<string, unknown>)
    : {};
  return { ...fallbackUi, ...colUi };
}

/**
 * Scans EVERYTHING in AYUOB OS for the user's current local day:
 * Daily Habit Tracker, Today's & Overdue Tasks, Project Deadlines, Milestones,
 * Remaining Calendar Events, University Hub due work, Goals, and Daily Focus target.
 */
export async function getMissingWorkSnapshotForUser(userId: string): Promise<{
  snapshot: MissingWorkSnapshot;
  enabled: boolean;
  intervalMinutes: number;
  isRestDayToday: boolean;
  pauseOnRestDay: boolean;
}> {
  const db = getAdmin();
  const { data: settingsRow } = await db
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  const rowObj = (settingsRow ?? {}) as Record<string, unknown>;
  const timeZone =
    typeof rowObj.timezone === 'string' && rowObj.timezone.trim()
      ? rowObj.timezone.trim()
      : 'Africa/Mogadishu';
  const rawPrefs =
    rowObj.notification_preferences && typeof rowObj.notification_preferences === 'object'
      ? (rowObj.notification_preferences as Record<string, unknown>)
      : {};
  const uiPrefs = readUiPrefsFromSettingsRow(rowObj);

  const enabled = rawPrefs.missing_work_reminders !== false;
  const rawInterval = Number(uiPrefs.reminder_interval_minutes);
  const intervalMinutes = Number.isFinite(rawInterval) && rawInterval >= 0 ? Math.min(1440, Math.round(rawInterval)) : 5;
  const dailyFocusGoal = Math.max(0, Number(rowObj.daily_goal_minutes ?? 0));

  const now = new Date();
  const { isoDate: todayIso, monthKey: todayMonth, dayOfWeek: todayDow } = getDatePartsInTimeZone(now, timeZone);

  // Check user's configured Rest Days (weekly recurring + custom dates)
  const rawRest = uiPrefs.rest_days_config && typeof uiPrefs.rest_days_config === 'object'
    ? (uiPrefs.rest_days_config as Record<string, unknown>)
    : null;
  const restWeekly = Array.isArray(rawRest?.weekly_days) ? rawRest.weekly_days.map(Number) : [];
  const restCustom = Array.isArray(rawRest?.custom_dates) ? rawRest.custom_dates.map(String) : [];
  const isRestDayToday = restCustom.includes(todayIso) || restWeekly.includes(todayDow);
  const pauseOnRestDay = isRestDayToday && rawRest?.pause_reminders !== false;
  const protectStreaksToday = isRestDayToday && rawRest?.protect_streaks !== false;

  const plus2 = addDaysToIso(todayIso, 2);
  const startOfTodayApprox = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const next24hIso = new Date(now.getTime() + 18 * 60 * 60 * 1000).toISOString();
  const recentEventFloor = new Date(now.getTime() - 30 * 60 * 1000).toISOString();

  const [
    trackerData,
    tasksRes,
    projectsRes,
    milestonesRes,
    eventsRes,
    universityItems,
    goalsRes,
    focusRes,
  ] = await Promise.all([
    prefEnabled(rawPrefs, 'daily_tracker')
      ? listTrackersAndLogs(userId, todayMonth).catch(() => null)
      : Promise.resolve(null),
    prefEnabled(rawPrefs, 'task_reminder') || prefEnabled(rawPrefs, 'overdue')
      ? db
          .from('tasks')
          .select('id,title,due_date,priority,status')
          .eq('user_id', userId)
          .lte('due_date', todayIso)
          .in('status', ['To Do', 'In Progress', 'Review'])
          .order('due_date', { ascending: true })
          .limit(30)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'upcoming_deadline')
      ? db
          .from('projects')
          .select('id,name,deadline,progress,status')
          .eq('user_id', userId)
          .not('status', 'in', '(Completed,Archived)')
          .lte('deadline', plus2)
          .order('deadline', { ascending: true })
          .limit(20)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'project_milestone')
      ? db
          .from('project_milestones')
          .select('id,title,due_date,project_id')
          .eq('user_id', userId)
          .eq('completed', false)
          .lte('due_date', todayIso)
          .order('due_date', { ascending: true })
          .limit(15)
      : Promise.resolve({ data: [] }),
    prefEnabled(rawPrefs, 'calendar_event')
      ? db
          .from('calendar_events')
          .select('id,title,start_at,location,all_day')
          .eq('user_id', userId)
          .gte('start_at', recentEventFloor)
          .lte('start_at', next24hIso)
          .order('start_at', { ascending: true })
          .limit(15)
      : Promise.resolve({ data: [] }),
    listUniversityItems(userId).catch(() => []),
    prefEnabled(rawPrefs, 'goal_reminder')
      ? db
          .from('goals')
          .select('id,title,target_date,progress')
          .eq('user_id', userId)
          .neq('status', 'Completed')
          .lte('target_date', todayIso)
          .order('target_date', { ascending: true })
          .limit(10)
      : Promise.resolve({ data: [] }),
    dailyFocusGoal > 0
      ? db
          .from('focus_sessions')
          .select('duration_minutes,started_at,completed,session_type')
          .eq('user_id', userId)
          .eq('session_type', 'focus')
          .gte('started_at', startOfTodayApprox)
          .limit(100)
      : Promise.resolve({ data: [] }),
  ]);

  // 1. Daily Habit Tracker unchecked today (skipped on protected Rest Days!)
  const habits: MissingWorkItem[] = [];
  if (!protectStreaksToday && trackerData && trackerData.trackers.length > 0) {
    const doneToday = new Set(
      trackerData.logs
        .filter((l) => l.completed && l.log_date === todayIso)
        .map((l) => l.tracker_id),
    );
    for (const t of trackerData.trackers) {
      if (t.active && t.assigned_days.includes(todayDow) && !doneToday.has(t.id)) {
        habits.push({
          id: t.id,
          title: t.title,
          link: `/tracker?date=${todayIso}`,
          meta: t.item_type,
        });
      }
    }
  }

  // 2. Today's & Overdue Tasks
  const tasks: MissingWorkItem[] = ((tasksRes.data ?? []) as Array<{ id: string; title: string; due_date: string }>)
    .filter((t) => {
      const isOverdue = t.due_date.slice(0, 10) < todayIso;
      if (isOverdue && !prefEnabled(rawPrefs, 'overdue')) return false;
      if (!isOverdue && !prefEnabled(rawPrefs, 'task_reminder')) return false;
      return true;
    })
    .map((t) => ({
      id: t.id,
      title: t.title,
      link: `/tasks/${t.id}`,
      meta: t.due_date.slice(0, 10) < todayIso ? `Overdue (${t.due_date.slice(0, 10)})` : 'Due today',
    }));

  // 3. Project Deadlines (overdue, today, or within 2 days)
  const deadlines: MissingWorkItem[] = ((projectsRes.data ?? []) as Array<{ id: string; name: string; deadline: string; progress?: number | null }>)
    .map((p) => {
      const daysLeft = diffDaysIso(todayIso, p.deadline.slice(0, 10));
      return {
        id: p.id,
        title: p.name,
        link: `/projects/${p.id}`,
        meta: daysLeft < 0 ? 'Overdue' : daysLeft === 0 ? 'Due today' : `In ${daysLeft}d`,
      };
    });

  // 4. Milestones due today / overdue
  const milestones: MissingWorkItem[] = ((milestonesRes.data ?? []) as Array<{ id: string; title: string; project_id?: string | null; due_date: string }>)
    .map((m) => ({
      id: m.id,
      title: m.title,
      link: m.project_id ? `/projects/${m.project_id}` : '/projects',
      meta: m.due_date.slice(0, 10) < todayIso ? 'Overdue' : 'Due today',
    }));

  // 5. Today's remaining Calendar Events (strictly on todayIso in user's timezone)
  const events: MissingWorkItem[] = ((eventsRes.data ?? []) as Array<{ id: string; title: string; start_at: string; all_day?: boolean }>)
    .filter((ev) => getDatePartsInTimeZone(new Date(ev.start_at), timeZone).isoDate === todayIso)
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      link: `/calendar?event=${ev.id}`,
      meta: ev.all_day
        ? 'All day'
        : new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(ev.start_at)),
    }));

  // 6. University Hub due today / overdue
  const university: MissingWorkItem[] = universityItems
    .filter((u) => {
      const st = (u.status || '').toLowerCase();
      if (st === 'completed' || st === 'submitted' || st === 'done') return false;
      if (!u.due_date) return false;
      return u.due_date.slice(0, 10) <= todayIso;
    })
    .slice(0, 15)
    .map((u) => ({
      id: u.id,
      title: u.title,
      link: '/university',
      meta: u.due_date!.slice(0, 10) < todayIso ? 'Overdue' : 'Due today',
    }));

  // 7. Goals due today / overdue
  const goals: MissingWorkItem[] = ((goalsRes.data ?? []) as Array<{ id: string; title: string; target_date: string }>)
    .map((g) => ({
      id: g.id,
      title: g.title,
      link: '/goals',
      meta: g.target_date.slice(0, 10) < todayIso ? 'Overdue' : 'Target today',
    }));

  // 8. Daily Focus Minutes logged today in user's timezone
  let loggedMinutes = 0;
  for (const sess of (focusRes.data ?? []) as Array<{ duration_minutes?: number; started_at?: string }>) {
    if (!sess.started_at) continue;
    if (getDatePartsInTimeZone(new Date(sess.started_at), timeZone).isoDate === todayIso) {
      loggedMinutes += Math.max(0, Number(sess.duration_minutes ?? 0));
    }
  }
  const remainingMinutes = dailyFocusGoal > 0 ? Math.max(0, dailyFocusGoal - loggedMinutes) : 0;

  const totalMissing =
    habits.length +
    tasks.length +
    deadlines.length +
    milestones.length +
    events.length +
    university.length +
    goals.length;

  // Build concise, punchy push title & body
  const titleParts: string[] = [];
  if (habits.length) titleParts.push(`${habits.length} Habit${habits.length === 1 ? '' : 's'}`);
  if (tasks.length) titleParts.push(`${tasks.length} Task${tasks.length === 1 ? '' : 's'}`);
  if (deadlines.length) titleParts.push(`${deadlines.length} Deadline${deadlines.length === 1 ? '' : 's'}`);
  if (university.length) titleParts.push(`${university.length} Uni`);
  if (events.length) titleParts.push(`${events.length} Event${events.length === 1 ? '' : 's'}`);
  if (milestones.length) titleParts.push(`${milestones.length} Milestone${milestones.length === 1 ? '' : 's'}`);
  if (goals.length) titleParts.push(`${goals.length} Goal${goals.length === 1 ? '' : 's'}`);

  const summaryTitle =
    totalMissing > 0
      ? `Missing Today: ${titleParts.slice(0, 3).join(' · ')}${titleParts.length > 3 ? ' +' : ''}`
      : remainingMinutes > 0
        ? `Daily Focus Goal: ${remainingMinutes} min remaining`
        : 'All caught up for today!';

  const bodySegments: string[] = [];
  if (habits.length) {
    const names = habits.slice(0, 3).map((h) => h.title).join(', ');
    bodySegments.push(`Habits: ${names}${habits.length > 3 ? ` +${habits.length - 3}` : ''}`);
  }
  if (tasks.length) {
    const names = tasks.slice(0, 2).map((t) => t.title).join(', ');
    bodySegments.push(`Tasks: ${names}${tasks.length > 2 ? ` +${tasks.length - 2}` : ''}`);
  }
  if (deadlines.length) {
    bodySegments.push(`Project: ${deadlines[0].title} (${deadlines[0].meta})`);
  }
  if (university.length) {
    bodySegments.push(`Uni: ${university[0].title}`);
  }
  if (events.length) {
    bodySegments.push(`Event: ${events[0].title} (${events[0].meta})`);
  }
  if (goals.length && bodySegments.length < 3) {
    bodySegments.push(`Goal: ${goals[0].title}`);
  }
  if (remainingMinutes > 0 && bodySegments.length < 3) {
    bodySegments.push(`Focus left: ${remainingMinutes}m`);
  }

  const summaryBody =
    bodySegments.length > 0
      ? bodySegments.slice(0, 3).join(' · ')
      : 'Every habit, task, and deadline scheduled for today is done!';

  return {
    snapshot: {
      date: todayIso,
      timeZone,
      isRestDay: isRestDayToday,
      totalMissing,
      habits,
      tasks,
      deadlines,
      milestones,
      events,
      university,
      goals,
      focus: {
        goalMinutes: dailyFocusGoal,
        loggedMinutes,
        remainingMinutes,
      },
      summaryTitle: isRestDayToday && totalMissing === 0 ? 'Rest & Recharge Day' : summaryTitle,
      summaryBody: isRestDayToday
        ? 'Rest Day active — streaks are protected and automatic push reminders are paused.'
        : summaryBody,
    },
    enabled,
    intervalMinutes,
    isRestDayToday,
    pauseOnRestDay,
  };
}

/**
 * Checks the user's missing work for today and fires a HIGH-priority Firebase push
 * every `intervalMinutes` (default: 5 minutes) using a serverless-safe Postgres timestamp check.
 */
export async function dispatchMissingWorkReminderForUser(
  userId: string,
  options: { force?: boolean; origin?: string } = {},
): Promise<MissingWorkReminderResult> {
  const db = getAdmin();
  const force = options.force === true;

  const [{ snapshot, enabled, intervalMinutes, pauseOnRestDay }, lastRowRes, deviceRecords] = await Promise.all([
    getMissingWorkSnapshotForUser(userId),
    db
      .from('notifications')
      .select('id, created_at')
      .eq('user_id', userId)
      .eq('link', MISSING_WORK_LINK)
      .order('created_at', { ascending: false })
      .limit(5),
    listPushTokensForUser(userId),
  ]);

  const existingRows = (lastRowRes.data ?? []) as Array<{ id: string; created_at: string }>;
  const latestRow = existingRows[0] ?? null;
  const lastSentMs = latestRow ? Date.parse(latestRow.created_at) : 0;
  const nowMs = Date.now();
  const intervalMs = Math.max(1, intervalMinutes) * 60_000;
  const elapsedMs = lastSentMs > 0 ? Math.max(0, nowMs - lastSentMs) : Number.POSITIVE_INFINITY;
  const adminStatus = getFirebaseAdminStatus();
  const tokens = deviceRecords.map((d) => d.token);

  const hasWorkMissing = snapshot.totalMissing > 0;

  // Respect configured Rest Days so the user can genuinely recharge (unless manually triggered)
  if (!force && pauseOnRestDay) {
    return {
      enabled,
      intervalMinutes,
      allCaughtUp: false,
      skipped: true,
      lastSentAt: latestRow?.created_at ?? null,
      nextReminderInSeconds: Math.round(intervalMs / 1000),
      snapshot,
      push: {
        adminConfigured: adminStatus.configured,
        devices: tokens.length,
        sent: 0,
        failed: 0,
        reason: 'Rest Day active — automatic reminders paused so you can recharge.',
      },
    };
  }

  // Respect pause / disabled setting when not forced manually
  if (!force && (!enabled || intervalMinutes <= 0)) {
    return {
      enabled,
      intervalMinutes,
      allCaughtUp: !hasWorkMissing,
      skipped: true,
      lastSentAt: latestRow?.created_at ?? null,
      nextReminderInSeconds: 0,
      snapshot,
      push: {
        adminConfigured: adminStatus.configured,
        devices: tokens.length,
        sent: 0,
        failed: 0,
        reason: 'Auto-reminders are paused',
      },
    };
  }

  // Nothing missing today — stay silent!
  if (!hasWorkMissing) {
    return {
      enabled,
      intervalMinutes,
      allCaughtUp: true,
      skipped: true,
      lastSentAt: latestRow?.created_at ?? null,
      nextReminderInSeconds: Math.round(intervalMs / 1000),
      snapshot,
      push: {
        adminConfigured: adminStatus.configured,
        devices: tokens.length,
        sent: 0,
        failed: 0,
        reason: 'All daily habits, tasks, and deadlines are completed today!',
      },
    };
  }

  // Serverless-safe cooldown check (15s grace so 5-minute timers never drift-skip)
  if (!force && lastSentMs > 0 && elapsedMs < intervalMs - 15_000) {
    const remainingSec = Math.max(1, Math.ceil((intervalMs - elapsedMs) / 1000));
    return {
      enabled,
      intervalMinutes,
      allCaughtUp: false,
      skipped: true,
      lastSentAt: latestRow?.created_at ?? null,
      nextReminderInSeconds: remainingSec,
      snapshot,
      push: {
        adminConfigured: adminStatus.configured,
        devices: tokens.length,
        sent: 0,
        failed: 0,
      },
    };
  }

  // Keep a single clean rolling in-app alert row so the feed never gets flooded while accurately storing lastSentAt
  const nowIso = new Date(nowMs).toISOString();
  if (existingRows.length > 0) {
    await db
      .from('notifications')
      .delete()
      .eq('user_id', userId)
      .in('id', existingRows.map((r) => r.id));
  }
  await db.from('notifications').insert({
    user_id: userId,
    type: 'task_reminder',
    title: snapshot.summaryTitle,
    message: snapshot.summaryBody,
    link: MISSING_WORK_LINK,
    read: false,
    created_at: nowIso,
  });

  // Pick the most actionable deep link when tapping the notification
  const primaryLink =
    snapshot.habits.length > 0
      ? '/tracker'
      : snapshot.tasks.length > 0
        ? '/tasks'
        : snapshot.deadlines.length > 0
          ? snapshot.deadlines[0].link
          : snapshot.university.length > 0
            ? '/university'
            : '/dashboard';

  const pushRes = await sendFcmPushToTokens(tokens, {
    title: snapshot.summaryTitle,
    body: snapshot.summaryBody,
    link: primaryLink,
    type: snapshot.habits.length > 0 ? 'daily_tracker' : 'task_reminder',
    tag: 'ayuob-missing-work-today',
    urgent: true,
    origin: options.origin,
  });

  if (pushRes.invalidTokens.length > 0) {
    await removeInvalidPushTokens(userId, pushRes.invalidTokens);
  }

  return {
    enabled,
    intervalMinutes,
    allCaughtUp: false,
    skipped: false,
    lastSentAt: nowIso,
    nextReminderInSeconds: Math.round(intervalMs / 1000),
    snapshot,
    push: {
      adminConfigured: pushRes.adminConfigured,
      devices: tokens.length,
      sent: pushRes.sent,
      failed: pushRes.failed,
      latencyMs: pushRes.latencyMs,
      reason: pushRes.reason,
    },
  };
}
