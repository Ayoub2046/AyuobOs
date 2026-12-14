import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';
import LoadingSkeleton from '../ui/LoadingSkeleton';

interface HabitTracker {
  id: string;
  title: string;
  item_type: 'project' | 'lesson' | 'habit';
  project_id: string | null;
  course_id: string | null;
  learning_path_id: string | null;
  color: string;
  assigned_days: number[];
  monthly_target: number;
}

interface HabitTrackerLog {
  id: string;
  tracker_id: string;
  log_date: string;
  completed: boolean;
}

interface TrackerResponse {
  trackers: HabitTracker[];
  logs: HabitTrackerLog[];
}

const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function computeStreak(trackerId: string, checkedSet: Set<string>, referenceDate: string): number {
  let streak = 0;
  const cursor = new Date(`${referenceDate}T12:00:00`);
  if (!checkedSet.has(`${trackerId}:${localIsoDate(cursor)}`)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 62; i += 1) {
    if (!checkedSet.has(`${trackerId}:${localIsoDate(cursor)}`)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export default function DashboardDailyTracker() {
  const toast = useToast();
  const [trackers, setTrackers] = useState<HabitTracker[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => localIsoDate(today), [today]);
  const todayDow = today.getDay();
  const currentMonthKey = useMemo(() => getMonthKey(today), [today]);

  // Last 7 days ending today (so Today is always the prominent right-most active day!)
  const last7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
      return {
        date: localIsoDate(d),
        dayNum: d.getDate(),
        dow: d.getDay(),
        isToday: i === 6,
        monthKey: getMonthKey(d),
      };
    });
  }, [today]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const uniqueMonths = [...new Set(last7Days.map((d) => d.monthKey))];
      const responses = await Promise.all(
        uniqueMonths.map((m) => api.get<TrackerResponse>('/api/tracker', { month: m })),
      );
      const currentResp = responses[responses.length - 1];
      setTrackers(currentResp?.trackers ?? []);

      const nextSet = new Set<string>();
      for (const resp of responses) {
        for (const log of resp?.logs ?? []) {
          if (log.completed) nextSet.add(`${log.tracker_id}:${log.log_date}`);
        }
      }
      setCheckedKeys(nextSet);
    } catch {
      /* Silent fallback so dashboard stays resilient */
    } finally {
      setLoading(false);
    }
  }, [last7Days]);

  useEffect(() => {
    void load();
    const onSync = () => void load();
    window.addEventListener('ayuob:tracker-updated', onSync);
    return () => window.removeEventListener('ayuob:tracker-updated', onSync);
  }, [load]);

  async function toggleDay(tracker: HabitTracker, logDate: string) {
    const key = `${tracker.id}:${logDate}`;
    const nextCompleted = !checkedKeys.has(key);

    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (nextCompleted) next.add(key);
      else next.delete(key);
      return next;
    });

    try {
      await api.post(`/api/tracker/${tracker.id}/toggle`, { log_date: logDate, completed: nextCompleted });
      window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
      if (nextCompleted && logDate === todayIso) {
        toast.success('Great work!', `Checked off "${tracker.title}" for today.`);
      }
    } catch (err) {
      setCheckedKeys((prev) => {
        const next = new Set(prev);
        if (nextCompleted) next.delete(key);
        else next.add(key);
        return next;
      });
      toast.error('Could not save check-in', err instanceof Error ? err.message : undefined);
    }
  }

  const stats = useMemo(() => {
    let scheduledToday = 0;
    let doneToday = 0;
    let totalThisMonth = 0;
    let bestStreak = 0;

    for (const t of trackers) {
      if (t.assigned_days.includes(todayDow)) {
        scheduledToday += 1;
        if (checkedKeys.has(`${t.id}:${todayIso}`)) doneToday += 1;
      } else if (checkedKeys.has(`${t.id}:${todayIso}`)) {
        doneToday += 1;
      }
      const st = computeStreak(t.id, checkedKeys, todayIso);
      if (st > bestStreak) bestStreak = st;
    }

    for (const key of checkedKeys) {
      const datePart = key.split(':')[1] ?? '';
      if (datePart.startsWith(currentMonthKey)) totalThisMonth += 1;
    }

    const denom = Math.max(scheduledToday, doneToday, trackers.length ? 1 : 0);
    const todayPct = denom > 0 ? Math.min(100, Math.round((doneToday / denom) * 100)) : 0;

    let motivation = 'Check off your daily projects & lessons to build unstoppable consistency.';
    if (trackers.length > 0) {
      if (todayPct >= 100) motivation = 'All scheduled check-ins done today — incredible discipline!';
      else if (todayPct >= 50) motivation = 'Strong momentum today — finish the rest to lock in your streak!';
      else if (doneToday > 0) motivation = 'Great start today — keep checking off your daily work!';
      else motivation = `${scheduledToday || trackers.length} item${(scheduledToday || trackers.length) === 1 ? '' : 's'} ready for today — click a box to start your streak.`;
    }

    return { scheduledToday, doneToday, totalThisMonth, bestStreak, todayPct, motivation };
  }, [trackers, checkedKeys, todayDow, todayIso, currentMonthKey]);

  const monthCheckCountFor = (trackerId: string) => {
    let count = 0;
    for (const key of checkedKeys) {
      if (key.startsWith(`${trackerId}:${currentMonthKey}`)) count += 1;
    }
    return count;
  };

  const shownTrackers = trackers.slice(0, 6);
  const todayFormatted = today.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="dash-card dash-tracker-card mb-3">
      {/* Top Motivational Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <div className="d-flex align-items-center gap-3 min-w-0">
          <span className="dash-tracker-icon" aria-hidden="true">
            <i className="bi bi-calendar2-check-fill" />
          </span>
          <div className="min-w-0">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <h3 className="dash-card-title mb-0">Daily Momentum &amp; Project Tracker</h3>
              <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                {todayFormatted}
              </span>
            </div>
            <div className="small text-muted-ayuob mt-1">{stats.motivation}</div>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {trackers.length > 0 && (
            <>
              <span className="proj-meta-pill" style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.74rem' }}>
                <i className="bi bi-check-circle-fill" />
                {stats.doneToday}/{Math.max(stats.scheduledToday, stats.doneToday)} Today
              </span>
              {stats.bestStreak > 0 && (
                <span className="proj-meta-pill" style={{ background: '#ffedd5', color: '#c2410c', fontSize: '0.74rem' }}>
                  <i className="bi bi-fire" />
                  {stats.bestStreak}d Streak
                </span>
              )}
            </>
          )}
          <a href="/tracker" className="proj-soft-lime-btn text-decoration-none">
            <span>Full Month Sheet</span>
            <i className="bi bi-arrow-right" />
          </a>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : trackers.length === 0 ? (
        <div className="dash-tracker-empty">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-4 flex-shrink-0"
                style={{ width: 46, height: 46, background: 'rgba(132, 230, 31, 0.22)', color: '#15803d', fontSize: '1.35rem' }}
              >
                <i className="bi bi-rocket-takeoff-fill" />
              </span>
              <div>
                <div className="fw-bold small">Turn daily discipline into visible progress</div>
                <div className="text-muted-ayuob small">
                  Add your active projects or study lessons to track every day you show up — right from your main dashboard.
                </div>
              </div>
            </div>
            <a href="/tracker" className="proj-lime-btn text-decoration-none">
              <i className="bi bi-plus-lg" />
              <span>Set Up Daily Tracker</span>
            </a>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Touch-First Card Layout (< 768px — zero horizontal scroll) */}
          <div className="d-flex flex-column gap-2 d-md-none">
            {shownTrackers.map((t) => {
              const monthCount = monthCheckCountFor(t.id);
              const pct = Math.min(100, Math.round((monthCount / Math.max(1, t.monthly_target)) * 100));
              const streak = computeStreak(t.id, checkedKeys, todayIso);
              const doneToday = checkedKeys.has(`${t.id}:${todayIso}`);
              const href = t.project_id ? `/projects/${t.project_id}` : t.item_type === 'lesson' ? '/learning' : '/tracker';
              const typeChip =
                t.item_type === 'project'
                  ? { label: 'Project', bg: '#dbeafe', color: '#1d4ed8' }
                  : t.item_type === 'lesson'
                    ? { label: 'Lesson', bg: '#ede9fe', color: '#6d28d9' }
                    : { label: 'Habit', bg: '#dcfce7', color: '#15803d' };

              return (
                <div key={t.id} className="habit-mobile-card">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <span className="habit-color-dot" style={{ background: t.color }} />
                      <a href={href} className="fw-bold small text-decoration-none text-reset text-truncate">
                        {t.title}
                      </a>
                      <span
                        className="badge rounded-pill flex-shrink-0"
                        style={{ background: typeChip.bg, color: typeChip.color, fontSize: '0.6rem', padding: '2px 7px' }}
                      >
                        {typeChip.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`habit-today-pill-btn flex-shrink-0 ${doneToday ? 'is-done' : ''}`}
                      style={doneToday ? { background: t.color } : undefined}
                      onClick={() => void toggleDay(t, todayIso)}
                    >
                      <i className={`bi ${doneToday ? 'bi-check-lg' : 'bi-circle'}`} />
                      <span>{doneToday ? 'Done' : 'Today'}</span>
                    </button>
                  </div>

                  {/* 7 equal-width day tiles fitting 100% phone width */}
                  <div className="habit-mobile-7grid mb-2">
                    {last7Days.map((d) => {
                      const checked = checkedKeys.has(`${t.id}:${d.date}`);
                      const isScheduled = t.assigned_days.includes(d.dow);
                      return (
                        <div key={d.date} className={`habit-mobile-day-tile ${d.isToday ? 'is-today' : ''}`}>
                          <span className="habit-mobile-day-dow">{d.isToday ? 'NOW' : DOW_SHORT[d.dow].slice(0, 2)}</span>
                          <span className="habit-mobile-day-num">{d.dayNum}</span>
                          <button
                            type="button"
                            className={`habit-mobile-check ${checked ? 'is-checked' : isScheduled ? 'is-scheduled' : 'is-optional'}`}
                            style={checked ? { background: t.color, borderColor: t.color } : undefined}
                            aria-pressed={checked}
                            aria-label={`${t.title} on ${d.date}`}
                            onClick={() => void toggleDay(t, d.date)}
                          >
                            {checked && <i className="bi bi-check-lg" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom progress + streak */}
                  <div className="d-flex align-items-center gap-2">
                    <div className="progress flex-grow-1" style={{ height: 5 }}>
                      <div className="progress-bar" style={{ width: `${pct}%`, background: t.color }} />
                    </div>
                    <span className="fw-bold" style={{ fontSize: '0.7rem' }}>{monthCount}/{t.monthly_target}</span>
                    <span className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>{pct}%</span>
                    {streak > 0 && (
                      <span style={{ color: '#ea580c', fontWeight: 700, fontSize: '0.7rem' }}>
                        <i className="bi bi-fire" />{streak}d
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet 7-Day Interactive Sheet (>= 768px) */}
          <div className="dash-tracker-table-wrap d-none d-md-block">
            <table className="dash-tracker-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 190 }}>Project / Lesson</th>
                  {last7Days.map((d) => (
                    <th key={d.date} className={`text-center ${d.isToday ? 'is-today-col' : ''}`} style={{ width: 46 }}>
                      <div style={{ fontSize: '0.62rem', color: d.isToday ? '#15803d' : 'var(--ayuob-muted)', fontWeight: 700 }}>
                        {d.isToday ? 'TODAY' : DOW_SHORT[d.dow]}
                      </div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 800 }}>{d.dayNum}</div>
                    </th>
                  ))}
                  <th className="text-end" style={{ minWidth: 112 }}>Month Goal</th>
                </tr>
              </thead>
              <tbody>
                {shownTrackers.map((t) => {
                  const monthCount = monthCheckCountFor(t.id);
                  const pct = Math.min(100, Math.round((monthCount / Math.max(1, t.monthly_target)) * 100));
                  const streak = computeStreak(t.id, checkedKeys, todayIso);
                  const href = t.project_id ? `/projects/${t.project_id}` : t.item_type === 'lesson' ? '/learning' : '/tracker';
                  const typeChip =
                    t.item_type === 'project'
                      ? { label: 'Project', bg: '#dbeafe', color: '#1d4ed8' }
                      : t.item_type === 'lesson'
                        ? { label: 'Lesson', bg: '#ede9fe', color: '#6d28d9' }
                        : { label: 'Habit', bg: '#dcfce7', color: '#15803d' };

                  return (
                    <tr key={t.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2 min-w-0">
                          <span className="habit-color-dot" style={{ background: t.color }} />
                          <a href={href} className="fw-semibold small text-decoration-none text-reset text-truncate" style={{ maxWidth: 200 }}>
                            {t.title}
                          </a>
                          <span
                            className="badge rounded-pill d-none d-sm-inline-block"
                            style={{ background: typeChip.bg, color: typeChip.color, fontSize: '0.6rem', padding: '2px 7px' }}
                          >
                            {typeChip.label}
                          </span>
                        </div>
                      </td>

                      {last7Days.map((d) => {
                        const checked = checkedKeys.has(`${t.id}:${d.date}`);
                        const isScheduled = t.assigned_days.includes(d.dow);
                        return (
                          <td key={d.date} className={`text-center ${d.isToday ? 'is-today-col' : ''}`}>
                            <button
                              type="button"
                              className={`habit-cell-btn ${d.isToday ? 'is-today-btn' : ''} ${checked ? 'is-checked' : isScheduled ? 'is-scheduled' : 'is-optional'}`}
                              style={checked ? { background: t.color, borderColor: t.color } : undefined}
                              aria-pressed={checked}
                              aria-label={`${t.title} on ${d.date}`}
                              title={`${t.title} · ${d.isToday ? 'Today' : d.date}`}
                              onClick={() => void toggleDay(t, d.date)}
                            >
                              {checked && <i className="bi bi-check-lg" />}
                            </button>
                          </td>
                        );
                      })}

                      <td className="text-end">
                        <div className="d-flex align-items-center justify-content-end gap-2 mb-1" style={{ fontSize: '0.72rem' }}>
                          {streak > 0 && (
                            <span style={{ color: '#ea580c', fontWeight: 700 }} title={`${streak}-day streak`}>
                              <i className="bi bi-fire" />{streak}
                            </span>
                          )}
                          <span className="fw-bold">{monthCount}/{t.monthly_target}</span>
                          <span className="text-muted-ayuob">{pct}%</span>
                        </div>
                        <div className="progress ms-auto" style={{ height: 5, maxWidth: 105 }}>
                          <div className="progress-bar" style={{ width: `${pct}%`, background: t.color }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bottom Today Consistency Progress Footer */}
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mt-3 pt-2 border-top border-ayuob">
            <div className="d-flex align-items-center gap-3 flex-grow-1" style={{ minWidth: 200 }}>
              <span className="small fw-bold text-nowrap">Today&apos;s Momentum</span>
              <div className="proj-detail-progress-track flex-grow-1" style={{ height: 8, maxWidth: 260 }}>
                <div className="proj-detail-progress-fill" style={{ width: `${stats.todayPct}%` }} />
              </div>
              <span className="small fw-bold" style={{ color: '#16a34a' }}>{stats.todayPct}%</span>
            </div>

            <div className="d-flex align-items-center gap-3 small">
              <span className="text-muted-ayuob">
                <i className="bi bi-check2-all text-success me-1" />
                <strong>{stats.totalThisMonth}</strong> check-ins this month
              </span>
              {trackers.length > shownTrackers.length && (
                <a href="/tracker" className="fw-semibold text-decoration-none" style={{ color: '#4d7c0f' }}>
                  +{trackers.length - shownTrackers.length} more →
                </a>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
