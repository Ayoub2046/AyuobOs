import { randomUUID } from 'node:crypto';
import { getAdmin } from './supabase.js';
import { AppError, notFound } from '../utils/response.js';
import { archiveCustomRecycleEntry } from './recycleBin.js';

export type TrackerItemType = 'project' | 'lesson' | 'habit';

export interface HabitTrackerRecord {
  id: string;
  user_id: string;
  title: string;
  item_type: TrackerItemType;
  project_id: string | null;
  course_id: string | null;
  learning_path_id: string | null;
  color: string;
  /** 0 = Sun, 1 = Mon ... 6 = Sat */
  assigned_days: number[];
  monthly_target: number;
  /** Months (YYYY-MM) where the user removed this tracker without deleting other months. */
  excluded_months: string[];
  /** If set (YYYY-MM), this tracker only belongs to that specific month. */
  only_month: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HabitTrackerLogRecord {
  id: string;
  user_id: string;
  tracker_id: string;
  log_date: string; // YYYY-MM-DD
  completed: boolean;
  notes: string | null;
  created_at: string;
}

const FALLBACK_TRACKER_ACTION = 'ayuob_tracker_item';
const FALLBACK_LOG_ACTION = 'ayuob_tracker_log';
const MONTH_RE = /^\d{4}-\d{2}$/;

let dedicatedTablesReady: boolean | null = null;

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('habit_tracker') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')))
  );
}

async function hasDedicatedTables(): Promise<boolean> {
  if (dedicatedTablesReady !== null) return dedicatedTablesReady;
  const { error } = await getAdmin().from('habit_trackers').select('id').limit(1);
  if (!error) {
    dedicatedTablesReady = true;
    return true;
  }
  if (isMissingTable(error)) {
    dedicatedTablesReady = false;
    return false;
  }
  return false;
}

function monthDateBounds(monthKey: string): { startDate: string; endDate: string } {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

function normalizeTracker(row: Record<string, unknown>, idOverride?: string, createdAtOverride?: string): HabitTrackerRecord {
  const rawDays = Array.isArray(row.assigned_days)
    ? (row.assigned_days as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    : [0, 1, 2, 3, 4, 5, 6];
  const rawExcluded = Array.isArray(row.excluded_months)
    ? (row.excluded_months as unknown[]).map(String).filter((m) => MONTH_RE.test(m))
    : [];
  const rawOnly = typeof row.only_month === 'string' && MONTH_RE.test(row.only_month) ? row.only_month : null;

  return {
    id: idOverride ?? String(row.id),
    user_id: String(row.user_id),
    title: String(row.title ?? 'Untitled tracker'),
    item_type: (['project', 'lesson', 'habit'].includes(String(row.item_type)) ? String(row.item_type) : 'project') as TrackerItemType,
    project_id: typeof row.project_id === 'string' && row.project_id ? row.project_id : null,
    course_id: typeof row.course_id === 'string' && row.course_id ? row.course_id : null,
    learning_path_id: typeof row.learning_path_id === 'string' && row.learning_path_id ? row.learning_path_id : null,
    color: typeof row.color === 'string' && row.color ? row.color : '#22c55e',
    assigned_days: rawDays.length ? [...new Set(rawDays)].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6],
    monthly_target: Math.min(31, Math.max(1, Number(row.monthly_target) || 20)),
    excluded_months: [...new Set(rawExcluded)].sort(),
    only_month: rawOnly,
    active: row.active !== false,
    created_at: createdAtOverride ?? String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? createdAtOverride ?? new Date().toISOString()),
  };
}

function partitionTrackersForMonth(
  allTrackers: HabitTrackerRecord[],
  targetMonth: string,
): { trackers: HabitTrackerRecord[]; hiddenTrackers: HabitTrackerRecord[] } {
  const trackers: HabitTrackerRecord[] = [];
  const hiddenTrackers: HabitTrackerRecord[] = [];

  for (const t of allTrackers) {
    if (t.only_month && t.only_month !== targetMonth) continue;
    if (t.excluded_months.includes(targetMonth)) {
      hiddenTrackers.push(t);
    } else {
      trackers.push(t);
    }
  }
  return { trackers, hiddenTrackers };
}

export async function listTrackersAndLogs(
  userId: string,
  month?: string, // YYYY-MM
): Promise<{ trackers: HabitTrackerRecord[]; hidden_trackers: HabitTrackerRecord[]; logs: HabitTrackerLogRecord[] }> {
  const db = getAdmin();
  const targetMonth = month && MONTH_RE.test(month) ? month : new Date().toISOString().slice(0, 7);
  const { startDate, endDate } = monthDateBounds(targetMonth);

  if (await hasDedicatedTables()) {
    const [tRes, lRes] = await Promise.all([
      db.from('habit_trackers').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      db
        .from('habit_tracker_logs')
        .select('*')
        .eq('user_id', userId)
        .gte('log_date', startDate)
        .lte('log_date', endDate),
    ]);
    if (tRes.error) throw new AppError(tRes.error.message, 500, 'DATABASE_ERROR');
    if (lRes.error) throw new AppError(lRes.error.message, 500, 'DATABASE_ERROR');
    const all = (tRes.data ?? []).map((r) => normalizeTracker(r as Record<string, unknown>));
    const { trackers, hiddenTrackers } = partitionTrackersForMonth(all, targetMonth);
    return {
      trackers,
      hidden_trackers: hiddenTrackers,
      logs: (lRes.data ?? []) as HabitTrackerLogRecord[],
    };
  }

  // Zero-migration Supabase Postgres storage in activity_logs
  const [tFb, lFb] = await Promise.all([
    db
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('action', FALLBACK_TRACKER_ACTION)
      .order('created_at', { ascending: true }),
    db
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('action', FALLBACK_LOG_ACTION)
      .order('created_at', { ascending: true }),
  ]);
  if (tFb.error) throw new AppError(tFb.error.message, 500, 'DATABASE_ERROR');
  if (lFb.error) throw new AppError(lFb.error.message, 500, 'DATABASE_ERROR');

  const all = (tFb.data ?? []).map((row) => {
    const md = (row.metadata as Record<string, unknown>) ?? {};
    return normalizeTracker({ ...md, user_id: row.user_id }, String(row.id), String(row.created_at));
  });
  const { trackers, hiddenTrackers } = partitionTrackersForMonth(all, targetMonth);

  const logs: HabitTrackerLogRecord[] = [];
  for (const row of lFb.data ?? []) {
    const md = (row.metadata as Record<string, unknown>) ?? {};
    const logDate = String(md.log_date ?? '');
    if (!logDate || logDate < startDate || logDate > endDate) continue;
    logs.push({
      id: String(row.id),
      user_id: String(row.user_id),
      tracker_id: String(row.entity_id ?? md.tracker_id ?? ''),
      log_date: logDate,
      completed: md.completed !== false,
      notes: typeof md.notes === 'string' ? md.notes : null,
      created_at: String(row.created_at),
    });
  }

  return { trackers, hidden_trackers: hiddenTrackers, logs };
}

export async function createTracker(
  userId: string,
  input: {
    title: string;
    item_type: TrackerItemType;
    project_id?: string | null;
    course_id?: string | null;
    learning_path_id?: string | null;
    color?: string;
    assigned_days?: number[];
    monthly_target?: number;
    only_month?: string | null;
  },
): Promise<HabitTrackerRecord> {
  const db = getAdmin();
  const payload = {
    user_id: userId,
    title: input.title.trim(),
    item_type: input.item_type,
    project_id: input.project_id || null,
    course_id: input.course_id || null,
    learning_path_id: input.learning_path_id || null,
    color: input.color || '#22c55e',
    assigned_days: input.assigned_days?.length ? [...new Set(input.assigned_days)].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6],
    monthly_target: Math.min(31, Math.max(1, input.monthly_target ?? 20)),
    excluded_months: [] as string[],
    only_month: input.only_month && MONTH_RE.test(input.only_month) ? input.only_month : null,
    active: true,
  };

  if (await hasDedicatedTables()) {
    const { data, error } = await db.from('habit_trackers').insert(payload).select('*').single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    return normalizeTracker(data as Record<string, unknown>);
  }

  const now = new Date().toISOString();
  const entityId = randomUUID();
  const { data, error } = await db
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: FALLBACK_TRACKER_ACTION,
      entity_type: payload.item_type,
      entity_id: entityId,
      metadata: { ...payload, updated_at: now },
    })
    .select('*')
    .single();
  if (error || !data) throw new AppError(error?.message || 'Could not create tracker', 400, 'DATABASE_ERROR');
  return normalizeTracker({ ...(data.metadata as Record<string, unknown>), user_id: userId }, String(data.id), String(data.created_at));
}

export async function updateTracker(
  id: string,
  userId: string,
  patch: Partial<{
    title: string;
    item_type: TrackerItemType;
    project_id: string | null;
    course_id: string | null;
    learning_path_id: string | null;
    color: string;
    assigned_days: number[];
    monthly_target: number;
    excluded_months: string[];
    only_month: string | null;
    active: boolean;
  }>,
): Promise<HabitTrackerRecord> {
  const db = getAdmin();
  if (await hasDedicatedTables()) {
    const { data, error } = await db
      .from('habit_trackers')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    if (!data) notFound('Tracker not found');
    return normalizeTracker(data as Record<string, unknown>);
  }

  const { data: existing, error: getErr } = await db
    .from('activity_logs')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .eq('action', FALLBACK_TRACKER_ACTION)
    .maybeSingle();
  if (getErr) throw new AppError(getErr.message, 500, 'DATABASE_ERROR');
  if (!existing) notFound('Tracker not found');

  const merged = {
    ...((existing.metadata as Record<string, unknown>) ?? {}),
    ...patch,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db
    .from('activity_logs')
    .update({ metadata: merged })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw new AppError(error?.message || 'Could not update tracker', 400, 'DATABASE_ERROR');
  return normalizeTracker({ ...(data.metadata as Record<string, unknown>), user_id: userId }, String(data.id), String(data.created_at));
}

async function getSingleTracker(id: string, userId: string): Promise<HabitTrackerRecord> {
  const db = getAdmin();
  if (await hasDedicatedTables()) {
    const { data, error } = await db
      .from('habit_trackers')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) notFound('Tracker not found');
    return normalizeTracker(data as Record<string, unknown>);
  }

  const { data, error } = await db
    .from('activity_logs')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .eq('action', FALLBACK_TRACKER_ACTION)
    .maybeSingle();
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  if (!data) notFound('Tracker not found');
  return normalizeTracker({ ...((data.metadata as Record<string, unknown>) ?? {}), user_id: userId }, String(data.id), String(data.created_at));
}

async function deleteTrackerLogsForMonth(trackerId: string, userId: string, monthKey: string): Promise<void> {
  const db = getAdmin();
  const { startDate, endDate } = monthDateBounds(monthKey);

  if (await hasDedicatedTables()) {
    await db
      .from('habit_tracker_logs')
      .delete()
      .eq('tracker_id', trackerId)
      .eq('user_id', userId)
      .gte('log_date', startDate)
      .lte('log_date', endDate);
    return;
  }

  const { data: logs } = await db
    .from('activity_logs')
    .select('id, metadata')
    .eq('user_id', userId)
    .eq('action', FALLBACK_LOG_ACTION)
    .eq('entity_id', trackerId);

  const idsToDelete = (logs ?? [])
    .filter((r) => {
      const d = String((r.metadata as Record<string, unknown>)?.log_date ?? '');
      return d >= startDate && d <= endDate;
    })
    .map((r) => String(r.id));

  if (idsToDelete.length) {
    await db.from('activity_logs').delete().in('id', idsToDelete).eq('user_id', userId);
  }
}

async function fetchTrackerLogs(
  trackerId: string,
  userId: string,
  monthKey?: string,
): Promise<Array<{ log_date: string }>> {
  const db = getAdmin();
  const bounds = monthKey ? monthDateBounds(monthKey) : null;

  if (await hasDedicatedTables()) {
    let q = db.from('habit_tracker_logs').select('log_date').eq('tracker_id', trackerId).eq('user_id', userId);
    if (bounds) q = q.gte('log_date', bounds.startDate).lte('log_date', bounds.endDate);
    const { data } = await q;
    return (data ?? []).map((r) => ({ log_date: String((r as Record<string, unknown>).log_date) }));
  }

  const { data: logs } = await db
    .from('activity_logs')
    .select('metadata')
    .eq('user_id', userId)
    .eq('action', FALLBACK_LOG_ACTION)
    .eq('entity_id', trackerId);

  return (logs ?? [])
    .map((r) => String((r.metadata as Record<string, unknown>)?.log_date ?? ''))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && (!bounds || (d >= bounds.startDate && d <= bounds.endDate)))
    .map((log_date) => ({ log_date }));
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, 1));
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Deletes a tracker and archives a restorable snapshot into the Recycle Bin.
 * - When `month` (YYYY-MM) is provided: removes the tracker ONLY from that month (clearing only that month's check-ins)
 *   while keeping all other months intact, AND stores a restorable snapshot in Recycle Bin.
 * - When `month` is omitted: deletes the tracker and all its check-in logs across every month,
 *   archiving the full tracker + all logs into Recycle Bin.
 */
export async function deleteTracker(id: string, userId: string, month?: string): Promise<{ scope: 'month' | 'all' }> {
  const existing = await getSingleTracker(id, userId);

  if (month && MONTH_RE.test(month)) {
    const monthLogs = await fetchTrackerLogs(id, userId, month);
    const niceMonth = formatMonthLabel(month);
    const wasOnlyMonth = existing.only_month === month;

    await archiveCustomRecycleEntry({
      sourceTable: 'habit_tracker_month',
      entityType: 'monthly tracker',
      originalId: existing.id,
      title: `${existing.title} (${niceMonth})`,
      subtitle: `${existing.item_type} · Removed from ${niceMonth} only${monthLogs.length ? ` · ${monthLogs.length} check-in${monthLogs.length === 1 ? '' : 's'}` : ''}`,
      payload: { tracker: existing, month, was_only_month: wasOnlyMonth },
      relatedData: { logs: monthLogs },
      userId,
    });

    if (wasOnlyMonth) {
      await permanentlyPurgeTracker(id, userId);
      return { scope: 'month' };
    }
    const nextExcluded = [...new Set([...existing.excluded_months, month])].sort();
    await updateTracker(id, userId, { excluded_months: nextExcluded });
    await deleteTrackerLogsForMonth(id, userId, month);
    return { scope: 'month' };
  }

  const allLogs = await fetchTrackerLogs(id, userId);
  await archiveCustomRecycleEntry({
    sourceTable: 'habit_trackers',
    entityType: 'daily tracker',
    originalId: existing.id,
    title: existing.title,
    subtitle: `${existing.item_type} · All months${allLogs.length ? ` · ${allLogs.length} check-in${allLogs.length === 1 ? '' : 's'}` : ''}`,
    payload: existing as unknown as Record<string, unknown>,
    relatedData: { logs: allLogs },
    userId,
  });

  await permanentlyPurgeTracker(id, userId);
  return { scope: 'all' };
}

async function permanentlyPurgeTracker(id: string, userId: string): Promise<void> {
  const db = getAdmin();
  if (await hasDedicatedTables()) {
    const { data, error } = await db
      .from('habit_trackers')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) notFound('Tracker not found');
    return;
  }

  await db.from('activity_logs').delete().eq('user_id', userId).eq('action', FALLBACK_LOG_ACTION).eq('entity_id', id);
  const { data, error } = await db
    .from('activity_logs')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .eq('action', FALLBACK_TRACKER_ACTION)
    .select('id')
    .maybeSingle();
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  if (!data) notFound('Tracker not found');
}

/** Restores a previously month-removed tracker back into `month` (YYYY-MM). */
export async function restoreTrackerForMonth(id: string, userId: string, month: string): Promise<HabitTrackerRecord> {
  if (!MONTH_RE.test(month)) {
    throw new AppError('Invalid month format (expected YYYY-MM)', 400, 'VALIDATION_ERROR');
  }
  const existing = await getSingleTracker(id, userId);
  const nextExcluded = existing.excluded_months.filter((m) => m !== month);
  return updateTracker(id, userId, { excluded_months: nextExcluded });
}

export async function toggleTrackerDay(
  trackerId: string,
  logDate: string,
  userId: string,
  completed?: boolean,
): Promise<{ tracker_id: string; log_date: string; completed: boolean }> {
  const db = getAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
    throw new AppError('Invalid date format (expected YYYY-MM-DD)', 400, 'VALIDATION_ERROR');
  }

  if (await hasDedicatedTables()) {
    const { data: tracker } = await db.from('habit_trackers').select('id').eq('id', trackerId).eq('user_id', userId).maybeSingle();
    if (!tracker) notFound('Tracker not found');

    const { data: existing } = await db
      .from('habit_tracker_logs')
      .select('id, completed')
      .eq('tracker_id', trackerId)
      .eq('user_id', userId)
      .eq('log_date', logDate)
      .maybeSingle();

    const nextState = completed !== undefined ? completed : !(existing?.completed ?? false);
    if (!nextState) {
      if (existing) {
        await db.from('habit_tracker_logs').delete().eq('id', existing.id).eq('user_id', userId);
      }
      return { tracker_id: trackerId, log_date: logDate, completed: false };
    }

    if (existing) {
      await db.from('habit_tracker_logs').update({ completed: true }).eq('id', existing.id).eq('user_id', userId);
    } else {
      const { error } = await db.from('habit_tracker_logs').insert({
        user_id: userId,
        tracker_id: trackerId,
        log_date: logDate,
        completed: true,
      });
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
    return { tracker_id: trackerId, log_date: logDate, completed: true };
  }

  // Fallback storage in activity_logs
  const { data: tracker } = await db
    .from('activity_logs')
    .select('id')
    .eq('id', trackerId)
    .eq('user_id', userId)
    .eq('action', FALLBACK_TRACKER_ACTION)
    .maybeSingle();
  if (!tracker) notFound('Tracker not found');

  const { data: logsForTracker } = await db
    .from('activity_logs')
    .select('id, metadata')
    .eq('user_id', userId)
    .eq('action', FALLBACK_LOG_ACTION)
    .eq('entity_id', trackerId);

  const existing = (logsForTracker ?? []).find((r) => (r.metadata as Record<string, unknown>)?.log_date === logDate);
  const nextState = completed !== undefined ? completed : !existing;

  if (!nextState) {
    if (existing) {
      await db.from('activity_logs').delete().eq('id', existing.id).eq('user_id', userId);
    }
    return { tracker_id: trackerId, log_date: logDate, completed: false };
  }

  if (!existing) {
    const { error } = await db.from('activity_logs').insert({
      user_id: userId,
      action: FALLBACK_LOG_ACTION,
      entity_type: 'tracker_log',
      entity_id: trackerId,
      metadata: { tracker_id: trackerId, log_date: logDate, completed: true },
    });
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
  }
  return { tracker_id: trackerId, log_date: logDate, completed: true };
}
