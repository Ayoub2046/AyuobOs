import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import {
  addDaysIso,
  isRestDay,
  localIsoDate,
  normalizeRestDaysConfig,
} from '../../services/restDays';
import type { LearningSession, RestDaysConfig, Task } from '../../types';

interface TrackerLogRow {
  tracker_id: string;
  log_date: string;
  completed: boolean;
}

interface TrackerMonthResponse {
  trackers: Array<{ id: string; title: string; active: boolean }>;
  logs: TrackerLogRow[];
}

interface FocusStatsResponse {
  by_day?: Record<string, number>;
  total_minutes?: number;
  session_count?: number;
}

interface AnalyticsSummaryResponse {
  stats?: {
    total_tasks?: number;
    completed_tasks?: number;
    pending_tasks?: number;
    study_sessions?: number;
    study_minutes_total?: number;
  };
}

interface DaySummary {
  habits: number;
  tasks: number;
  focusMins: number;
  studyMins: number;
}

interface RealtimeTotals {
  completedTasks: number;
  totalTasks: number;
  completedTasksToday: number;
  studySessions: number;
  studyMinutes: number;
  focusSessions: number;
  focusMinutes: number;
}

const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 180, 365];

/** Convert a YYYY-MM-DD or ISO timestamp into the user's local YYYY-MM-DD key. */
function toLocalIso(value: string | null | undefined): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value.slice(0, 10);
  return localIsoDate(dt);
}

function streakRank(days: number): { label: string; icon: string; color: string } {
  if (days >= 30) return { label: 'Legend Mode', icon: 'bi-gem', color: '#38bdf8' };
  if (days >= 14) return { label: 'Unstoppable', icon: 'bi-lightning-charge-fill', color: '#97f827' };
  if (days >= 7) return { label: 'Consistency Pro', icon: 'bi-award-fill', color: '#fbbf24' };
  if (days >= 3) return { label: 'Momentum Builder', icon: 'bi-fire', color: '#fb923c' };
  if (days >= 1) return { label: 'Flame Ignited', icon: 'bi-stars', color: '#facc15' };
  return { label: 'Ready to Ignite', icon: 'bi-rocket-takeoff-fill', color: '#94a3b8' };
}

function computeProtectedStreak(
  activeDateSet: Set<string>,
  todayIso: string,
  restConfig: RestDaysConfig,
): number {
  const protect = restConfig.protect_streaks !== false;
  let streak = 0;
  let cursor = todayIso;

  // If user hasn't logged today yet, check from yesterday so active streaks stay alive all day
  if (!activeDateSet.has(cursor)) {
    cursor = addDaysIso(cursor, -1);
  }

  for (let i = 0; i < 90; i += 1) {
    if (activeDateSet.has(cursor)) {
      streak += 1;
      cursor = addDaysIso(cursor, -1);
      continue;
    }
    if (protect && isRestDay(cursor, restConfig)) {
      cursor = addDaysIso(cursor, -1);
      continue;
    }
    break;
  }
  return streak;
}

function computeBestStreakInWindow(
  activeDateSet: Set<string>,
  todayIso: string,
  windowDays: number,
  restConfig: RestDaysConfig,
): number {
  const protect = restConfig.protect_streaks !== false;
  let best = 0;
  let current = 0;
  for (let offset = windowDays - 1; offset >= 0; offset -= 1) {
    const iso = addDaysIso(todayIso, -offset);
    if (activeDateSet.has(iso)) {
      current += 1;
      if (current > best) best = current;
    } else if (protect && isRestDay(iso, restConfig)) {
      // Rest day bridges streak without incrementing
    } else {
      current = 0;
    }
  }
  return best;
}

export default function DashboardStreakShowcase() {
  const { session, settings } = useAuth();
  const userId = session?.user?.id ?? null;
  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );

  const [todayIso, setTodayIso] = useState(() => localIsoDate(new Date()));
  const todayIsRest = useMemo(() => isRestDay(todayIso, restConfig), [todayIso, restConfig]);

  const [loading, setLoading] = useState(true);
  const [dayMap, setDayMap] = useState<Map<string, DaySummary>>(() => new Map());
  const [habitDays, setHabitDays] = useState<Set<string>>(() => new Set());
  const [taskDays, setTaskDays] = useState<Set<string>>(() => new Set());
  const [focusDays, setFocusDays] = useState<Set<string>>(() => new Set());
  const [studyDays, setStudyDays] = useState<Set<string>>(() => new Set());
  const [totals, setTotals] = useState<RealtimeTotals>({
    completedTasks: 0,
    totalTasks: 0,
    completedTasksToday: 0,
    studySessions: 0,
    studyMinutes: 0,
    focusSessions: 0,
    focusMinutes: 0,
  });
  const [displayCount, setDisplayCount] = useState(0);
  const [burstTick, setBurstTick] = useState(0);
  const [tasksFlashTick, setTasksFlashTick] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const hasLoadedRef = useRef(false);
  const prevStreakRef = useRef<number>(0);
  const prevCompletedTasksRef = useRef<number>(-1);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const loadStreakData = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;

    const job = (async () => {
      try {
        const now = new Date();
        const currentToday = localIsoDate(now);
        setTodayIso(currentToday);

        const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const prevDt = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const prevMonth = `${prevDt.getFullYear()}-${String(prevDt.getMonth() + 1).padStart(2, '0')}`;

        const [trCur, trPrev, tasksList, summaryResp, focusStats, studySessions] = await Promise.all([
          api.get<TrackerMonthResponse>('/api/tracker', { month: thisMonth }).catch(() => null),
          api.get<TrackerMonthResponse>('/api/tracker', { month: prevMonth }).catch(() => null),
          api.get<Task[]>('/api/tasks', { page_size: 200, sort: 'updated_at', dir: 'desc' }).catch(() => []),
          api.get<AnalyticsSummaryResponse>('/api/analytics/summary').catch(() => null),
          api.get<FocusStatsResponse>('/api/focus/stats').catch(() => null),
          api.get<LearningSession[]>('/api/learning/sessions', { page_size: 200, sort: 'session_date', dir: 'desc' }).catch(() => []),
        ]);

        const map = new Map<string, DaySummary>();
        const hSet = new Set<string>();
        const tSet = new Set<string>();
        const fSet = new Set<string>();
        const sSet = new Set<string>();

        const touch = (iso: string): DaySummary => {
          let cur = map.get(iso);
          if (!cur) {
            cur = { habits: 0, tasks: 0, focusMins: 0, studyMins: 0 };
            map.set(iso, cur);
          }
          return cur;
        };

        for (const resp of [trPrev, trCur]) {
          for (const log of resp?.logs ?? []) {
            if (!log.completed || !log.log_date) continue;
            const iso = log.log_date.slice(0, 10);
            touch(iso).habits += 1;
            hSet.add(iso);
          }
        }

        let completedInList = 0;
        let completedToday = 0;
        for (const t of tasksList ?? []) {
          if (t.status !== 'Completed') continue;
          completedInList += 1;
          const iso = toLocalIso(t.completed_at || t.updated_at);
          if (!iso || iso.length !== 10) continue;
          touch(iso).tasks += 1;
          tSet.add(iso);
          if (iso === currentToday) completedToday += 1;
        }

        const byDay = focusStats?.by_day ?? {};
        for (const [iso, mins] of Object.entries(byDay)) {
          if (Number(mins) > 0 && iso.length === 10) {
            touch(iso).focusMins += Math.round(Number(mins));
            fSet.add(iso);
          }
        }

        let studyMinutes = 0;
        for (const sess of studySessions ?? []) {
          const iso = toLocalIso(sess.session_date);
          const mins = Math.round(Number(sess.duration_minutes) || 0);
          studyMinutes += mins;
          if (!iso || iso.length !== 10) continue;
          touch(iso).studyMins += mins;
          sSet.add(iso);
        }

        const summaryStats = summaryResp?.stats;
        const completedTasksTotal = Math.max(completedInList, Number(summaryStats?.completed_tasks ?? 0));
        const allTasksTotal = Math.max((tasksList ?? []).length, Number(summaryStats?.total_tasks ?? 0));
        const studySessionsTotal = Math.max((studySessions ?? []).length, Number(summaryStats?.study_sessions ?? 0));
        const studyMinutesTotal = Math.max(studyMinutes, Number(summaryStats?.study_minutes_total ?? 0));

        // Trigger live celebration pulse whenever completed task count changes after initial load
        if (prevCompletedTasksRef.current >= 0 && completedTasksTotal !== prevCompletedTasksRef.current) {
          setTasksFlashTick((n) => n + 1);
          if (completedTasksTotal > prevCompletedTasksRef.current) {
            setBurstTick((n) => n + 1);
          }
        }
        prevCompletedTasksRef.current = completedTasksTotal;

        setDayMap(map);
        setHabitDays(hSet);
        setTaskDays(tSet);
        setFocusDays(fSet);
        setStudyDays(sSet);
        setTotals({
          completedTasks: completedTasksTotal,
          totalTasks: allTasksTotal,
          completedTasksToday: completedToday,
          studySessions: studySessionsTotal,
          studyMinutes: studyMinutesTotal,
          focusSessions: Number(focusStats?.session_count ?? 0),
          focusMinutes: Number(focusStats?.total_minutes ?? 0),
        });
        setLastSyncedAt(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        hasLoadedRef.current = true;
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = job;
    return job;
  }, []);

  useEffect(() => {
    void loadStreakData();
    const unsubscribe = subscribeRealtimeSync({
      userId,
      topics: ['tasks', 'study', 'habits', 'focus', 'all'],
      tables: ['tasks', 'learning_sessions', 'habit_tracker_logs', 'focus_sessions'],
      onEvent: () => {
        void loadStreakData();
      },
      debounceMs: 180,
      pollIntervalMs: 20_000,
    });
    return unsubscribe;
  }, [loadStreakData, userId]);

  const metrics = useMemo(() => {
    const allActiveDates = new Set<string>(dayMap.keys());
    const taskStudyDays = new Set<string>([...taskDays, ...studyDays]);

    const totalStreak = computeProtectedStreak(allActiveDates, todayIso, restConfig);
    const bestStreak = Math.max(totalStreak, computeBestStreakInWindow(allActiveDates, todayIso, 62, restConfig));
    const habitStreak = computeProtectedStreak(habitDays, todayIso, restConfig);
    const focusStreak = computeProtectedStreak(focusDays, todayIso, restConfig);
    const taskStudyStreak = computeProtectedStreak(taskStudyDays, todayIso, restConfig);
    const bestTaskStudyStreak = Math.max(
      taskStudyStreak,
      computeBestStreakInWindow(taskStudyDays, todayIso, 62, restConfig),
    );

    const todaySummary = dayMap.get(todayIso);
    const todayWins = todaySummary
      ? todaySummary.habits + todaySummary.tasks + (todaySummary.focusMins > 0 ? 1 : 0) + (todaySummary.studyMins > 0 ? 1 : 0)
      : 0;
    const lockedToday = todayWins > 0;

    // Last 7 days ending today
    const last7 = Array.from({ length: 7 }, (_, idx) => {
      const iso = addDaysIso(todayIso, -(6 - idx));
      const dt = new Date(`${iso}T12:00:00`);
      const sum = dayMap.get(iso);
      const active = Boolean(sum);
      const rest = isRestDay(iso, restConfig);
      const parts: string[] = [];
      if (sum?.habits) parts.push(`${sum.habits} habit${sum.habits === 1 ? '' : 's'}`);
      if (sum?.tasks) parts.push(`${sum.tasks} task${sum.tasks === 1 ? '' : 's'}`);
      if (sum?.focusMins) parts.push(`${sum.focusMins}m focus`);
      if (sum?.studyMins) parts.push(`${sum.studyMins}m study`);
      return {
        iso,
        dayNum: dt.getDate(),
        dowLabel: DOW_SHORT[dt.getDay()],
        isToday: idx === 6,
        active,
        rest,
        tooltip: active
          ? `${iso}: ${parts.join(' · ')}`
          : rest
            ? `${iso}: Rest Day (Streak Protected)`
            : `${iso}: No activity logged`,
      };
    });

    const nextMilestone = MILESTONES.find((m) => m > totalStreak) ?? totalStreak + 30;
    const prevMilestone = [...MILESTONES].reverse().find((m) => m <= totalStreak) ?? 0;
    const milestoneSpan = Math.max(1, nextMilestone - prevMilestone);
    const milestonePct = Math.min(100, Math.round(((totalStreak - prevMilestone) / milestoneSpan) * 100));

    let activeLast30 = 0;
    let habitDaysLast30 = 0;
    for (let i = 0; i < 30; i += 1) {
      const iso = addDaysIso(todayIso, -i);
      if (allActiveDates.has(iso)) activeLast30 += 1;
      if (habitDays.has(iso)) habitDaysLast30 += 1;
    }

    const taskCompletionPct = totals.totalTasks > 0
      ? Math.round((totals.completedTasks / totals.totalTasks) * 100)
      : 0;
    const studyHoursTotal = Math.round((totals.studyMinutes / 60) * 10) / 10;
    const focusHoursTotal = Math.round((totals.focusMinutes / 60) * 10) / 10;

    return {
      totalStreak,
      bestStreak,
      habitStreak,
      habitDaysLast30,
      habitsToday: todaySummary?.habits ?? 0,
      focusStreak,
      focusHoursTotal,
      taskStudyStreak,
      bestTaskStudyStreak,
      taskCompletionPct,
      studyHoursTotal,
      todayWins,
      lockedToday,
      last7,
      nextMilestone,
      milestonePct,
      activeLast30,
      rank: streakRank(totalStreak),
    };
  }, [dayMap, habitDays, taskDays, focusDays, studyDays, totals, todayIso, restConfig]);

  // Smooth cubic count-up animation when totalStreak loads or increases
  useEffect(() => {
    if (loading) return;
    const target = metrics.totalStreak;
    const startVal = prevStreakRef.current;
    if (target > startVal && startVal > 0) {
      setBurstTick((t) => t + 1);
    }
    prevStreakRef.current = target;

    if (target === 0) {
      setDisplayCount(0);
      return;
    }

    let raf = 0;
    const startTime = performance.now();
    const duration = Math.min(1100, Math.max(450, target * 45));

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayCount(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [loading, metrics.totalStreak]);

  const isIgnited = metrics.totalStreak > 0;

  const tasksStudyTooltip = [
    `${totals.completedTasks} of ${totals.totalTasks} tasks completed (${metrics.taskCompletionPct}%)`,
    totals.completedTasksToday > 0 ? `${totals.completedTasksToday} completed today` : null,
    totals.studySessions > 0 ? `${totals.studySessions} study session${totals.studySessions === 1 ? '' : 's'} (${metrics.studyHoursTotal}h)` : null,
    metrics.taskStudyStreak > 0
      ? `Active Tasks/Study streak: ${metrics.taskStudyStreak}d (best ${metrics.bestTaskStudyStreak}d)`
      : metrics.bestTaskStudyStreak > 0
        ? `Best Tasks/Study streak: ${metrics.bestTaskStudyStreak}d — complete a task or study today to ignite!`
        : null,
    lastSyncedAt ? `Live synced at ${lastSyncedAt}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <section
      className={`streak-hero-card mb-3 ${isIgnited ? 'is-ignited' : 'is-idle'} ${todayIsRest ? 'is-rest-shield' : ''}`}
      aria-label="Total Activity Streak"
    >
      {/* Animated Ambient Aurora Orbs */}
      <div className="streak-aurora streak-aurora-a" aria-hidden="true" />
      <div className="streak-aurora streak-aurora-b" aria-hidden="true" />
      <div className="streak-shimmer-sweep" aria-hidden="true" />

      <div className="row g-3 align-items-center position-relative" style={{ zIndex: 2 }}>
        {/* Left: Living Animated Flame + Big Total Streak Counter */}
        <div className="col-12 col-lg-4">
          <div className="d-flex align-items-center gap-3">
            <button
              type="button"
              className="streak-flame-stage"
              onClick={() => setBurstTick((t) => t + 1)}
              title="Tap to celebrate your streak!"
              aria-label={`Total streak ${metrics.totalStreak} days`}
            >
              <span className="streak-orbit-ring" aria-hidden="true" />

              <span className="streak-ember e1" aria-hidden="true" />
              <span className="streak-ember e2" aria-hidden="true" />
              <span className="streak-ember e3" aria-hidden="true" />
              <span className="streak-ember e4" aria-hidden="true" />

              {burstTick > 0 && (
                <span key={burstTick} className="streak-burst-ring" aria-hidden="true">
                  <i className="s-spark sp1" />
                  <i className="s-spark sp2" />
                  <i className="s-spark sp3" />
                  <i className="s-spark sp4" />
                  <i className="s-spark sp5" />
                  <i className="s-spark sp6" />
                </span>
              )}

              <svg className="streak-flame-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="flame-outer-g" x1="32" y1="6" x2="32" y2="60" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fde047" />
                    <stop offset="48%" stopColor="#fb923c" />
                    <stop offset="100%" stopColor="#ea580c" />
                  </linearGradient>
                  <linearGradient id="flame-mid-g" x1="32" y1="18" x2="32" y2="58" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="55%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#f97316" />
                  </linearGradient>
                  <linearGradient id="flame-core-g" x1="32" y1="30" x2="32" y2="56" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#97f827" />
                  </linearGradient>
                </defs>
                <path
                  className="flame-layer-outer"
                  d="M33.2 6C35.8 15.8 25.5 21.6 25.5 31.2C25.5 35.1 27.6 38.2 30.2 39.6C29.4 35.6 31.7 31.5 35.2 28.8C36.9 33.4 42.5 36.6 42.5 43.2C42.5 52.5 35.2 58 26.8 58C17.8 58 11.5 51.3 11.5 42.1C11.5 30.8 21.8 21.4 25.8 14.2C27.5 11.1 30.1 8.1 33.2 6Z"
                  fill="url(#flame-outer-g)"
                  transform="translate(5 0)"
                />
                <path
                  className="flame-layer-mid"
                  d="M32 22C34 28 28 32 28.5 38.5C28.8 41.2 30.6 43 32.8 43.8C33.1 40.8 35.4 38.4 37.8 36.8C39.2 40.3 41.6 42.6 41.6 46.8C41.6 52.8 37.1 56.5 31.6 56.5C25.8 56.5 21.6 52.2 21.6 46.1C21.6 38.4 28.6 31.4 32 22Z"
                  fill="url(#flame-mid-g)"
                />
                <path
                  className="flame-layer-core"
                  d="M32 36C33.6 40.4 36.8 42.8 36.8 47.2C36.8 50.8 34.4 53.5 31.5 53.5C28.4 53.5 26.2 50.8 26.2 47.2C26.2 43.4 29.8 40.2 32 36Z"
                  fill="url(#flame-core-g)"
                />
              </svg>

              {todayIsRest && (
                <span className="streak-shield-chip" title="Rest Day — Streak Shielded">
                  <i className="bi bi-shield-fill-check" />
                </span>
              )}
            </button>

            <div className="min-w-0">
              <div className="d-flex flex-wrap align-items-center gap-1 mb-1">
                <span className="streak-rank-badge" style={{ color: metrics.rank.color }}>
                  <i className={`bi ${metrics.rank.icon} me-1`} />
                  {metrics.rank.label}
                </span>
                {metrics.lockedToday ? (
                  <span className="streak-status-pill is-locked">
                    <i className="bi bi-check-circle-fill" /> Locked Today
                  </span>
                ) : todayIsRest ? (
                  <span className="streak-status-pill is-rest">
                    <i className="bi bi-moon-stars-fill" /> Rest Protected
                  </span>
                ) : (
                  <span className="streak-status-pill is-pending">
                    <i className="bi bi-lightning-fill" /> Keep Alive Today
                  </span>
                )}
                <span
                  className="streak-live-pill"
                  title={lastSyncedAt ? `Real-time synced at ${lastSyncedAt}` : 'Live sync active'}
                >
                  <span className="streak-live-dot" aria-hidden="true" />
                  LIVE
                </span>
              </div>

              <div className="d-flex align-items-baseline gap-2">
                <span className="streak-hero-number">
                  {loading ? '…' : displayCount}
                </span>
                <span className="streak-hero-unit">
                  {metrics.totalStreak === 1 ? 'DAY' : 'DAYS'}
                </span>
              </div>

              <div className="streak-hero-sub">
                Total Streak · {metrics.activeLast30}/30 active days this month
              </div>
            </div>
          </div>
        </div>

        {/* Center: Animated 7-Day Flame Strip + Next Milestone Progress */}
        <div className="col-12 col-lg-4 col-xl-4">
          <div className="streak-7day-strip mb-2">
            {metrics.last7.map((d, idx) => (
              <div
                key={d.iso}
                className={`streak-day-node ${d.active ? 'is-active' : d.rest ? 'is-rest' : 'is-missed'} ${d.isToday ? 'is-today' : ''}`}
                style={{ '--stagger': `${idx * 60}ms` } as React.CSSProperties}
                title={d.tooltip}
              >
                <span className="streak-day-dow">{d.isToday ? 'NOW' : d.dowLabel.slice(0, 2)}</span>
                <span className="streak-day-orb">
                  {d.active ? (
                    <i className="bi bi-fire" />
                  ) : d.rest ? (
                    <i className="bi bi-moon-stars-fill" />
                  ) : d.isToday ? (
                    <i className="bi bi-plus-lg" />
                  ) : (
                    <span className="streak-day-dot" />
                  )}
                </span>
                <span className="streak-day-num">{d.dayNum}</span>
              </div>
            ))}
          </div>

          <div className="streak-milestone-box">
            <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '0.7rem' }}>
              <span style={{ color: 'rgba(226, 232, 240, 0.85)', fontWeight: 600 }}>
                <i className="bi bi-flag-fill text-warning me-1" />
                Next Milestone: <strong>{metrics.nextMilestone} Days</strong>
              </span>
              <span style={{ color: '#97f827', fontWeight: 800 }}>
                {Math.max(0, metrics.nextMilestone - metrics.totalStreak)}d to go
              </span>
            </div>
            <div className="streak-milestone-track">
              <div
                className="streak-milestone-fill"
                style={{ width: `${Math.max(metrics.totalStreak > 0 ? 8 : 0, metrics.milestonePct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: 4 Real-Time Mini Streak & Progress Breakdown Pills */}
        <div className="col-12 col-lg-4 col-xl-4">
          <div className="streak-breakdown-grid">
            <div className="streak-mini-stat">
              <i className="bi bi-trophy-fill" style={{ color: '#fbbf24' }} />
              <div className="min-w-0">
                <div className="streak-mini-val">{loading ? '…' : `${metrics.bestStreak}d`}</div>
                <div className="streak-mini-lbl">Best Streak</div>
                <div className="streak-mini-meta">{metrics.activeLast30}/30d active</div>
              </div>
            </div>

            <a href="/tracker" className="streak-mini-stat text-decoration-none">
              <i className="bi bi-calendar2-check-fill" style={{ color: '#97f827' }} />
              <div className="min-w-0">
                <div className="streak-mini-val">
                  {loading ? '…' : `${metrics.habitStreak}d`}
                  {!loading && metrics.habitsToday > 0 && (
                    <span className="streak-mini-delta">+{metrics.habitsToday}</span>
                  )}
                </div>
                <div className="streak-mini-lbl">Habits</div>
                <div className="streak-mini-meta">{metrics.habitDaysLast30}d this month</div>
              </div>
            </a>

            <a href="/focus" className="streak-mini-stat text-decoration-none">
              <i className="bi bi-stopwatch-fill" style={{ color: '#38bdf8' }} />
              <div className="min-w-0">
                <div className="streak-mini-val">
                  {loading
                    ? '…'
                    : metrics.focusStreak > 0
                      ? `${metrics.focusStreak}d`
                      : `${totals.focusSessions}x`}
                </div>
                <div className="streak-mini-lbl">Focus</div>
                <div className="streak-mini-meta">
                  {metrics.focusHoursTotal > 0 ? `${metrics.focusHoursTotal}h logged` : 'Start session'}
                </div>
              </div>
            </a>

            <a
              key={`tasks-tile-${tasksFlashTick}`}
              href="/tasks"
              className={`streak-mini-stat streak-mini-stat-live text-decoration-none ${tasksFlashTick > 0 ? 'is-live-flash' : ''}`}
              title={tasksStudyTooltip}
            >
              <i className="bi bi-check-circle-fill" style={{ color: '#c084fc' }} />
              <div className="min-w-0">
                <div className="streak-mini-val d-flex align-items-center gap-1 flex-wrap">
                  <span>
                    {loading
                      ? '…'
                      : totals.totalTasks > 0
                        ? `${totals.completedTasks}/${totals.totalTasks}`
                        : `${metrics.taskStudyStreak}d`}
                  </span>
                  {!loading && totals.completedTasksToday > 0 && (
                    <span className="streak-mini-delta">+{totals.completedTasksToday}</span>
                  )}
                </div>
                <div className="streak-mini-lbl">Tasks / Study</div>
                <div className="streak-mini-meta text-truncate">
                  {loading
                    ? 'Syncing…'
                    : metrics.taskStudyStreak > 0
                      ? `${metrics.taskStudyStreak}d streak · ${totals.studySessions} study`
                      : totals.studySessions > 0
                        ? `${metrics.taskCompletionPct}% · ${totals.studySessions} study`
                        : `${metrics.taskCompletionPct}% done`}
                </div>
              </div>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
