import type { RestDaysConfig } from '../types';

export const REST_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const REST_DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const DEFAULT_REST_DAYS_CONFIG: RestDaysConfig = {
  weekly_days: [],
  custom_dates: [],
  date_notes: {},
  pause_reminders: true,
  protect_streaks: true,
};

export function normalizeRestDaysConfig(raw?: Partial<RestDaysConfig> | null): RestDaysConfig {
  const weekly = Array.isArray(raw?.weekly_days)
    ? Array.from(new Set(raw.weekly_days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b)
    : [];
  const custom = Array.isArray(raw?.custom_dates)
    ? Array.from(new Set(raw.custom_dates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort()
    : [];
  const notes: Record<string, string> = {};
  if (raw?.date_notes && typeof raw.date_notes === 'object') {
    for (const [k, v] of Object.entries(raw.date_notes)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string' && v.trim()) {
        notes[k] = v.trim().slice(0, 120);
      }
    }
  }
  return {
    weekly_days: weekly,
    custom_dates: custom,
    date_notes: notes,
    pause_reminders: raw?.pause_reminders !== false,
    protect_streaks: raw?.protect_streaks !== false,
  };
}

export function localIsoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dayOfWeekFromIso(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getDay();
}

export function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return localIsoDate(dt);
}

/** True if isoDate (YYYY-MM-DD) is configured as a recurring weekly rest day or a custom rest date. */
export function isRestDay(isoDate: string, config?: Partial<RestDaysConfig> | null): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const cfg = normalizeRestDaysConfig(config);
  if (cfg.custom_dates.includes(isoDate)) return true;
  const dow = dayOfWeekFromIso(isoDate);
  return cfg.weekly_days.includes(dow);
}

/** Returns a human-friendly reason why a date is a Rest Day (or null if it's a normal workday). */
export function getRestDayReason(isoDate: string, config?: Partial<RestDaysConfig> | null): string | null {
  const cfg = normalizeRestDaysConfig(config);
  if (cfg.custom_dates.includes(isoDate)) {
    return cfg.date_notes?.[isoDate] || 'Scheduled Rest & Recovery Day';
  }
  const dow = dayOfWeekFromIso(isoDate);
  if (cfg.weekly_days.includes(dow)) {
    return `Weekly Rest Day (${REST_DAY_FULL[dow]})`;
  }
  return null;
}

/** Finds the next non-rest working day starting after `fromIso` (or including `fromIso` if skipStart=false). */
export function getNextWorkdayIso(
  fromIso: string,
  config?: Partial<RestDaysConfig> | null,
  skipStart = true,
): string {
  const cfg = normalizeRestDaysConfig(config);
  let cursor = skipStart ? addDaysIso(fromIso, 1) : fromIso;
  for (let i = 0; i < 31; i += 1) {
    if (!isRestDay(cursor, cfg)) return cursor;
    cursor = addDaysIso(cursor, 1);
  }
  // Fallback if all 7 days are marked as rest
  return skipStart ? addDaysIso(fromIso, 1) : fromIso;
}

/** Returns the next `count` non-rest working days starting from `fromIso` (excluding `fromIso` when skipStart=true). */
export function getUpcomingWorkdays(
  fromIso: string,
  count: number,
  config?: Partial<RestDaysConfig> | null,
  skipStart = true,
): string[] {
  const cfg = normalizeRestDaysConfig(config);
  const out: string[] = [];
  let cursor = skipStart ? addDaysIso(fromIso, 1) : fromIso;
  for (let i = 0; i < 45 && out.length < count; i += 1) {
    if (!isRestDay(cursor, cfg)) out.push(cursor);
    cursor = addDaysIso(cursor, 1);
  }
  while (out.length < count) {
    out.push(addDaysIso(fromIso, out.length + 1));
  }
  return out;
}

/** Finds the upcoming Rest Day within the next 30 days (including today if daysAway === 0). */
export function getNextRestDayInfo(
  fromIso: string,
  config?: Partial<RestDaysConfig> | null,
): { iso: string; label: string; reason: string; daysAway: number } | null {
  const cfg = normalizeRestDaysConfig(config);
  if (cfg.weekly_days.length === 0 && cfg.custom_dates.length === 0) return null;
  for (let i = 0; i <= 30; i += 1) {
    const candidate = addDaysIso(fromIso, i);
    if (isRestDay(candidate, cfg)) {
      const dow = dayOfWeekFromIso(candidate);
      const dt = new Date(`${candidate}T12:00:00`);
      const label = i === 0
        ? 'Today'
        : i === 1
          ? `Tomorrow (${REST_DAY_LABELS[dow]})`
          : `${REST_DAY_FULL[dow]}, ${dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      return {
        iso: candidate,
        label,
        reason: getRestDayReason(candidate, cfg) || 'Rest Day',
        daysAway: i,
      };
    }
  }
  return null;
}

export function formatWeeklyRestSummary(config?: Partial<RestDaysConfig> | null): string {
  const cfg = normalizeRestDaysConfig(config);
  if (cfg.weekly_days.length === 0) {
    return cfg.custom_dates.length > 0 ? `${cfg.custom_dates.length} custom rest day${cfg.custom_dates.length === 1 ? '' : 's'}` : 'No rest days set';
  }
  return cfg.weekly_days.map((d) => REST_DAY_LABELS[d]).join(' & ');
}

/**
 * Computes active habit streak with Rest Day Protection:
 * - If today isn't checked yet, starts evaluating from yesterday so streaks don't drop to 0 in the morning.
 * - Rest days (when protect_streaks !== false) preserve the streak without penalizing missed check-ins.
 * - Checking off a habit ON a rest day still counts as a +1 bonus streak day!
 */
export function computeStreakWithRestProtection(
  trackerId: string,
  checkedSet: Set<string>,
  referenceDate: string,
  config?: Partial<RestDaysConfig> | null,
): number {
  const cfg = normalizeRestDaysConfig(config);
  const protect = cfg.protect_streaks !== false;

  let streak = 0;
  let cursor = referenceDate;

  // If today isn't checked yet, don't kill the active streak before the day ends
  if (!checkedSet.has(`${trackerId}:${cursor}`)) {
    cursor = addDaysIso(cursor, -1);
  }

  for (let i = 0; i < 90; i += 1) {
    const checked = checkedSet.has(`${trackerId}:${cursor}`);
    if (checked) {
      streak += 1;
      cursor = addDaysIso(cursor, -1);
      continue;
    }
    if (protect && isRestDay(cursor, cfg)) {
      // Rest day preserves streak without breaking it
      cursor = addDaysIso(cursor, -1);
      continue;
    }
    break;
  }
  return streak;
}
