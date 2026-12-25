import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import { useToast } from '../../components/ui/Toast';
import DashboardDailyTracker from '../../components/tracker/DashboardDailyTracker';
import DashboardStreakShowcase from '../../components/dashboard/DashboardStreakShowcase';
import { Productivity3DChart } from '../../components/charts';
import QuickCycleTaskModal from '../../components/tracker/QuickCycleTaskModal';
import ImportButton from '../../components/import/ImportButton';
import { downloadExcelTemplate } from '../import/excelUtils';
import type {
  Achievement,
  CalendarEvent,
  Course,
  Goal,
  LearningPath,
  LearningSession,
  LearningTrack,
  ResearchProject,
  Skill,
  Task,
} from '../../types';

interface FocusStats {
  by_day: Record<string, number>;
  total_minutes: number;
  session_count: number;
  break_minutes: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatTimeRange(ev: CalendarEvent): string {
  if (ev.all_day) return 'All day';
  const start = new Date(ev.start_at);
  const s = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (!ev.end_at) return s;
  const end = new Date(ev.end_at);
  return `${s} – ${end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

function computeStreak(sessions: LearningSession[]): number {
  if (!sessions.length) return 0;
  const days = new Set(sessions.map((s) => s.session_date.slice(0, 10)));
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = dateKey(d);
    if (days.has(key)) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export default function StudentDashboard({ track }: { track: Extract<LearningTrack, 'health_science' | 'agricultural_science'> }) {
  const { session, profile } = useAuth();
  const userId = session?.user?.id ?? null;
  const toast = useToast();
  const isHealth = track === 'health_science';

  const [range, setRange] = useState<'week' | 'month' | 'all'>('week');
  const [taskTab, setTaskTab] = useState<'today' | 'week' | 'overdue'>('today');
  const [cycleModalOpen, setCycleModalOpen] = useState(false);
  const [cycleTrackers, setCycleTrackers] = useState<Array<{ id: string; title: string; item_type: 'project' | 'lesson' | 'habit'; color: string; assigned_days: number[] }>>([]);
  const [cycleChecked, setCycleChecked] = useState<Set<string>>(() => new Set());
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayKey, setSelectedDayKey] = useState(() => dateKey(new Date()));

  const todayKey = useMemo(() => dateKey(new Date()), []);
  const todayDow = useMemo(() => new Date().getDay(), []);
  const currentMonthKey = todayKey.slice(0, 7);

  const loadCycles = useCallback(async () => {
    try {
      const resp = await api.get<{
        trackers: Array<{ id: string; title: string; item_type: 'project' | 'lesson' | 'habit'; color: string; assigned_days: number[] }>;
        logs: Array<{ tracker_id: string; log_date: string; completed: boolean }>;
      }>('/api/tracker', { month: currentMonthKey });
      setCycleTrackers(resp?.trackers ?? []);
      const s = new Set<string>();
      for (const l of resp?.logs ?? []) {
        if (l.completed) s.add(`${l.tracker_id}:${l.log_date}`);
      }
      setCycleChecked(s);
    } catch {
      /* non-fatal */
    }
  }, [currentMonthKey]);

  const courses = useApiList<Course>('/api/learning/courses', { page_size: 100 });
  const paths = useApiList<LearningPath>('/api/learning/paths', { page_size: 50 });
  const sessions = useApiList<LearningSession>('/api/learning/sessions', { page_size: 200, sort: 'session_date', dir: 'desc' });
  const skills = useApiList<Skill>('/api/learning/skills', { page_size: 50 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200, sort: 'due_date', dir: 'asc' });
  const goals = useApiList<Goal>('/api/goals', { page_size: 50 });
  const research = useApiList<ResearchProject>('/api/research/projects', { page_size: 50 });
  const achievements = useApiList<Achievement>('/api/achievements', { page_size: 20, sort: 'earned_at', dir: 'desc' });
  const focus = useApiData<FocusStats>('/api/focus/stats');

  useEffect(() => {
    void loadCycles();
    const unsubscribe = subscribeRealtimeSync({
      userId,
      topics: ['tasks', 'study', 'habits', 'focus', 'goals', 'calendar', 'all'],
      tables: ['tasks', 'learning_sessions', 'courses', 'habit_tracker_logs', 'focus_sessions', 'goals', 'calendar_events'],
      onEvent: (_src, topic) => {
        if (topic === 'habits' || topic === 'all') void loadCycles();
        if (topic === 'tasks' || topic === 'all') void tasks.silentReload();
        if (topic === 'study' || topic === 'all') {
          void sessions.silentReload();
          void courses.silentReload();
          void paths.silentReload();
        }
        if (topic === 'focus' || topic === 'all') void focus.silentReload();
        if (topic === 'goals' || topic === 'all') void goals.silentReload();
      },
      debounceMs: 220,
      pollIntervalMs: 25_000,
    });
    return unsubscribe;
  }, [loadCycles, userId, tasks.silentReload, sessions.silentReload, courses.silentReload, paths.silentReload, focus.silentReload, goals.silentReload]);

  const monthQuery = useMemo(() => {
    const from = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
    const to = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0, 23, 59, 59);
    return { page_size: 200, sort: 'start_at', dir: 'asc', from: from.toISOString(), to: to.toISOString() };
  }, [calMonth]);
  const events = useApiList<CalendarEvent>('/api/calendar', monthQuery, [monthQuery.from]);

  const firstName = (profile?.full_name || 'Student').split(/\s+/)[0];

  // KPI metrics
  const activeCoursesCount = courses.items.filter((c) => c.status !== 'Completed').length || courses.items.length;
  const pendingTasks = useMemo(() => tasks.items.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled'), [tasks.items]);
  const activeGoals = useMemo(() => goals.items.filter((g) => g.status !== 'Completed' && g.status !== 'Cancelled'), [goals.items]);
  const ongoingResearch = useMemo(() => research.items.filter((r) => r.status !== 'Completed' && r.status !== 'Published'), [research.items]);

  // Task tab buckets
  const taskBuckets = useMemo(() => {
    const endOfWeek = new Date();
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    const weekEndKey = dateKey(endOfWeek);

    const today: Task[] = [];
    const week: Task[] = [];
    const overdue: Task[] = [];

    for (const t of pendingTasks) {
      const due = t.due_date ? t.due_date.slice(0, 10) : '';
      const start = t.start_date ? t.start_date.slice(0, 10) : '';
      if (due && due < todayKey) overdue.push(t);
      if (!due || due <= todayKey || start === todayKey || t.status === 'In Progress' || t.status === 'Review') today.push(t);
      if (!due || due <= weekEndKey) week.push(t);
    }
    const localCompletedKey = (v?: string | null) => {
      if (!v) return '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      const d = new Date(v);
      return Number.isNaN(d.getTime()) ? v.slice(0, 10) : dateKey(d);
    };
    const completedToday = tasks.items
      .filter((t) => t.status === 'Completed' && localCompletedKey(t.completed_at || t.updated_at) === todayKey)
      .sort((a, b) => String(b.completed_at ?? b.updated_at ?? '').localeCompare(String(a.completed_at ?? a.updated_at ?? '')));
    return {
      today: today.length > 0 ? today : pendingTasks,
      week: week.length > 0 ? week : pendingTasks,
      overdue,
      completedToday,
    };
  }, [pendingTasks, tasks.items, todayKey]);

  const displayedTasks = taskTab === 'today' ? taskBuckets.today : taskTab === 'week' ? taskBuckets.week : taskBuckets.overdue;

  // Mini Calendar grid
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < firstDow; i += 1) cells.push({ day: null, key: `blank-${i}` });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key: k });
    }
    return cells;
  }, [calMonth]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events.items) {
      const k = dateKey(new Date(ev.start_at));
      const arr = map.get(k) ?? [];
      arr.push(ev);
      map.set(k, arr);
    }
    return map;
  }, [events.items]);

  const selectedDayEvents = useMemo(() => {
    const direct = eventsByDay.get(selectedDayKey) ?? [];
    if (direct.length > 0) return { label: selectedDayKey === todayKey ? "Today's Events" : `Events on ${selectedDayKey}`, list: direct };
    // Fallback to upcoming events in the month so the panel stays informative
    const upcoming = events.items.filter((ev) => dateKey(new Date(ev.start_at)) >= todayKey).slice(0, 4);
    return { label: selectedDayKey === todayKey ? "Today's & Upcoming Events" : `No events on ${selectedDayKey}`, list: selectedDayKey === todayKey ? upcoming : [] };
  }, [eventsByDay, selectedDayKey, todayKey, events.items]);

  // Overall learning progress gauge
  const overallProgress = useMemo(() => {
    const allPcts: number[] = [
      ...courses.items.map((c) => Number(c.progress) || 0),
      ...paths.items.map((p) => Number(p.progress) || 0),
    ];
    if (!allPcts.length) return 0;
    return Math.round(allPcts.reduce((a, b) => a + b, 0) / allPcts.length);
  }, [courses.items, paths.items]);

  const progressBars = useMemo(() => {
    const palette = ['#2563eb', '#0d9488', '#16a34a'];
    const icons = isHealth
      ? ['bi-heart-pulse-fill', 'bi-eyedropper', 'bi-capsule-pill']
      : ['bi-tree-fill', 'bi-droplet-fill', 'bi-sun-fill'];

    if (courses.items.length > 0) {
      return courses.items.slice(0, 3).map((c, i) => ({
        id: c.id,
        label: c.title,
        pct: Math.min(100, Math.max(0, Math.round(Number(c.progress) || 0))),
        color: palette[i % palette.length],
        icon: icons[i % icons.length],
      }));
    }
    if (skills.items.length > 0) {
      return skills.items.slice(0, 3).map((s, i) => ({
        id: s.id,
        label: s.name,
        pct: Math.min(100, Math.max(0, Math.round(Number(s.level) || 0))),
        color: palette[i % palette.length],
        icon: icons[i % icons.length],
      }));
    }
    return [];
  }, [courses.items, skills.items, isHealth]);

  // 3D Study & Productivity Velocity Series (7D / 30D based on timeframe selector)
  const velocityChart = useMemo(() => {
    const count = range === 'week' ? 7 : range === 'month' ? 14 : 30;
    const keys = Array.from({ length: count }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (count - 1 - i));
      return dateKey(d);
    });
    const labels = keys.map((k) =>
      new Date(`${k}T12:00:00`).toLocaleDateString(undefined, {
        weekday: count <= 7 ? 'short' : undefined,
        month: count > 7 ? 'short' : undefined,
        day: count > 7 ? 'numeric' : undefined,
      }),
    );

    const studyByDay: Record<string, number> = {};
    for (const s of sessions.items) {
      const k = (s.session_date || '').slice(0, 10);
      if (k) studyByDay[k] = (studyByDay[k] ?? 0) + (Number(s.duration_minutes) || 0) / 60;
    }

    const tasksByDay: Record<string, number> = {};
    for (const t of tasks.items) {
      if (t.status !== 'Completed') continue;
      const raw = t.completed_at || t.updated_at;
      if (!raw) continue;
      const dt = new Date(raw);
      const k = Number.isNaN(dt.getTime()) ? raw.slice(0, 10) : dateKey(dt);
      tasksByDay[k] = (tasksByDay[k] ?? 0) + 1;
    }

    const habitsByDay: Record<string, number> = {};
    cycleChecked.forEach((entry) => {
      const idx = entry.lastIndexOf(':');
      if (idx > 0) {
        const k = entry.slice(idx + 1);
        habitsByDay[k] = (habitsByDay[k] ?? 0) + 1;
      }
    });

    return {
      labels,
      studyVals: keys.map((k) => Math.round((studyByDay[k] ?? 0) * 10) / 10),
      taskVals: keys.map((k) => tasksByDay[k] ?? 0),
      habitVals: keys.map((k) => habitsByDay[k] ?? 0),
    };
  }, [range, sessions.items, tasks.items, cycleChecked]);

  // Study & Focus Balance (real DB values)
  const studyMetrics = useMemo(() => {
    const focusToday = focus.data?.by_day?.[todayKey] ?? 0;
    const totalStudyHours = Math.round((sessions.items.reduce((sum, s) => sum + (Number(s.duration_minutes) || 0), 0) / 60) * 10) / 10;
    const totalSessions = sessions.items.length + (focus.data?.session_count ?? 0);
    const streak = computeStreak(sessions.items);
    return { focusToday, totalStudyHours, totalSessions, streak };
  }, [focus.data, sessions.items, todayKey]);

  const featuredPath = paths.items[0] ?? null;
  const featuredResearch = research.items[0] ?? null;
  const featuredGoal = activeGoals[0] ?? goals.items[0] ?? null;
  const latestAchievement = achievements.items[0] ?? null;

  const dailyCycles = useMemo(() => {
    const list = cycleTrackers
      .filter((tr) => tr.assigned_days.includes(todayDow) || cycleChecked.has(`${tr.id}:${todayKey}`))
      .map((tr) => ({ ...tr, doneToday: cycleChecked.has(`${tr.id}:${todayKey}`) }));
    return {
      unchecked: list.filter((c) => !c.doneToday),
      completed: list.filter((c) => c.doneToday),
    };
  }, [cycleTrackers, cycleChecked, todayDow, todayKey]);

  async function toggleCycle(c: { id: string; title: string; doneToday: boolean }) {
    const key = `${c.id}:${todayKey}`;
    const nextDone = !c.doneToday;
    setCycleChecked((prev) => {
      const next = new Set(prev);
      if (nextDone) next.add(key);
      else next.delete(key);
      return next;
    });
    try {
      await api.post(`/api/tracker/${c.id}/toggle`, { log_date: todayKey, completed: nextDone });
      window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
      if (nextDone) toast.success('Daily cycle completed!', c.title);
    } catch (err) {
      setCycleChecked((prev) => {
        const next = new Set(prev);
        if (nextDone) next.delete(key);
        else next.add(key);
        return next;
      });
      toast.error('Could not update daily cycle', err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleTask(t: Task) {
    try {
      if (t.status === 'Completed') {
        await api.patch(`/api/tasks/${t.id}`, { status: 'To Do' });
      } else {
        await api.patch(`/api/tasks/${t.id}/complete`, {});
        toast.success('Task completed!');
      }
      await tasks.silentReload();
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    } catch (err) {
      toast.error('Could not update task', err instanceof Error ? err.message : undefined);
    }
  }

  const gaugeRadius = 38;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCirc * (1 - overallProgress / 100);

  return (
    <div className="student-dash">
      {/* Top Welcome Banner (Matching Mockup) */}
      <div className={`student-welcome-banner mb-3 ${isHealth ? 'banner-health' : 'banner-agri'}`}>
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 position-relative z-1">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <div className="student-welcome-emblem">
              <i className={`bi ${isHealth ? 'bi-mortarboard-fill' : 'bi-tree-fill'}`} />
            </div>
            <div className="min-w-0">
              <h2 className="fw-bold mb-1" style={{ fontSize: 'clamp(1.2rem, 2.2vw, 1.55rem)', color: 'var(--brand-navy)' }}>
                Welcome back, {firstName}!
              </h2>
              <p className="mb-0 small" style={{ color: 'var(--ayuob-muted)' }}>
                {isHealth
                  ? "Keep going with your Health Science journey. You're making great progress!"
                  : "Keep going with your Agricultural Science journey. You're cultivating great progress!"}
              </p>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <select
              className="form-select form-select-sm rounded-pill px-3 fw-semibold"
              style={{ minWidth: 128 }}
              aria-label="Dashboard timeframe"
              value={range}
              onChange={(e) => setRange(e.target.value as 'week' | 'month' | 'all')}
            >
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
            </select>
            <span
              className="student-banner-badge d-none d-md-inline-flex align-items-center gap-2 px-3 py-2 rounded-pill fw-bold small"
              style={isHealth
                ? { background: 'rgba(13, 148, 136, 0.14)', color: '#0f766e' }
                : { background: 'rgba(22, 163, 74, 0.14)', color: '#15803d' }}
            >
              <i className={`bi ${isHealth ? 'bi-heart-pulse-fill text-danger' : 'bi-flower1 text-success'}`} />
              <span>{isHealth ? 'Health Science' : 'Agricultural Science'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Animated Total Streak Hero Showcase */}
      <DashboardStreakShowcase />

      {/* Row 1: 4 Clickable Crisp White KPI Cards */}
      <div className="row g-3 mb-3">
        {[
          {
            href: '/learning',
            icon: 'bi-book-half',
            iconBg: '#e0edff',
            iconColor: '#2563eb',
            value: courses.loading ? '…' : activeCoursesCount,
            label: isHealth ? 'Active Courses' : 'Agri Courses',
            sub: `${courses.items.length} enrolled`,
          },
          {
            href: '/tasks',
            icon: 'bi-check-circle-fill',
            iconBg: '#dcfce7',
            iconColor: '#16a34a',
            value: tasks.loading ? '…' : pendingTasks.length,
            label: 'Tasks Pending',
            sub: `${taskBuckets.week.length} this week`,
          },
          {
            href: '/goals',
            icon: 'bi-bullseye',
            iconBg: '#f3e8ff',
            iconColor: '#7c3aed',
            value: goals.loading ? '…' : activeGoals.length,
            label: 'Active Goals',
            sub: `${goals.items.filter((g) => g.status === 'Completed').length} achieved`,
          },
          {
            href: '/research',
            icon: 'bi-eyedropper',
            iconBg: '#e7f8cf',
            iconColor: '#15803d',
            value: research.loading ? '…' : research.items.length,
            label: 'Research Projects',
            sub: `${ongoingResearch.length} ongoing`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="col-6 col-xl-3">
            <a href={kpi.href} className="student-kpi-card text-decoration-none text-reset">
              <span className="student-kpi-ico" style={{ background: kpi.iconBg, color: kpi.iconColor }}>
                <i className={`bi ${kpi.icon}`} />
              </span>
              <div className="min-w-0 flex-grow-1">
                <div className="fw-bold lh-1 mb-1" style={{ fontSize: '1.45rem' }}>{kpi.value}</div>
                <div className="small fw-semibold text-truncate">{kpi.label}</div>
                <div className="text-success fw-semibold" style={{ fontSize: '0.7rem' }}>↑ {kpi.sub}</div>
              </div>
              <i className="bi bi-chevron-right text-muted-ayuob" />
            </a>
          </div>
        ))}
      </div>

      {/* Daily Momentum & Study/Project Tracker */}
      <DashboardDailyTracker />

      {/* Real 3D Animated Study & Productivity Velocity */}
      <div className="dash-card mb-3">
        <div className="dash-card-head mb-2">
          <div className="d-flex align-items-center gap-2">
            <h3 className="dash-card-title mb-0">
              <i className="bi bi-box-fill text-primary" />
              {isHealth ? 'Clinical & Study Productivity' : 'Field & Study Productivity'}
            </h3>
            <span className="p3d-badge-3d">3D LIVE</span>
          </div>
          <div className="p3d-range-pills" role="group" aria-label="Productivity chart range">
            {([
              ['week', '7D'],
              ['month', '14D'],
              ['all', '30D'],
            ] as const).map(([rKey, lbl]) => (
              <button
                key={rKey}
                type="button"
                className={`p3d-range-pill ${range === rKey ? 'active' : ''}`}
                onClick={() => setRange(rKey)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <Productivity3DChart
          labels={velocityChart.labels}
          series={[
            { label: 'Tasks Done', values: velocityChart.taskVals, color: isHealth ? '#2dd4bf' : '#4ade80', fill: true },
            { label: 'Habits Done', values: velocityChart.habitVals, color: '#97f827', fill: true },
            { label: 'Study Hours', values: velocityChart.studyVals, color: '#38bdf8', fill: true },
          ]}
          height={240}
        />
      </div>

      {/* Row 2: My Calendar | My Tasks | Learning Progress */}
      <div className="row g-3 mb-3 align-items-stretch">
        {/* My Calendar + Today's Events */}
        <div className="col-12 col-xl-5">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-calendar3 text-primary" />
                My Calendar
              </h3>
              <a href="/calendar" className="dash-link">View Calendar →</a>
            </div>

            <div className="row g-3">
              {/* Mini Month Grid */}
              <div className="col-12 col-sm-6">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-reset p-1"
                    aria-label="Previous month"
                    onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                  >
                    <i className="bi bi-chevron-left" />
                  </button>
                  <span className="fw-bold small">{MONTH_NAMES[calMonth.getMonth()]} {calMonth.getFullYear()}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-reset p-1"
                    aria-label="Next month"
                    onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                  >
                    <i className="bi bi-chevron-right" />
                  </button>
                </div>

                <div className="student-mini-cal">
                  {DAY_HEADERS.map((d) => (
                    <div key={d} className="student-mini-cal-head">{d}</div>
                  ))}
                  {calendarDays.map((cell) => {
                    if (!cell.day) return <div key={cell.key} />;
                    const isToday = cell.key === todayKey;
                    const isSel = cell.key === selectedDayKey;
                    const hasEv = eventsByDay.has(cell.key);
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        className={`student-mini-cal-day ${isToday ? 'is-today' : ''} ${isSel && !isToday ? 'is-selected' : ''}`}
                        onClick={() => setSelectedDayKey(cell.key)}
                      >
                        <span>{cell.day}</span>
                        {hasEv && <span className="student-mini-cal-dot" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Today's / Selected Day Events */}
              <div className="col-12 col-sm-6 border-start-sm">
                <div className="fw-bold small mb-2">{selectedDayEvents.label}</div>
                {selectedDayEvents.list.length === 0 ? (
                  <div className="text-muted-ayuob small py-2">
                    No classes, labs, or sessions scheduled.
                    <div className="mt-2">
                      <a href={`/calendar/new?date=${selectedDayKey}`} className="btn btn-outline-secondary btn-sm rounded-pill px-3 text-decoration-none">
                        <i className="bi bi-plus-lg me-1" />Add Event
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {selectedDayEvents.list.slice(0, 4).map((ev, idx) => {
                      const dotColors = ['#22c55e', '#2563eb', '#7c3aed', '#f59e0b'];
                      return (
                        <div key={ev.id} className="d-flex align-items-start gap-2">
                          <span className="rounded-circle mt-1 flex-shrink-0" style={{ width: 8, height: 8, background: dotColors[idx % dotColors.length] }} />
                          <div className="min-w-0">
                            <div className="fw-semibold" style={{ fontSize: '0.73rem' }}>{formatTimeRange(ev)}</div>
                            <div className="small text-truncate">{ev.title}</div>
                            {ev.location && <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.68rem' }}>({ev.location})</div>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* My Tasks */}
        <div className="col-12 col-md-6 col-xl-4">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-check-circle-fill text-success" />
                My Tasks
              </h3>
              <a href="/tasks" className="dash-link">View All →</a>
            </div>

            <div className="d-flex gap-2 border-bottom border-ayuob pb-2 mb-3">
              {([
                ['today', `Today (${taskBuckets.today.length})`],
                ['week', `This Week (${taskBuckets.week.length})`],
                ['overdue', `Overdue (${taskBuckets.overdue.length})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn btn-sm rounded-pill px-2 py-1 fw-semibold ${taskTab === key ? 'btn-primary-ayuob' : 'btn-link text-muted-ayuob text-decoration-none'}`}
                  style={{ fontSize: '0.72rem' }}
                  onClick={() => setTaskTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="d-flex flex-column gap-2 flex-grow-1 mb-3" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {displayedTasks.length === 0 && (taskTab !== 'today' || (dailyCycles.unchecked.length === 0 && dailyCycles.completed.length === 0 && taskBuckets.completedToday.length === 0)) ? (
                <div className="text-center text-muted-ayuob small py-4">
                  <i className="bi bi-check2-all fs-4 d-block mb-1 text-success" />
                  All caught up in this list!
                </div>
              ) : (
                <>
                  {taskTab === 'today' && dailyCycles.unchecked.map((c) => (
                    <div key={`cycle-${c.id}`} className="dash-task-row d-flex align-items-center gap-2">
                      <input
                        type="checkbox"
                        className="form-check-input m-0 flex-shrink-0"
                        checked={false}
                        aria-label={`Complete daily cycle ${c.title}`}
                        onChange={() => void toggleCycle(c)}
                      />
                      <a href="/tracker" className="task-title small fw-semibold text-reset text-decoration-none text-truncate flex-grow-1">
                        <span className="d-inline-block rounded-circle me-1" style={{ width: 7, height: 7, background: c.color }} />
                        {c.title}
                      </a>
                      <span className="badge rounded-pill flex-shrink-0" style={{ background: 'rgba(34, 197, 94, 0.14)', color: '#15803d', fontSize: '0.62rem' }}>
                        <i className="bi bi-arrow-repeat me-1" />Daily
                      </span>
                    </div>
                  ))}
                  {displayedTasks.slice(0, 12).map((t) => {
                    const prioCls = t.priority === 'Critical' || t.priority === 'High'
                      ? 'priority-high'
                      : t.priority === 'Low'
                        ? 'priority-low'
                        : 'priority-medium';
                    return (
                      <div key={t.id} className="dash-task-row d-flex align-items-center gap-2">
                        <input
                          type="checkbox"
                          className="form-check-input m-0 flex-shrink-0"
                          checked={false}
                          aria-label={`Complete ${t.title}`}
                          onChange={() => void toggleTask(t)}
                        />
                        <a href={`/tasks/${t.id}`} className="task-title small fw-medium text-reset text-decoration-none text-truncate flex-grow-1">
                          {t.title}
                        </a>
                        <span className={`priority-pill flex-shrink-0 ${prioCls}`}>{t.priority}</span>
                      </div>
                    );
                  })}
                  {taskTab === 'today' && (dailyCycles.completed.length > 0 || taskBuckets.completedToday.length > 0) && (
                    <>
                      <div className="d-flex align-items-center gap-2 px-1 pt-1 text-muted-ayuob" style={{ fontSize: '0.66rem', fontWeight: 700 }}>
                        <i className="bi bi-check-circle-fill text-success" />
                        <span>Completed today ({dailyCycles.completed.length + taskBuckets.completedToday.length})</span>
                        <span className="flex-grow-1 border-top border-ayuob" />
                      </div>
                      {dailyCycles.completed.map((c) => (
                        <div key={`cycle-done-${c.id}`} className="dash-task-row d-flex align-items-center gap-2 is-done">
                          <input
                            type="checkbox"
                            className="form-check-input m-0 flex-shrink-0"
                            checked
                            aria-label={`Uncheck daily cycle ${c.title}`}
                            onChange={() => void toggleCycle(c)}
                          />
                          <a href="/tracker" className="task-title small text-decoration-line-through text-muted-ayuob text-truncate flex-grow-1">
                            {c.title}
                          </a>
                          <span className="text-muted-ayuob" style={{ fontSize: '0.62rem' }}>Daily</span>
                        </div>
                      ))}
                      {taskBuckets.completedToday.slice(0, 8).map((t) => (
                        <div key={t.id} className="dash-task-row d-flex align-items-center gap-2 is-done">
                          <input
                            type="checkbox"
                            className="form-check-input m-0 flex-shrink-0"
                            checked
                            aria-label={`Reopen ${t.title}`}
                            onChange={() => void toggleTask(t)}
                          />
                          <a href={`/tasks/${t.id}`} className="task-title small text-decoration-line-through text-muted-ayuob text-truncate flex-grow-1">
                            {t.title}
                          </a>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
            </div>

            <div className="d-flex flex-wrap gap-2 mt-auto">
              <button
                type="button"
                className="btn btn-accent btn-sm rounded-pill px-3 py-2 fw-bold"
                onClick={() => setCycleModalOpen(true)}
              >
                <i className="bi bi-arrow-repeat me-1" />+ Cycle
              </button>
              <a href="/tasks/new" className="btn btn-outline-secondary btn-sm flex-grow-1 rounded-pill py-2 fw-semibold text-decoration-none">
                <i className="bi bi-plus-lg me-1" />Add Task
              </a>
              <ImportButton
                entity="tasks"
                size="sm"
                label="Import"
                className="rounded-pill px-3"
                onImported={() => void Promise.all([tasks.reload(), events.reload(), loadCycles()])}
              />
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm rounded-pill px-2 fw-semibold"
                title="Download Excel Tasks Template"
                onClick={() => {
                  void downloadExcelTemplate('tasks', track).then(
                    () => toast.success('Tasks Excel template downloaded'),
                    (err) => toast.error('Could not download template', err instanceof Error ? err.message : undefined),
                  );
                }}
              >
                <i className="bi bi-file-earmark-excel text-success" />
              </button>
            </div>
            <QuickCycleTaskModal
              open={cycleModalOpen}
              onClose={() => setCycleModalOpen(false)}
              onCreated={() => void loadCycles()}
            />
          </div>
        </div>

        {/* Learning Progress */}
        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-bar-chart-fill text-primary" />
                Learning Progress
              </h3>
            </div>

            <div className="d-flex align-items-center gap-3 mb-3">
              <svg width="92" height="92" viewBox="0 0 92 92" className="flex-shrink-0">
                <circle cx="46" cy="46" r={gaugeRadius} fill="none" stroke="var(--ayuob-border)" strokeWidth="9" />
                <circle
                  cx="46"
                  cy="46"
                  r={gaugeRadius}
                  fill="none"
                  stroke={isHealth ? '#14b8a6' : '#22c55e'}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCirc}
                  strokeDashoffset={gaugeOffset}
                  transform="rotate(-90 46 46)"
                />
                <text x="46" y="51" textAnchor="middle" fill="var(--ayuob-text)" fontSize="18" fontWeight="800">
                  {overallProgress}%
                </text>
              </svg>
              <div>
                <div className="fw-bold small">Overall Progress</div>
                <div className="text-success fw-semibold" style={{ fontSize: '0.72rem' }}>
                  ↑ {courses.items.length} active course{courses.items.length === 1 ? '' : 's'}
                </div>
                <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                  {paths.items.length} study track{paths.items.length === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            {progressBars.length === 0 ? (
              <div className="text-center text-muted-ayuob small my-auto py-2">
                Add your {isHealth ? 'medical' : 'agricultural'} courses to track mastery here.
                <div className="mt-2">
                  <a href="/learning/courses/new" className="btn btn-accent btn-sm rounded-pill px-3 text-decoration-none">
                    <i className="bi bi-plus-lg me-1" />Add Course
                  </a>
                </div>
              </div>
            ) : (
              <div className="d-flex flex-column gap-3 mt-auto">
                {progressBars.map((item) => (
                  <div key={item.id}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <span className="small fw-semibold text-truncate d-inline-flex align-items-center gap-1">
                        <i className={`bi ${item.icon}`} style={{ color: item.color }} />
                        <span className="text-truncate">{item.label}</span>
                      </span>
                      <span className="small fw-bold ms-2" style={{ fontSize: '0.74rem' }}>{item.pct}%</span>
                    </div>
                    <div className="progress" style={{ height: 6 }}>
                      <div className="progress-bar" style={{ width: `${item.pct}%`, backgroundColor: item.color }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: My Learning Path | Research Projects | Quick Actions | Field Quote */}
      <div className="row g-3 mb-3 align-items-stretch">
        {/* My Learning Path */}
        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-mortarboard-fill text-primary" />
                My Learning Path
              </h3>
              <a href="/learning" className="dash-link">View All →</a>
            </div>
            {featuredPath ? (
              <div className="d-flex flex-column flex-grow-1">
                <div className="d-flex align-items-center gap-3 mb-3">
                  <span
                    className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0 text-white"
                    style={{
                      width: 60,
                      height: 60,
                      background: isHealth
                        ? 'linear-gradient(135deg, #0d9488, #2563eb)'
                        : 'linear-gradient(135deg, #15803d, #65a30d)',
                      fontSize: '1.6rem',
                    }}
                  >
                    <i className={`bi ${isHealth ? 'bi-heart-pulse-fill' : 'bi-tree-fill'}`} />
                  </span>
                  <div className="min-w-0">
                    <div className="fw-bold small text-truncate">{featuredPath.title}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.72rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {featuredPath.description || featuredPath.category}
                    </div>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <div className="progress flex-grow-1" style={{ height: 6 }}>
                    <div className="progress-bar" style={{ width: `${Math.round(Number(featuredPath.progress) || 0)}%`, backgroundColor: '#22c55e' }} />
                  </div>
                  <span className="small fw-bold">{Math.round(Number(featuredPath.progress) || 0)}%</span>
                </div>
                <a href="/learning" className="btn btn-accent btn-sm rounded-pill w-100 fw-bold mt-auto text-decoration-none">
                  Continue Learning →
                </a>
              </div>
            ) : (
              <div className="text-center text-muted-ayuob small my-auto py-3">
                <p className="mb-2">Start your first {isHealth ? 'Health Science' : 'Agricultural Science'} study track.</p>
                <a href="/learning/new" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold text-decoration-none">
                  + New Learning Path
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Research Projects */}
        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-eyedropper text-primary" />
                Research Projects
              </h3>
              <a href="/research" className="dash-link">View All →</a>
            </div>
            {featuredResearch ? (
              <div className="d-flex flex-column flex-grow-1">
                <div className="d-flex align-items-center gap-3 mb-3">
                  <span
                    className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0 text-white"
                    style={{
                      width: 60,
                      height: 60,
                      background: isHealth
                        ? 'linear-gradient(135deg, #1e3a8a, #0ea5e9)'
                        : 'linear-gradient(135deg, #14532d, #22c55e)',
                      fontSize: '1.5rem',
                    }}
                  >
                    <i className="bi bi-eyedropper" />
                  </span>
                  <div className="min-w-0">
                    <div className="fw-bold small text-truncate">{featuredResearch.title}</div>
                    <span className="badge rounded-pill mt-1" style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.66rem' }}>
                      {featuredResearch.status}
                    </span>
                  </div>
                </div>
                <p className="small text-muted-ayuob mb-3" style={{ fontSize: '0.74rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {featuredResearch.description || 'Track research questions, experiments, and literature review.'}
                </p>
                <a href="/research" className="btn btn-outline-secondary btn-sm rounded-pill w-100 fw-semibold mt-auto text-decoration-none">
                  Open Research Hub →
                </a>
              </div>
            ) : (
              <div className="text-center text-muted-ayuob small my-auto py-3">
                <p className="mb-2">Track {isHealth ? 'clinical studies, epidemiology & papers' : 'crop trials, soil studies & papers'}.</p>
                <a href="/research/new" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold text-decoration-none">
                  + New Research
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions (6-Tile Grid) */}
        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title">
                <i className="bi bi-lightning-charge-fill text-primary" />
                Quick Actions
              </h3>
            </div>
            <div className="row g-2">
              {[
                { href: '/tasks/new', icon: 'bi-check-circle-fill', label: 'New Task' },
                { href: '/calendar/new', icon: 'bi-calendar-plus-fill', label: 'New Event' },
                { href: '/goals/new', icon: 'bi-bullseye', label: 'New Goal' },
                { href: '/projects/new', icon: 'bi-folder-plus', label: 'New Project' },
                { href: '/notes/new', icon: 'bi-journal-plus', label: 'New Note' },
                { href: '/research/new', icon: 'bi-eyedropper', label: 'New Research' },
              ].map((qa) => (
                <div key={qa.label} className="col-4">
                  <a href={qa.href} className="student-qa-tile text-decoration-none">
                    <i className={`bi ${qa.icon}`} />
                    <span>{qa.label}</span>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Field Quote Card */}
        <div className="col-12 col-md-6 col-xl-3">
          <div className={`student-quote-box h-100 ${isHealth ? 'quote-health' : 'quote-agri'}`}>
            <div className="fs-1 lh-1 fw-bold mb-2" style={{ color: isHealth ? '#0f766e' : '#15803d' }}>“</div>
            <div className="fw-bold mb-2" style={{ fontSize: '0.96rem', lineHeight: 1.45, color: 'var(--brand-navy)' }}>
              {isHealth
                ? '“Knowledge is the key to better health and a brighter future.”'
                : '“Healthy soil and smart science harvest a brighter tomorrow.”'}
            </div>
            <div className="small text-muted-ayuob mt-auto pt-2 d-flex align-items-center gap-2">
              <i className={`bi ${isHealth ? 'bi-heart-pulse-fill text-success' : 'bi-tree-fill text-success'}`} />
              <span>{isHealth ? 'Health Science Mindset' : 'Agricultural Science Mindset'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: My Goals | Study & Focus Balance | My Achievements */}
      <div className="row g-3 align-items-stretch">
        {/* My Goals */}
        <div className="col-12 col-lg-4">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-bullseye text-success" />
                My Goals
              </h3>
              <a href="/goals" className="dash-link">View All →</a>
            </div>
            {featuredGoal ? (
              <div className="d-flex align-items-center gap-3 my-auto">
                <span
                  className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 46, height: 46, background: '#dcfce7', color: '#16a34a', fontSize: '1.35rem' }}
                >
                  <i className="bi bi-bullseye" />
                </span>
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="fw-bold small text-truncate">{featuredGoal.title}</span>
                    <span className="small fw-bold ms-2">{Math.round(Number(featuredGoal.progress) || 0)}%</span>
                  </div>
                  <div className="progress mb-1" style={{ height: 7 }}>
                    <div className="progress-bar bg-success" style={{ width: `${Math.round(Number(featuredGoal.progress) || 0)}%` }} />
                  </div>
                  <div className="d-flex justify-content-between text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                    <span>{featuredGoal.category}</span>
                    <span>{featuredGoal.target_date ? new Date(`${featuredGoal.target_date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Ongoing'}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-muted-ayuob small my-auto py-2">
                Set your semester or exam milestone.
                <div className="mt-2">
                  <a href="/goals/new" className="btn btn-accent btn-sm rounded-pill px-3 text-decoration-none">+ New Goal</a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Study & Focus Balance (4 Pastel Metric Circles — Real Data) */}
        <div className="col-12 col-lg-4">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className={`bi ${isHealth ? 'bi-heart-pulse-fill text-danger' : 'bi-sun-fill text-success'}`} />
                {isHealth ? 'Study & Focus Balance' : 'Field & Study Balance'}
              </h3>
              <a href="/focus" className="dash-link">View Details →</a>
            </div>
            <div className="row g-2 text-center">
              {[
                { val: `${studyMetrics.focusToday}m`, lbl: 'Focus Today', icon: 'bi-stopwatch-fill', bg: '#e0edff', color: '#2563eb' },
                { val: `${studyMetrics.totalStudyHours}h`, lbl: 'Study Hrs', icon: 'bi-book-half', bg: '#e0f2fe', color: '#0284c7' },
                { val: `${studyMetrics.totalSessions}`, lbl: 'Sessions', icon: 'bi-journal-check', bg: '#f3e8ff', color: '#7c3aed' },
                { val: `${studyMetrics.streak}d`, lbl: 'Streak', icon: 'bi-fire', bg: '#fee2e2', color: '#dc2626' },
              ].map((m) => (
                <div key={m.lbl} className="col-3">
                  <div className="student-balance-circle mx-auto" style={{ background: m.bg }}>
                    <i className={`bi ${m.icon}`} style={{ color: m.color }} />
                    <div className="fw-bold lh-1 mt-1" style={{ fontSize: '0.86rem', color: '#0f172a' }}>{m.val}</div>
                    <div style={{ fontSize: '0.62rem', color: '#475569' }}>{m.lbl}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* My Achievements */}
        <div className="col-12 col-lg-4">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head">
              <h3 className="dash-card-title">
                <i className="bi bi-trophy-fill text-warning" />
                My Achievements
              </h3>
              <a href="/achievements" className="dash-link">View All →</a>
            </div>
            {latestAchievement ? (
              <div className="d-flex align-items-center gap-3 my-auto">
                <span
                  className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 52, height: 52, background: 'linear-gradient(135deg, #fef3c7, #fde68a)', color: '#b45309', fontSize: '1.55rem' }}
                >
                  <i className="bi bi-trophy-fill" />
                </span>
                <div className="min-w-0 flex-grow-1">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <span className="fw-bold small text-truncate">{latestAchievement.title}</span>
                    <span className="badge rounded-pill" style={{ background: '#fef3c7', color: '#b45309', fontSize: '0.64rem' }}>New</span>
                  </div>
                  <div className="text-muted-ayuob small text-truncate">
                    {latestAchievement.description || latestAchievement.category}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-muted-ayuob small my-auto py-2">
                Complete courses or log your awards to build your trophy wall.
                <div className="mt-2">
                  <a href="/achievements/new" className="btn btn-outline-secondary btn-sm rounded-pill px-3 text-decoration-none">+ Add Achievement</a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
