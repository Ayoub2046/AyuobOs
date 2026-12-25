import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import UserAvatar from '../../components/ui/UserAvatar';
import ProjectThumb from '../../components/projects/ProjectThumb';
import DashboardDailyTracker from '../../components/tracker/DashboardDailyTracker';
import DashboardStreakShowcase from '../../components/dashboard/DashboardStreakShowcase';
import QuickCycleTaskModal from '../../components/tracker/QuickCycleTaskModal';
import RestDaysModal from '../../components/tasks/RestDaysModal';
import SmartDayPlannerModal from '../../components/tasks/SmartDayPlannerModal';
import {
  computeStreakWithRestProtection,
  getNextWorkdayIso,
  getRestDayReason,
  isRestDay,
  normalizeRestDaysConfig,
} from '../../services/restDays';
import ImportButton from '../../components/import/ImportButton';
import { MultiLineChart, DoughnutChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import type { ActivityLog, AppNotification, CalendarEvent, Goal, Project, Task } from '../../types';
import { resolveLearningTrack } from '../learning/learningTracks';
import StudentDashboard from './StudentDashboard';

interface Summary {
  stats: Record<string, number>;
  productivity: { daily: Record<string, number>; weekly: Record<string, number>; by_weekday: Record<string, number> };
  project_status: Record<string, number>;
  task_status: Record<string, number>;
}

interface FocusStats {
  by_day: Record<string, number>;
  total_minutes: number;
  session_count: number;
  break_minutes: number;
}

interface DailyCycleTracker {
  id: string;
  title: string;
  item_type: 'project' | 'lesson' | 'habit';
  color: string;
  assigned_days: number[];
  monthly_target: number;
}

interface DailyCycleLog {
  tracker_id: string;
  log_date: string;
  completed: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
}

function dayKeys(count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (count - 1 - i));
    return localDateKey(d);
  });
}

function deltaText(current: number, previous: number): string {
  if (previous === 0) return current > 0 ? `↑ +${current} this week` : 'No activity yet';
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '↑ +' : '↓ '}${pct}%`;
}

function Wave({ color }: { color: string }) {
  return (
    <svg className="wave" viewBox="0 0 300 42" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`wave-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d="M0 30 C 45 14, 75 36, 120 22 S 190 8, 235 20 S 275 28, 300 10 L300 42 L0 42 Z" fill={`url(#wave-${color.replace('#', '')})`} />
      <path d="M0 30 C 45 14, 75 36, 120 22 S 190 8, 235 20 S 275 28, 300 10" fill="none" stroke={color} strokeWidth="2.2" opacity="0.72" />
    </svg>
  );
}

function GradientStat({
  variant,
  icon,
  value,
  label,
  hint,
}: {
  variant: 'blue' | 'green' | 'purple' | 'gold';
  icon: string;
  value: string | number;
  label: string;
  hint: string;
}) {
  const wave = { blue: '#60a5fa', green: '#4ade80', purple: '#a78bfa', gold: '#fbbf24' }[variant];
  return (
    <div className={`stat-gradient stat-${variant} h-100`}>
      <div className="d-flex justify-content-between align-items-start position-relative" style={{ zIndex: 1 }}>
        <span className="stat-ico"><i className={`bi ${icon}`} /></span>
        <span className="stat-trend">{hint}</span>
      </div>
      <div className="stat-big position-relative" style={{ zIndex: 1 }}>{value}</div>
      <div className="stat-cap position-relative" style={{ zIndex: 1 }}>{label}</div>
      <Wave color={wave} />
    </div>
  );
}

const priorityPill: Record<string, string> = {
  Low: 'priority-low',
  Medium: 'priority-medium',
  High: 'priority-high',
  Critical: 'priority-critical',
};

function statusDot(status: string): string {
  switch (status) {
    case 'In Progress': return '#22c55e';
    case 'Planning': return '#3b82f6';
    case 'On Hold': return '#f59e0b';
    case 'In Review': return '#8b5cf6';
    case 'Completed': return '#16a34a';
    case 'Archived': return '#64748b';
    default: return '#94a3b8';
  }
}

function projectVisual(category: string): { icon: string; className: string; barColor: string } {
  const c = (category || '').toLowerCase();
  if (c.includes('education') || c.includes('academic')) return { icon: 'bi-mortarboard-fill', className: 'bg-primary-subtle text-primary', barColor: '#3b82f6' };
  if (c.includes('artificial') || c.includes('ai') || c.includes('machine')) return { icon: 'bi-robot', className: 'bg-success-subtle text-success', barColor: '#22c55e' };
  if (c.includes('research') || c.includes('climate')) return { icon: 'bi-flask', className: 'bg-info-subtle text-info', barColor: '#0ea5e9' };
  if (c.includes('business') || c.includes('web')) return { icon: 'bi-briefcase-fill', className: 'bg-warning-subtle text-warning', barColor: '#84cc16' };
  return { icon: 'bi-folder-fill', className: 'bg-secondary-subtle text-secondary', barColor: '#6366f1' };
}

const notifStyles: Record<string, { icon: string; className: string }> = {
  overdue: { icon: 'bi-exclamation-circle-fill', className: 'bg-danger-subtle text-danger' },
  task_reminder: { icon: 'bi-check-circle-fill', className: 'bg-success-subtle text-success' },
  upcoming_deadline: { icon: 'bi-calendar-event-fill', className: 'bg-warning-subtle text-warning' },
  project_milestone: { icon: 'bi-flag-fill', className: 'bg-primary-subtle text-primary' },
  goal_reminder: { icon: 'bi-bullseye', className: 'bg-info-subtle text-info' },
  system: { icon: 'bi-info-circle-fill', className: 'bg-primary-subtle text-primary' },
};

function activityVisual(entityType: string, action: string): { icon: string; className: string } {
  const t = (entityType || '').toLowerCase();
  const a = (action || '').toLowerCase();
  if (a === 'complete' || t.includes('task')) return { icon: 'bi-check-circle-fill', className: 'text-success' };
  if (t.includes('project')) return { icon: 'bi-folder-fill', className: 'text-primary' };
  if (t.includes('note')) return { icon: 'bi-sticky-fill', className: 'text-warning' };
  if (t.includes('goal')) return { icon: 'bi-bullseye', className: 'text-info' };
  if (t.includes('focus')) return { icon: 'bi-stopwatch-fill', className: 'text-purple' };
  return { icon: 'bi-activity', className: 'text-muted-ayuob' };
}

function formatActivityText(a: ActivityLog): string {
  const action = a.action ? `${a.action.charAt(0).toUpperCase()}${a.action.slice(1)}` : 'Updated';
  const entity = (a.entity_type || 'item').replace(/_/g, ' ');
  const metaTitle = typeof a.metadata?.title === 'string' && a.metadata.title.trim()
    ? a.metadata.title.trim()
    : typeof a.metadata?.name === 'string' && a.metadata.name.trim()
      ? a.metadata.name.trim()
      : null;
  return metaTitle ? `${action} ${entity}: ${metaTitle}` : `${action} ${entity}`;
}

export default function Dashboard() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  if (track === 'health_science' || track === 'agricultural_science') {
    return <StudentDashboard track={track} />;
  }
  return <TechDashboard />;
}

function TechDashboard() {
  const { session, profile, settings } = useAuth();
  const userId = session?.user?.id ?? null;
  const toast = useToast();
  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );
  const [now, setNow] = useState<Date | null>(null);
  const [windowDays, setWindowDays] = useState(7);
  const [taskTab, setTaskTab] = useState<'today' | 'cycles' | 'overdue' | 'done'>('today');
  const [cycleModalOpen, setCycleModalOpen] = useState(false);
  const [restModalOpen, setRestModalOpen] = useState(false);
  const [plannerModalOpen, setPlannerModalOpen] = useState(false);
  const [shiftingRestTasks, setShiftingRestTasks] = useState(false);
  const [cycleTrackers, setCycleTrackers] = useState<DailyCycleTracker[]>([]);
  const [cycleChecked, setCycleChecked] = useState<Set<string>>(() => new Set());
  const taskListRef = useRef<HTMLDivElement | null>(null);

  const eventWindow = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 31 * 864e5);
    return {
      page_size: 100,
      sort: 'start_at',
      dir: 'asc',
      from: start.toISOString(),
      to: end.toISOString(),
    };
  }, []);

  const summary = useApiData<Summary>('/api/analytics/summary');
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200, sort: 'due_date', dir: 'asc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const events = useApiList<CalendarEvent>('/api/calendar', eventWindow);
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 5 });
  const goals = useApiList<Goal>('/api/goals', { page_size: 100 });
  const notifications = useApiList<AppNotification>('/api/notifications', { page_size: 5, sort: 'created_at', dir: 'desc' });
  const focus = useApiData<FocusStats>('/api/focus/stats');

  useEffect(() => setNow(new Date()), []);

  const today = localDateKey(new Date());
  const todayDow = new Date().getDay();
  const currentMonthKey = today.slice(0, 7);
  const todayIsRest = useMemo(() => isRestDay(today, restConfig), [today, restConfig]);
  const todayRestReason = useMemo(() => getRestDayReason(today, restConfig), [today, restConfig]);
  const nextWorkdayIso = useMemo(() => getNextWorkdayIso(today, restConfig, true), [today, restConfig]);

  async function shiftTodayTasksToNextWorkday() {
    const dueToday = tasks.items.filter(
      (t) => t.due_date && t.due_date.slice(0, 10) === today && !['Completed', 'Cancelled'].includes(t.status),
    );
    if (dueToday.length === 0) {
      toast.info('No tasks due today to move');
      return;
    }
    try {
      setShiftingRestTasks(true);
      await Promise.all(dueToday.map((t) => api.patch(`/api/tasks/${t.id}`, { due_date: nextWorkdayIso })));
      toast.success(`Moved ${dueToday.length} task${dueToday.length === 1 ? '' : 's'} to ${nextWorkdayIso}`, 'Enjoy your Rest Day!');
      await Promise.all([tasks.silentReload(), summary.silentReload()]);
    } catch (err) {
      toast.error('Could not shift tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setShiftingRestTasks(false);
    }
  }

  const loadCycleTrackers = useCallback(async () => {
    try {
      const resp = await api.get<{ trackers: DailyCycleTracker[]; logs: DailyCycleLog[] }>('/api/tracker', {
        month: currentMonthKey,
      });
      setCycleTrackers(resp?.trackers ?? []);
      const set = new Set<string>();
      for (const l of resp?.logs ?? []) {
        if (l.completed) set.add(`${l.tracker_id}:${l.log_date}`);
      }
      setCycleChecked(set);
    } catch {
      /* non-fatal */
    }
  }, [currentMonthKey]);

  useEffect(() => {
    void loadCycleTrackers();
    const unsubscribe = subscribeRealtimeSync({
      userId,
      topics: ['tasks', 'study', 'habits', 'focus', 'projects', 'goals', 'calendar', 'all'],
      tables: ['tasks', 'learning_sessions', 'habit_tracker_logs', 'focus_sessions', 'projects', 'goals', 'calendar_events'],
      onEvent: (_src, topic) => {
        if (topic === 'habits' || topic === 'all') void loadCycleTrackers();
        if (topic === 'tasks' || topic === 'study' || topic === 'all') {
          void tasks.silentReload();
          void summary.silentReload();
          void activity.silentReload();
        }
        if (topic === 'focus' || topic === 'all') {
          void focus.silentReload();
          void summary.silentReload();
        }
        if (topic === 'projects' || topic === 'all') {
          void projects.silentReload();
          void summary.silentReload();
        }
        if (topic === 'goals' || topic === 'all') {
          void goals.silentReload();
          void summary.silentReload();
        }
        if (topic === 'calendar' || topic === 'all') {
          void events.silentReload();
        }
      },
      debounceMs: 220,
      pollIntervalMs: 25_000,
    });
    return unsubscribe;
  }, [loadCycleTrackers, userId, tasks.silentReload, summary.silentReload, focus.silentReload, activity.silentReload, projects.silentReload, goals.silentReload, events.silentReload]);
  const stats = summary.data?.stats ?? {};
  const daily = useMemo(() => summary.data?.productivity?.daily ?? {}, [summary.data]);
  const focusByDay = useMemo(() => focus.data?.by_day ?? {}, [focus.data]);

  const firstName = profile?.full_name?.split(' ')[0] || 'there';

  const keys7 = useMemo(() => dayKeys(7), []);
  const last7 = keys7.reduce((sum, k) => sum + (daily[k] ?? 0), 0);
  const prev7 = useMemo(() => {
    const keys = dayKeys(14).slice(0, 7);
    return keys.reduce((sum, k) => sum + (daily[k] ?? 0), 0);
  }, [daily]);

  const taskBuckets = useMemo(() => {
    const prioRank: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    const dateOnly = (v?: string | null) => (typeof v === 'string' && v.length >= 10 ? v.slice(0, 10) : '');

    // Priority order for unchecked tasks:
    // 0 = Overdue, 1 = Due/Started Today, 2 = In Progress / Review, 3 = Upcoming (nearest date), 4 = No due date
    const urgencyRank = (t: Task): number => {
      const due = dateOnly(t.due_date);
      const start = dateOnly(t.start_date);
      if (due && due < today) return 0;
      if (due === today || start === today) return 1;
      if (t.status === 'In Progress' || t.status === 'Review') return 2;
      if (due) return 3;
      return 4;
    };

    const sortUnchecked = (list: Task[]) =>
      [...list].sort((a, b) => {
        const ra = urgencyRank(a);
        const rb = urgencyRank(b);
        if (ra !== rb) return ra - rb;
        const aDue = dateOnly(a.due_date);
        const bDue = dateOnly(b.due_date);
        if (aDue && bDue && aDue !== bDue) return aDue.localeCompare(bDue);
        return (prioRank[a.priority] ?? 2) - (prioRank[b.priority] ?? 2);
      });

    const remaining = sortUnchecked(
      tasks.items.filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled'),
    );

    const overdue = remaining.filter((t) => {
      const d = dateOnly(t.due_date);
      return Boolean(d && d < today);
    });

    const localCompletedDay = (v?: string | null) => {
      if (!v) return '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      const d = new Date(v);
      return Number.isNaN(d.getTime()) ? v.slice(0, 10) : localDateKey(d);
    };

    const completedToday = tasks.items
      .filter((t) => t.status === 'Completed' && localCompletedDay(t.completed_at || t.updated_at) === today)
      .sort((a, b) => String(b.completed_at ?? b.updated_at ?? '').localeCompare(String(a.completed_at ?? a.updated_at ?? '')));

    return { remaining, overdue, completedToday };
  }, [tasks.items, today]);

  // Daily Cycle tasks from Habit Tracker scheduled for today (resets automatically every new morning!)
  const dailyCycles = useMemo(() => {
    const scheduled = cycleTrackers
      .filter((tr) => tr.assigned_days.includes(todayDow) || cycleChecked.has(`${tr.id}:${today}`))
      .map((tr) => ({
        ...tr,
        doneToday: cycleChecked.has(`${tr.id}:${today}`),
        streak: computeStreakWithRestProtection(tr.id, cycleChecked, today, restConfig),
      }));
    const unchecked = scheduled.filter((c) => !c.doneToday);
    const completed = scheduled.filter((c) => c.doneToday);
    return { all: scheduled, unchecked, completed };
  }, [cycleTrackers, cycleChecked, todayDow, today, restConfig]);

  const visibleCycleUnchecked = useMemo(() => {
    if (taskTab === 'overdue' || taskTab === 'done') return [];
    return dailyCycles.unchecked;
  }, [taskTab, dailyCycles.unchecked]);

  const visibleCycleCompleted = useMemo(() => {
    if (taskTab === 'overdue') return [];
    return dailyCycles.completed;
  }, [taskTab, dailyCycles.completed]);

  const visibleUnchecked = useMemo(() => {
    if (taskTab === 'done' || taskTab === 'cycles') return [];
    if (taskTab === 'overdue') return taskBuckets.overdue.slice(0, 20);
    // Avoid duplicating a regular task title if it's already an active Daily Cycle shown right above it
    const cycleTitles = new Set(dailyCycles.all.map((c) => c.title.trim().toLowerCase()));
    return taskBuckets.remaining.filter((t) => !cycleTitles.has(t.title.trim().toLowerCase())).slice(0, 20);
  }, [taskTab, taskBuckets, dailyCycles.all]);

  const visibleCompleted = useMemo(() => {
    if (taskTab === 'overdue' || taskTab === 'cycles') return [];
    return taskBuckets.completedToday.slice(0, 20);
  }, [taskTab, taskBuckets]);

  const totalRemainingCount = dailyCycles.unchecked.length + taskBuckets.remaining.filter(
    (t) => !dailyCycles.all.some((c) => c.title.trim().toLowerCase() === t.title.trim().toLowerCase()),
  ).length;
  const totalDoneTodayCount = dailyCycles.completed.length + taskBuckets.completedToday.length;

  const activeProjects = useMemo(
    () => projects.items.filter((p) => !['Completed', 'Archived'].includes(p.status)).slice(0, 4),
    [projects.items],
  );
  const upcomingEvents = useMemo(() => {
    const nowMs = Date.now();
    const todayLocal = localDateKey(new Date());
    return [...events.items]
      .filter((e) => {
        if (e.all_day) return localDateKey(new Date(e.start_at)) >= todayLocal;
        const endOrStart = Date.parse(e.end_at || e.start_at);
        return Number.isNaN(endOrStart) || endOrStart >= nowMs;
      })
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
      .slice(0, 4);
  }, [events.items]);
  const goalAverage = goals.items.length
    ? Math.round(goals.items.reduce((sum, g) => sum + Number(g.progress || 0), 0) / goals.items.length)
    : 0;
  const topGoals = useMemo(
    () => [...goals.items].sort((a, b) => Number(b.progress) - Number(a.progress)).slice(0, 4),
    [goals.items],
  );

  const chartKeys = dayKeys(windowDays);
  const chartLabels = chartKeys.map((k) =>
    new Date(`${k}T12:00:00`).toLocaleDateString(undefined, {
      weekday: windowDays <= 7 ? 'short' : undefined,
      month: windowDays > 7 ? 'short' : undefined,
      day: windowDays > 7 ? 'numeric' : undefined,
    }),
  );
  const habitsByDay = useMemo(() => {
    const counts: Record<string, number> = {};
    cycleChecked.forEach((entry) => {
      const idx = entry.lastIndexOf(':');
      if (idx > 0) {
        const iso = entry.slice(idx + 1);
        counts[iso] = (counts[iso] ?? 0) + 1;
      }
    });
    return counts;
  }, [cycleChecked]);
  const taskSeries = chartKeys.map((k) => daily[k] ?? 0);
  const habitSeries = chartKeys.map((k) => habitsByDay[k] ?? 0);
  const focusSeries = chartKeys.map((k) => Math.round(((focusByDay[k] ?? 0) / 60) * 10) / 10);

  const quickActions = [
    { href: '/projects/new', icon: 'bi-plus-lg', label: 'New Project', className: 'qa-project' },
    { href: '/tasks/new', icon: 'bi-plus-lg', label: 'New Task', className: 'qa-task' },
    { href: '/notes/new', icon: 'bi-journal-plus', label: 'Add Note', className: 'qa-note' },
    { href: '/focus', icon: 'bi-play-fill', label: 'Start Focus', className: 'qa-focus' },
    { href: '/goals/new', icon: 'bi-trophy', label: 'Set Goal', className: 'qa-goal' },
  ];

  async function toggleCycleTask(cycle: DailyCycleTracker & { doneToday: boolean }) {
    const key = `${cycle.id}:${today}`;
    const nextDone = !cycle.doneToday;
    setCycleChecked((prev) => {
      const next = new Set(prev);
      if (nextDone) next.add(key);
      else next.delete(key);
      return next;
    });
    try {
      await api.post(`/api/tracker/${cycle.id}/toggle`, { log_date: today, completed: nextDone });
      window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
      taskListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      if (nextDone) toast.success('Daily cycle completed!', `"${cycle.title}" checked off in your Habit Tracker.`);
      else toast.info('Daily cycle unchecked');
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

  async function promoteTaskToCycle(task: Task) {
    try {
      await api.post('/api/tracker', {
        title: task.title,
        item_type: task.category.toLowerCase().includes('learn') ? 'lesson' : 'habit',
        project_id: task.project_id || null,
        assigned_days: [0, 1, 2, 3, 4, 5, 6],
        monthly_target: 28,
        color: '#22c55e',
      });
      window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
      await loadCycleTrackers();
      toast.success(`"${task.title}" is now a Daily Cycle!`, 'It will appear unchecked every morning in Today’s Tasks & Habit Tracker.');
    } catch (err) {
      toast.error('Could not convert to daily cycle', err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleTask(task: Task) {
    try {
      if (task.status === 'Completed') {
        await api.patch(`/api/tasks/${task.id}`, { status: 'To Do' });
        toast.info('Task reopened');
      } else {
        await api.patch(`/api/tasks/${task.id}/complete`, {});
        toast.success('Task completed');
      }
      await Promise.all([tasks.silentReload(), summary.silentReload(), activity.silentReload()]);
      taskListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
    } catch (err) {
      toast.error('Could not update task', err instanceof Error ? err.message : undefined);
    }
  }

  async function openNotification(n: AppNotification) {
    try {
      if (!n.read) {
        await api.patch(`/api/notifications/${n.id}/read`, { read: true });
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      }
    } catch { /* non-fatal */ }
    if (n.link) window.location.href = n.link;
    else await notifications.reload();
  }

  return (
    <div className="dash">
      {/* Greeting hero */}
      <div className="row g-3 align-items-stretch mb-3">
        <div className="col-xl-7">
          <div className="d-flex align-items-center gap-3 h-100 py-1">
            <div className="avatar-ring flex-shrink-0">
              <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="avatar-lg" />
            </div>
            <div className="min-w-0">
              <h2 className="dash-greeting">
                {now ? greeting(now) : 'Welcome'}, {firstName}! <span aria-hidden="true">👋</span>
              </h2>
              <p className="text-muted-ayuob mb-1 small">Let&apos;s make today productive and achieve more.</p>
              <div className="small text-muted-ayuob fw-medium">
                <i className="bi bi-calendar3 me-2" />
                {now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '\u00a0'}
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-5">
          <div className="quote-card h-100">
            <svg className="quote-art" viewBox="0 0 420 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
              <defs>
                <radialGradient id="quote-sun" cx="76%" cy="28%" r="36%">
                  <stop offset="0%" stopColor="#fef08a" stopOpacity="0.9" />
                  <stop offset="50%" stopColor="#fde68a" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="420" height="160" fill="url(#quote-sun)" />
              <path d="M60 160 L145 78 L205 128 L272 56 L355 138 L420 96 L420 160 Z" fill="#93b4cc" opacity="0.45" />
              <path d="M120 160 L195 95 L252 138 L315 68 L385 135 L420 112 L420 160 Z" fill="#5c82a0" opacity="0.55" />
              <path d="M210 160 L292 78 L338 54 L392 126 L420 118 L420 160 Z" fill="#2c4964" opacity="0.72" />
              {/* Peak hiker silhouette */}
              <circle cx="338" cy="36" r="3.4" fill="#1e293b" />
              <path d="M338 40 L338 49 M338 43 L333 47 M338 43 L343 46 M338 49 L335 55 M338 49 L341 55" stroke="#1e293b" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
            <div className="quote-text">“Dream big, build bigger.”</div>
            <div className="quote-author">— {profile?.full_name || (profile?.is_owner ? 'Ayuob Adan Abdi' : 'AYUOB OS')}</div>
          </div>
        </div>
      </div>

      <ErrorBanner error={summary.error} onRetry={() => void summary.reload()} />

      {/* Animated Total Streak Hero Showcase */}
      <DashboardStreakShowcase />

      {/* Stat cards */}
      <div className="row g-3 mb-3">
        <div className="col-6 col-xl-3">
          <GradientStat variant="blue" icon="bi-folder-fill" value={summary.loading ? '…' : stats.total_projects ?? 0} label="Total Projects" hint={`${stats.active_projects ?? 0} active`} />
        </div>
        <div className="col-6 col-xl-3">
          <GradientStat variant="green" icon="bi-check-circle-fill" value={summary.loading ? '…' : `${stats.task_completion_rate ?? 0}%`} label="Productivity" hint={deltaText(last7, prev7)} />
        </div>
        <div className="col-6 col-xl-3">
          <GradientStat variant="purple" icon="bi-clipboard2-check-fill" value={summary.loading ? '…' : stats.completed_tasks ?? 0} label="Tasks Completed" hint={`${stats.pending_tasks ?? 0} pending`} />
        </div>
        <div className="col-6 col-xl-3">
          <GradientStat variant="gold" icon="bi-trophy-fill" value={summary.loading ? '…' : stats.active_goals ?? 0} label="Goals Active" hint={`${stats.completed_goals ?? 0} completed`} />
        </div>
      </div>

      {/* Daily Momentum & Habit Tracker */}
      <DashboardDailyTracker />

      {/* Productivity / Today / Notifications */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-xl-5">
          <div className="dash-card dash-card-3d-chart h-100">
            <div className="dash-card-head mb-2">
              <div className="d-flex align-items-center gap-2">
                <h3 className="dash-card-title mb-0">
                  <i className="bi bi-box-fill text-primary" />
                  Productivity Overview
                </h3>
                <span className="p3d-badge-3d">3D LIVE</span>
              </div>
              <div className="p3d-range-pills" role="group" aria-label="Chart range">
                {([
                  [7, '7D'],
                  [14, '14D'],
                  [30, '30D'],
                ] as const).map(([daysVal, lbl]) => (
                  <button
                    key={daysVal}
                    type="button"
                    className={`p3d-range-pill ${windowDays === daysVal ? 'active' : ''}`}
                    onClick={() => setWindowDays(daysVal)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            {summary.loading || focus.loading ? <LoadingSkeleton rows={6} /> : (
              <MultiLineChart
                labels={chartLabels}
                series={[
                  { label: 'Tasks Done', values: taskSeries, color: '#38bdf8', fill: true },
                  { label: 'Habits Done', values: habitSeries, color: '#97f827', fill: true },
                  { label: 'Focus Hours', values: focusSeries, color: '#c084fc', fill: true },
                ]}
                height={265}
              />
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="dash-card h-100 d-flex flex-column">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title"><i className="bi bi-check-circle-fill text-success" />Today&apos;s Tasks</h3>
              <div className="d-flex align-items-center gap-1 flex-wrap">
                <button
                  type="button"
                  className="btn btn-sm py-0 px-2 rounded-pill d-inline-flex align-items-center gap-1 fw-semibold"
                  style={{ fontSize: '0.68rem', height: 24, background: 'rgba(151, 248, 39, 0.22)', color: '#14532d', border: '1px solid rgba(151, 248, 39, 0.55)' }}
                  title="Auto-plan your day, prevent overload & timeblock tasks to Calendar"
                  onClick={() => setPlannerModalOpen(true)}
                >
                  <i className="bi bi-lightning-charge-fill" />
                  <span>Plan</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm py-0 px-2 rounded-pill d-inline-flex align-items-center gap-1 fw-semibold"
                  style={{
                    fontSize: '0.68rem',
                    height: 24,
                    background: todayIsRest ? '#6366f1' : 'rgba(99, 102, 241, 0.14)',
                    color: todayIsRest ? '#fff' : '#4f46e5',
                    border: 'none',
                  }}
                  title="Manage weekly & custom Rest Days"
                  onClick={() => setRestModalOpen(true)}
                >
                  <i className="bi bi-moon-stars-fill" />
                  <span>{todayIsRest ? 'Rest On' : 'Rest'}</span>
                </button>
                <a className="dash-link ms-1" href="/tasks">View all →</a>
              </div>
            </div>

            {todayIsRest && (
              <div
                className="rounded-3 p-2 px-3 mb-2 d-flex flex-wrap align-items-center justify-content-between gap-2"
                style={{ background: 'rgba(99, 102, 241, 0.12)', border: '1px solid rgba(99, 102, 241, 0.32)' }}
              >
                <div style={{ fontSize: '0.72rem', color: '#4338ca' }}>
                  <i className="bi bi-moon-stars-fill me-1" />
                  <strong>Rest Day</strong> ({todayRestReason}) · Streaks protected
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-link p-0 text-decoration-none fw-bold"
                  style={{ fontSize: '0.7rem', color: '#4f46e5' }}
                  disabled={shiftingRestTasks}
                  onClick={() => void shiftTodayTasksToNextWorkday()}
                >
                  {shiftingRestTasks ? 'Moving…' : `Move today → ${nextWorkdayIso.slice(5)}`}
                </button>
              </div>
            )}

            {/* Quick Tabs: Remaining (Cycles + Tasks unchecked first, checked pushed down) / Daily Cycles / Overdue / Done Today */}
            {!tasks.loading && !tasks.error && (
              <div className="d-flex flex-wrap align-items-center gap-1 pb-2 mb-2 border-bottom border-ayuob">
                {([
                  ['today', `Remaining (${totalRemainingCount})`],
                  ['cycles', `Cycles (${dailyCycles.all.length})`],
                  ['overdue', `Overdue (${taskBuckets.overdue.length})`],
                  ['done', `Done (${totalDoneTodayCount})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`btn btn-sm rounded-pill px-2 py-0 fw-semibold ${taskTab === key ? 'btn-primary-ayuob' : 'btn-link text-muted-ayuob text-decoration-none'}`}
                    style={{ fontSize: '0.68rem', height: 24 }}
                    onClick={() => setTaskTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {tasks.loading ? <LoadingSkeleton rows={5} /> : tasks.error ? <ErrorBanner error={tasks.error} onRetry={() => void tasks.reload()} /> : (visibleCycleUnchecked.length === 0 && visibleUnchecked.length === 0 && visibleCycleCompleted.length === 0 && visibleCompleted.length === 0) ? (
              <EmptyState
                icon="bi-check2-circle"
                title={
                  taskTab === 'cycles'
                    ? 'No daily cycle habits yet'
                    : taskTab === 'overdue'
                      ? 'No overdue tasks'
                      : taskTab === 'done'
                        ? 'Nothing completed yet today'
                        : 'All tasks completed!'
                }
                message={
                  taskTab === 'cycles'
                    ? 'Add repeating daily habits like Reading Quran or Gym / Push Up — they show up fresh every morning.'
                    : taskTab === 'overdue'
                      ? 'Great job — nothing is past due.'
                      : taskTab === 'done'
                        ? 'Check off tasks from Remaining to track today’s wins.'
                        : 'Add a task, assign a Daily Cycle, or import from Excel / CSV.'
                }
                action={(
                  <div className="d-flex flex-wrap justify-content-center gap-2">
                    <button
                      type="button"
                      className="btn btn-accent btn-sm fw-semibold"
                      onClick={() => setCycleModalOpen(true)}
                    >
                      <i className="bi bi-arrow-repeat me-1" />+ Daily Cycle
                    </button>
                    <a className="btn btn-outline-secondary btn-sm fw-semibold text-decoration-none" href="/tasks/new">
                      <i className="bi bi-plus-lg me-1" />Create task
                    </a>
                    <ImportButton
                      entity="tasks"
                      size="sm"
                      label="Import"
                      onImported={() => void Promise.all([tasks.reload(), events.reload(), summary.reload(), loadCycleTrackers()])}
                    />
                  </div>
                )}
              />
            ) : (
              <div className="d-flex flex-column flex-grow-1">
                <div ref={taskListRef} className="d-flex flex-column" style={{ maxHeight: 300, overflowY: 'auto' }}>
                  {/* 1. Unchecked Daily Cycle Tasks (from Daily Habit Tracker — resets every assigned day!) */}
                  {visibleCycleUnchecked.map((c) => (
                    <div className="dash-task-row d-flex align-items-center gap-2" key={`cycle-${c.id}`}>
                      <input
                        type="checkbox"
                        className="form-check-input m-0 flex-shrink-0"
                        checked={false}
                        aria-label={`Complete daily cycle ${c.title}`}
                        onChange={() => void toggleCycleTask(c)}
                      />
                      <a href="/tracker" className="flex-grow-1 min-w-0 text-decoration-none text-reset">
                        <span className="task-title d-block small text-truncate fw-semibold">
                          <span
                            className="d-inline-block rounded-circle me-1"
                            style={{ width: 7, height: 7, background: c.color, verticalAlign: 'middle' }}
                          />
                          {c.title}
                        </span>
                        <span className="d-flex align-items-center gap-2" style={{ fontSize: '0.65rem' }}>
                          <span className="text-success fw-semibold">
                            <i className="bi bi-arrow-repeat me-1" />Daily Cycle
                          </span>
                          {c.streak > 0 && (
                            <span className="text-warning fw-semibold">🔥 {c.streak}d</span>
                          )}
                        </span>
                      </a>
                      <span
                        className="badge rounded-pill flex-shrink-0 text-capitalize"
                        style={{ background: 'rgba(34, 197, 94, 0.14)', color: '#15803d', fontSize: '0.63rem', fontWeight: 700 }}
                      >
                        {c.item_type}
                      </span>
                    </div>
                  ))}

                  {/* 2. Unchecked one-time Tasks ALWAYS pinned above Completed */}
                  {visibleUnchecked.map((t) => {
                    const dueStr = t.due_date ? t.due_date.slice(0, 10) : '';
                    const isOverdue = Boolean(dueStr && dueStr < today);
                    const isToday = Boolean(dueStr && dueStr === today);
                    const dueLabel = dueStr
                      ? isToday
                        ? 'Today'
                        : new Date(`${dueStr}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                      : '';
                    return (
                      <div className="dash-task-row d-flex align-items-center gap-2" key={t.id}>
                        <input
                          type="checkbox"
                          className="form-check-input m-0 flex-shrink-0"
                          checked={false}
                          aria-label={`Complete ${t.title}`}
                          onChange={() => void toggleTask(t)}
                        />
                        <a href={`/tasks/${t.id}`} className="flex-grow-1 min-w-0 text-decoration-none text-reset">
                          <span className="task-title d-block small text-truncate fw-medium">
                            {t.title}
                          </span>
                          {(dueLabel || t.status === 'In Progress' || t.status === 'Review') && (
                            <span className="d-flex align-items-center gap-2" style={{ fontSize: '0.66rem' }}>
                              {dueLabel && (
                                <span className={isOverdue ? 'text-danger fw-semibold' : isToday ? 'text-success fw-semibold' : 'text-muted-ayuob'}>
                                  {isOverdue ? `Overdue · ${dueLabel}` : dueLabel}
                                </span>
                              )}
                              {(t.status === 'In Progress' || t.status === 'Review') && (
                                <span className="text-primary fw-semibold">{t.status}</span>
                              )}
                            </span>
                          )}
                        </a>
                        <button
                          type="button"
                          className="btn btn-sm p-0 border-0 text-muted-ayuob flex-shrink-0"
                          title="Convert into a repeating Daily Cycle (Habit Tracker)"
                          aria-label={`Make ${t.title} a daily cycle`}
                          onClick={() => void promoteTaskToCycle(t)}
                        >
                          <i className="bi bi-arrow-repeat" style={{ fontSize: '0.82rem' }} />
                        </button>
                        <span className={`priority-pill flex-shrink-0 ${priorityPill[t.priority] ?? 'priority-medium'}`}>{t.priority}</span>
                      </div>
                    );
                  })}

                  {/* 3. Completed today (Daily Cycles + Tasks) automatically pushed down below all unchecked items */}
                  {(visibleCycleCompleted.length > 0 || visibleCompleted.length > 0) && (
                    <>
                      {(visibleCycleUnchecked.length > 0 || visibleUnchecked.length > 0) && (
                        <div className="d-flex align-items-center gap-2 px-1 pt-2 pb-1 text-muted-ayuob" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                          <i className="bi bi-check-circle-fill text-success" />
                          <span>Completed today ({visibleCycleCompleted.length + visibleCompleted.length})</span>
                          <span className="flex-grow-1 border-top border-ayuob" />
                        </div>
                      )}
                      {visibleCycleCompleted.map((c) => (
                        <div className="dash-task-row d-flex align-items-center gap-2 is-done" key={`cycle-done-${c.id}`}>
                          <input
                            type="checkbox"
                            className="form-check-input m-0 flex-shrink-0"
                            checked
                            aria-label={`Uncheck daily cycle ${c.title}`}
                            onChange={() => void toggleCycleTask(c)}
                          />
                          <a href="/tracker" className="flex-grow-1 min-w-0 text-decoration-none text-reset">
                            <span className="task-title d-block small text-truncate text-decoration-line-through text-muted-ayuob">
                              {c.title}
                            </span>
                            <span className="d-flex align-items-center gap-2 text-muted-ayuob" style={{ fontSize: '0.65rem' }}>
                              <span><i className="bi bi-arrow-repeat me-1" />Daily Cycle</span>
                              {c.streak > 0 && <span>🔥 {c.streak}d</span>}
                            </span>
                          </a>
                        </div>
                      ))}
                      {visibleCompleted.map((t) => {
                        const dueStr = t.due_date ? t.due_date.slice(0, 10) : '';
                        const isToday = Boolean(dueStr && dueStr === today);
                        const dueLabel = dueStr
                          ? isToday
                            ? 'Today'
                            : new Date(`${dueStr}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                          : '';
                        return (
                          <div className="dash-task-row d-flex align-items-center gap-2 is-done" key={t.id}>
                            <input
                              type="checkbox"
                              className="form-check-input m-0 flex-shrink-0"
                              checked
                              aria-label={`Reopen ${t.title}`}
                              onChange={() => void toggleTask(t)}
                            />
                            <a href={`/tasks/${t.id}`} className="flex-grow-1 min-w-0 text-decoration-none text-reset">
                              <span className="task-title d-block small text-truncate text-decoration-line-through text-muted-ayuob">
                                {t.title}
                              </span>
                              {dueLabel && (
                                <span className="d-block text-muted-ayuob" style={{ fontSize: '0.66rem' }}>
                                  {dueLabel}
                                </span>
                              )}
                            </a>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
                <div className="d-flex flex-wrap gap-2 mt-auto pt-2">
                  <button
                    type="button"
                    className="btn btn-accent btn-sm px-2 py-2 fw-bold"
                    onClick={() => setCycleModalOpen(true)}
                  >
                    <i className="bi bi-arrow-repeat me-1" />+ Cycle
                  </button>
                  <a className="btn btn-outline-secondary btn-sm flex-grow-1 py-2 text-decoration-none" href="/tasks/new">
                    <i className="bi bi-plus-lg me-1" />Add task
                  </a>
                  <ImportButton
                    entity="tasks"
                    size="sm"
                    label="Import"
                    onImported={() => void Promise.all([tasks.reload(), events.reload(), summary.reload(), loadCycleTrackers()])}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <QuickCycleTaskModal
          open={cycleModalOpen}
          onClose={() => setCycleModalOpen(false)}
          onCreated={() => void loadCycleTrackers()}
        />

        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-bell-fill text-warning" />Notifications</h3>
              <a className="dash-link" href="/notifications">View all →</a>
            </div>
            {notifications.loading ? <LoadingSkeleton rows={4} /> : notifications.items.length === 0 ? (
              <EmptyState icon="bi-bell-slash" title="All caught up" message="No notifications right now." />
            ) : notifications.items.map((n) => {
              const style = notifStyles[n.type] ?? notifStyles.system;
              return (
                <button type="button" key={n.id} className="notif-row w-100 text-start bg-transparent border-0 p-0" onClick={() => void openNotification(n)}>
                  <span className={`notif-ico ${style.className}`}><i className={`bi ${style.icon}`} /></span>
                  <span className="flex-grow-1 min-w-0">
                    <span className={`notif-title d-block text-truncate ${n.read ? 'text-muted-ayuob' : ''}`}>{n.title}</span>
                    {n.message && <span className="d-block text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>{n.message}</span>}
                  </span>
                  <span className="notif-time">{timeAgo(n.created_at)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Projects / Goals / Events */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-xl-5">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-rocket-takeoff-fill text-primary" />Active Projects</h3>
              <a className="dash-link" href="/projects">View all →</a>
            </div>
            {projects.loading ? <LoadingSkeleton cards={2} /> : activeProjects.length === 0 ? (
              <EmptyState icon="bi-kanban" title="No active projects" message="Create your first project." action={<a className="btn btn-accent btn-sm" href="/projects/new">New project</a>} />
            ) : (
              <div className="row g-2">
                {activeProjects.map((p) => {
                  const visual = projectVisual(p.category);
                  const progress = Math.round(Number(p.progress) || 0);
                  return (
                    <div className="col-12 col-sm-6" key={p.id}>
                      <a href={`/projects/${p.id}`} className="mini-project text-decoration-none text-reset">
                        {p.project_image ? (
                          <ProjectThumb project={p} size={40} radius={12} fallbackIcon={visual.icon} />
                        ) : (
                          <span className={`mini-project-icon ${visual.className}`}><i className={`bi ${visual.icon}`} /></span>
                        )}
                        <span className="flex-grow-1 min-w-0">
                          <span className="name d-block text-truncate">{p.name}</span>
                          <span className="cat d-block text-truncate">{p.category}</span>
                          <span className="d-flex align-items-center gap-2 mt-2">
                            <span className="progress flex-grow-1">
                              <span className="progress-bar" style={{ width: `${progress}%`, backgroundColor: visual.barColor }} />
                            </span>
                            <span className="mini-project-arrow" aria-hidden="true"><i className="bi bi-arrow-right-short" /></span>
                          </span>
                          <span className="d-flex align-items-center justify-content-between mt-1">
                            <span className="fw-semibold" style={{ fontSize: '0.66rem', color: 'var(--ayuob-muted)' }}>{progress}%</span>
                            <span className="status"><span className="status-dot" style={{ background: statusDot(p.status) }} />{p.status}</span>
                          </span>
                        </span>
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-bullseye text-danger" />Goals Progress</h3>
              <a className="dash-link" href="/goals">View all →</a>
            </div>
            {goals.loading ? <LoadingSkeleton rows={5} /> : goals.items.length === 0 ? (
              <EmptyState icon="bi-bullseye" title="No goals yet" message="Define your next milestone." action={<a className="btn btn-accent btn-sm" href="/goals/new">Create goal</a>} />
            ) : (
              <div className="d-flex align-items-center gap-3">
                <div style={{ width: 146, flexShrink: 0 }}>
                  <DoughnutChart
                    labels={['Progress', 'Remaining']}
                    values={[goalAverage, Math.max(0, 100 - goalAverage)]}
                    colors={['#84e61f', 'rgba(100,116,139,0.14)']}
                    showLegend={false}
                    cutout="76%"
                    borderRadius={8}
                    centerLabel={`${goalAverage}%`}
                    centerSub="Overall"
                    height={146}
                  />
                </div>
                <div className="flex-grow-1 min-w-0">
                  {topGoals.map((g) => {
                    const done = g.status === 'Completed' || Number(g.progress) >= 100;
                    const active = g.status === 'In Progress';
                    return (
                      <a href="/goals" key={g.id} className="goal-list-item text-decoration-none text-reset">
                        <span className={`goal-check ${done ? 'done' : active ? 'border-success text-success' : ''}`}>
                          {done ? <i className="bi bi-check-lg" /> : active ? <i className="bi bi-check-lg" /> : null}
                        </span>
                        <span className="text-truncate">{g.title}</span>
                        <span className="pct">{Math.round(Number(g.progress) || 0)}%</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-calendar3 text-primary" />Upcoming Events</h3>
              <a className="dash-link" href="/calendar">View all →</a>
            </div>
            {events.loading ? <LoadingSkeleton rows={4} /> : events.error ? (
              <div className="small text-danger py-2">
                <div className="mb-2">{events.error}</div>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void events.reload()}>Retry</button>
              </div>
            ) : upcomingEvents.length === 0 ? (
              <EmptyState icon="bi-calendar" title="No upcoming events" message="Plan your week in the calendar." action={<a className="btn btn-accent btn-sm" href="/calendar">Open calendar</a>} />
            ) : upcomingEvents.map((e) => {
              const d = new Date(e.start_at);
              return (
                <a href="/calendar" key={e.id} className="event-row text-decoration-none text-reset">
                  <span className="event-date">
                    <span className="day">{d.getDate()}</span>
                    <span className="month">{MONTHS[d.getMonth()]}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="event-title d-block text-truncate">{e.title}</span>
                    <span className="event-meta d-block">
                      {e.all_day ? 'All Day' : `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${e.end_at ? ` – ${new Date(e.end_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                    </span>
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick actions / Recent activity */}
      <div className="row g-3">
        <div className="col-12 col-xl-7">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-lightning-charge-fill text-warning" />Quick Actions</h3>
            </div>
            <div className="row g-2">
              {quickActions.map((a) => (
                <div className="col-6 col-sm-4 col-md" key={a.href}>
                  <a href={a.href} className={`quick-action-btn ${a.className} text-decoration-none`}>
                    <i className={`bi ${a.icon}`} />
                    <span>{a.label}</span>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="col-12 col-xl-5">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-activity text-primary" />Recent Activity</h3>
              <a className="dash-link" href="/reports">View all →</a>
            </div>
            {activity.loading ? <LoadingSkeleton rows={4} /> : activity.items.length === 0 ? (
              <EmptyState icon="bi-clock-history" title="No activity yet" message="Your changes will be recorded here." />
            ) : activity.items.slice(0, 4).map((a) => {
              const style = activityVisual(a.entity_type, a.action);
              return (
                <div className="activity-row" key={a.id}>
                  <i className={`bi ${style.icon} ${style.className} mt-1`} />
                  <div className="flex-grow-1 min-w-0">
                    <div className="small text-truncate fw-medium">{formatActivityText(a)}</div>
                  </div>
                  <span className="notif-time">{timeAgo(a.created_at)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <RestDaysModal open={restModalOpen} onClose={() => setRestModalOpen(false)} />
      <SmartDayPlannerModal
        open={plannerModalOpen}
        onClose={() => setPlannerModalOpen(false)}
        tasks={tasks.items}
        events={events.items}
        onApplied={() => void Promise.all([tasks.reload(), events.reload(), summary.reload()])}
        onOpenRestModal={() => setRestModalOpen(true)}
      />
    </div>
  );
}
