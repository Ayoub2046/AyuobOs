import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList, useMutation } from '../../hooks/useApi';
import { api } from '../../services/api';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { CalendarEvent, Project, Task, TaskStatus } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import KanbanBoard from '../../components/tasks/KanbanBoard';
import TaskCard from '../../components/tasks/TaskCard';
import RestDaysModal from '../../components/tasks/RestDaysModal';
import SmartDayPlannerModal from '../../components/tasks/SmartDayPlannerModal';
import {
  getNextRestDayInfo,
  getNextWorkdayIso,
  getRestDayReason,
  isRestDay,
  normalizeRestDaysConfig,
} from '../../services/restDays';
import { buildSmartDayPlan } from '../../services/smartPlanner';
import TaskForm from './TaskForm';
import { DoughnutChart, MultiLineChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';

export type TaskView = 'kanban' | 'list' | 'calendar' | 'timeline';

interface FocusStats {
  total_minutes: number;
  session_count: number;
  break_minutes: number;
}

interface TasksPageProps {
  view?: TaskView;
  setView?: (view: TaskView) => void;
  createOpen?: boolean;
  setCreateOpen?: (open: boolean) => void;
  restOpen?: boolean;
  setRestOpen?: (open: boolean) => void;
  plannerOpen?: boolean;
  setPlannerOpen?: (open: boolean) => void;
}

function dayKeys(count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (count - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}

function deadlineColor(due: string, today: string): string {
  if (due <= today) return '#ef4444';
  const diffDays = Math.ceil((Date.parse(due) - Date.parse(today)) / 864e5);
  if (diffDays <= 3) return '#2563eb';
  return '#22c55e';
}

export default function TasksPage({
  view: controlledView,
  setView: controlledSetView,
  createOpen: controlledCreateOpen,
  setCreateOpen: controlledSetCreateOpen,
  restOpen: controlledRestOpen,
  setRestOpen: controlledSetRestOpen,
  plannerOpen: controlledPlannerOpen,
  setPlannerOpen: controlledSetPlannerOpen,
}: TasksPageProps) {
  const { session, settings } = useAuth();
  const userId = session?.user?.id ?? null;
  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );
  const tasks = useApiList<Task>('/api/tasks', { page_size: 300, sort: 'created_at', dir: 'desc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const focus = useApiData<FocusStats>('/api/focus/stats');

  useEffect(() => {
    return subscribeRealtimeSync({
      userId,
      topics: ['tasks', 'focus', 'projects', 'all'],
      tables: ['tasks', 'focus_sessions'],
      onEvent: (_src, topic) => {
        if (topic === 'tasks' || topic === 'all') void tasks.silentReload();
        if (topic === 'focus' || topic === 'all') void focus.silentReload();
        if (topic === 'projects' || topic === 'all') void projects.silentReload();
      },
      debounceMs: 220,
      pollIntervalMs: 25_000,
    });
  }, [userId, tasks.silentReload, focus.silentReload, projects.silentReload]);

  const [calMonth, setCalMonth] = useState(() => new Date());
  const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = useMemo(() => localKey(new Date()), []);
  const [selectedDay, setSelectedDay] = useState(today);

  const calQuery = useMemo(() => ({
    from: new Date(calMonth.getFullYear(), calMonth.getMonth(), 1).toISOString(),
    to: new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1).toISOString(),
    page_size: 150,
    sort: 'start_at',
    dir: 'asc',
  }), [calMonth]);
  const events = useApiList<CalendarEvent>('/api/calendar', calQuery);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [projectId, setProjectId] = useState('');
  const [internalView, setInternalView] = useState<TaskView>('kanban');
  const [internalCreateOpen, setInternalCreateOpen] = useState(false);
  const [internalRestOpen, setInternalRestOpen] = useState(false);
  const [internalPlannerOpen, setInternalPlannerOpen] = useState(false);
  const [shiftingRest, setShiftingRest] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState<TaskStatus>('To Do');
  const [statRange, setStatRange] = useState<7 | 30 | 90>(7);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const mutation = useMutation();
  const toast = useToast();

  const view = controlledView ?? internalView;
  const setView = controlledSetView ?? setInternalView;
  const createOpen = controlledCreateOpen ?? internalCreateOpen;
  const setCreateOpen = controlledSetCreateOpen ?? setInternalCreateOpen;
  const restOpen = controlledRestOpen ?? internalRestOpen;
  const setRestOpen = controlledSetRestOpen ?? setInternalRestOpen;
  const plannerOpen = controlledPlannerOpen ?? internalPlannerOpen;
  const setPlannerOpen = controlledSetPlannerOpen ?? setInternalPlannerOpen;

  const todayIsRest = useMemo(() => isRestDay(today, restConfig), [today, restConfig]);
  const todayRestReason = useMemo(() => getRestDayReason(today, restConfig), [today, restConfig]);
  const nextRestInfo = useMemo(() => getNextRestDayInfo(today, restConfig), [today, restConfig]);
  const nextWorkday = useMemo(() => getNextWorkdayIso(today, restConfig, true), [today, restConfig]);
  const smartPreview = useMemo(
    () => buildSmartDayPlan(tasks.items, events.items, today, Number(settings?.daily_goal_minutes) || 180, 9, restConfig),
    [tasks.items, events.items, today, settings?.daily_goal_minutes, restConfig],
  );

  async function shiftTodayDueTasksToNextWorkday() {
    const dueToday = tasks.items.filter(
      (t) => t.due_date && t.due_date.slice(0, 10) === today && !['Completed', 'Cancelled'].includes(t.status),
    );
    if (dueToday.length === 0) {
      toast.info('No open tasks due today');
      return;
    }
    try {
      setShiftingRest(true);
      await Promise.all(dueToday.map((t) => api.patch(`/api/tasks/${t.id}`, { due_date: nextWorkday })));
      toast.success(`Moved ${dueToday.length} task${dueToday.length === 1 ? '' : 's'} to ${nextWorkday}`, 'Enjoy your Rest & Recharge Day!');
      await tasks.silentReload();
    } catch (err) {
      toast.error('Could not move tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setShiftingRest(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setCreateOpen(true);
    const p = params.get('project');
    if (p) setProjectId(p);
  }, [setCreateOpen]);

  const visible = useMemo(() => tasks.items.filter((t) => {
    const q = search.trim().toLowerCase();
    return (!q || t.title.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
      && (!status || t.status === status)
      && (!priority || t.priority === priority)
      && (!projectId || t.project_id === projectId);
  }), [tasks.items, search, status, priority, projectId]);

  const visibleIds = useMemo(() => visible.map((t) => t.id), [visible]);
  const selection = useMultiSelect(visibleIds);

  async function deleteSelectedTasks() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('tasks', selection.selectedIds);
      selection.clear();
      toast.success(
        `Moved ${res.deleted} task${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await tasks.silentReload();
    } catch (err) {
      toast.error('Could not delete selected tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const projectNames = useMemo(
    () => Object.fromEntries(projects.items.map((p) => [p.id, p.name])),
    [projects.items],
  );

  const metrics = useMemo(() => {
    const total = tasks.items.length;
    const completed = tasks.items.filter((t) => t.status === 'Completed').length;
    const inProgress = tasks.items.filter((t) => ['In Progress', 'Review'].includes(t.status)).length;
    const overdue = tasks.items.filter((t) => t.due_date && t.due_date < today && !['Completed', 'Cancelled'].includes(t.status)).length;

    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const twoWeeksAgo = new Date(Date.now() - 14 * 864e5).toISOString();
    const addedWeek = tasks.items.filter((t) => t.created_at >= weekAgo).length;
    const completedThisWeek = tasks.items.filter((t) => t.completed_at && t.completed_at >= weekAgo).length;
    const completedPrevWeek = tasks.items.filter((t) => t.completed_at && t.completed_at >= twoWeeksAgo && t.completed_at < weekAgo).length;
    const rate = total ? Math.round((completed / total) * 100) : 0;
    const inProgPct = total ? Math.round((inProgress / total) * 100) : 0;

    return { total, completed, inProgress, overdue, addedWeek, completedThisWeek, completedPrevWeek, rate, inProgPct };
  }, [tasks.items, today]);

  const chartData = useMemo(() => {
    const keys = dayKeys(statRange);
    const step = statRange === 7 ? 1 : statRange === 30 ? 5 : 15;
    const sampled = keys.filter((_, idx) => idx % step === 0 || idx === keys.length - 1);
    const labels = sampled.map((k) =>
      new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, {
        weekday: statRange === 7 ? 'short' : undefined,
        month: statRange > 7 ? 'short' : undefined,
        day: statRange > 7 ? 'numeric' : undefined,
        timeZone: 'UTC',
      }),
    );

    const completedSeries = sampled.map((k, idx) => {
      const prev = idx === 0 ? k : sampled[idx - 1];
      return tasks.items.filter((t) => {
        const d = t.completed_at?.slice(0, 10);
        return d && (statRange === 7 ? d === k : d >= prev && d <= k);
      }).length;
    });
    const createdSeries = sampled.map((k, idx) => {
      const prev = idx === 0 ? k : sampled[idx - 1];
      return tasks.items.filter((t) => {
        const d = t.created_at?.slice(0, 10);
        return d && (statRange === 7 ? d === k : d >= prev && d <= k);
      }).length;
    });
    const overdueSeries = sampled.map((k) =>
      tasks.items.filter((t) => t.due_date && t.due_date <= k && !['Completed', 'Cancelled'].includes(t.status)).length,
    );

    return { labels, completedSeries, createdSeries, overdueSeries };
  }, [tasks.items, statRange]);

  const upcomingDeadlines = useMemo(
    () => tasks.items
      .filter((t) => t.due_date && !['Completed', 'Cancelled'].includes(t.status))
      .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
      .slice(0, 5),
    [tasks.items],
  );

  // Mini calendar grid cells
  const miniCells = useMemo(() => {
    const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [calMonth]);

  const eventsByDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of events.items) {
      const key = localKey(new Date(ev.start_at));
      (map[key] ??= []).push(ev);
    }
    return map;
  }, [events.items]);

  const tasksByDue = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const t of visible) {
      if (!t.due_date) continue;
      (map[t.due_date] ??= []).push(t);
    }
    return map;
  }, [visible]);

  const selectedEvents = useMemo(
    () => (eventsByDay[selectedDay] ?? []).slice().sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [eventsByDay, selectedDay],
  );

  function openNewWithStatus(s: TaskStatus = 'To Do') {
    setDefaultStatus(s);
    setFormError(null);
    setCreateOpen(true);
  }

  async function move(id: string, next: TaskStatus) {
    await mutation.run(() => api.patch(`/api/tasks/${id}`, { status: next }), () => {
      toast.success('Task moved', next);
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      void tasks.silentReload();
    });
  }

  async function create(values: Record<string, unknown>) {
    try {
      setBusy(true);
      setFormError(null);
      await api.post('/api/tasks', values);
      toast.success('Task created');
      setCreateOpen(false);
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      await tasks.silentReload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create task');
    } finally {
      setBusy(false);
    }
  }

  const focusHours = (Math.round(((focus.data?.total_minutes ?? 0) / 60) * 10) / 10).toFixed(1);
  const weekDelta = metrics.completedThisWeek - metrics.completedPrevWeek;
  const hasFilters = Boolean(search || status || priority || projectId);

  return (
    <>
      {/* 4 Pastel KPI Stat Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="blue"
            icon="bi-clipboard2-fill"
            value={tasks.loading ? '…' : metrics.total}
            label="Total Tasks"
            badge={`↑ +${metrics.addedWeek}`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="green"
            icon="bi-check-lg"
            value={tasks.loading ? '…' : metrics.completed}
            label="Completed"
            badge={`↑ +${metrics.completedThisWeek}`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="amber"
            icon="bi-clock-fill"
            value={tasks.loading ? '…' : metrics.inProgress}
            label="In Progress"
            badge={`${metrics.inProgPct}%`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="red"
            icon="bi-exclamation-lg"
            value={tasks.loading ? '…' : metrics.overdue}
            label="Overdue"
            badge={metrics.overdue > 0 ? 'Needs focus' : 'On track'}
          />
        </div>
      </div>

      {/* Rest & Recharge Day Active Banner */}
      {todayIsRest && (
        <div className="rest-day-banner mb-3">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <span className="rest-day-banner-ico" aria-hidden="true">
              <i className="bi bi-moon-stars-fill" />
            </span>
            <div className="min-w-0">
              <div className="fw-bold small">Rest &amp; Recharge Day — {todayRestReason}</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                Streaks are protected and missing-work push reminders are paused.
                {smartPreview.todayDueTasks.length > 0
                  ? ` You have ${smartPreview.todayDueTasks.length} task${smartPreview.todayDueTasks.length === 1 ? '' : 's'} due today — shift them cleanly to ${nextWorkday}.`
                  : ' Zero tasks due today — recharge guilt-free!'}
              </div>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2 flex-shrink-0">
            {smartPreview.todayDueTasks.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-accent rounded-pill px-3 fw-bold"
                disabled={shiftingRest}
                onClick={() => void shiftTodayDueTasksToNextWorkday()}
              >
                <i className="bi bi-fast-forward-fill me-1" />
                {shiftingRest ? 'Moving…' : `Move Today → ${nextWorkday.slice(5)}`}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold"
              onClick={() => setRestOpen(true)}
            >
              Manage Rest Days
            </button>
          </div>
        </div>
      )}

      {/* Smart Day Readiness & Burnout Guard Bar */}
      {!tasks.loading && tasks.items.length > 0 && (
        <div className="smart-command-strip mb-3">
          <div className="d-flex flex-wrap align-items-center gap-2 min-w-0">
            <span className="badge rounded-pill fw-bold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.68rem' }}>
              <i className="bi bi-lightning-charge-fill me-1" />SMART PLANNER
            </span>
            {smartPreview.mit ? (
              <span className="small text-truncate" style={{ maxWidth: 420 }}>
                <strong>#1 Focus:</strong> {smartPreview.mit.task.title}{' '}
                <span className="text-muted-ayuob">({smartPreview.mit.estimatedMinutes}m)</span>
              </span>
            ) : (
              <span className="small text-success fw-semibold">All tasks complete!</span>
            )}
            {nextRestInfo && !todayIsRest && (
              <span className="badge rounded-pill d-none d-lg-inline-flex align-items-center gap-1" style={{ background: 'rgba(99, 102, 241, 0.14)', color: '#4f46e5', fontSize: '0.68rem' }}>
                <i className="bi bi-moon-stars-fill" />
                Next Rest: {nextRestInfo.label}
              </span>
            )}
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
            {smartPreview.overdueTasks.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger rounded-pill px-3 py-1 fw-semibold"
                style={{ fontSize: '0.73rem' }}
                onClick={() => setPlannerOpen(true)}
              >
                <i className="bi bi-arrow-repeat me-1" />
                Rescue {smartPreview.overdueTasks.length} Overdue
              </button>
            )}
            {smartPreview.mit && (
              <a
                href={`/focus?task=${smartPreview.mit.task.id}`}
                className="btn btn-sm btn-outline-secondary rounded-pill px-3 py-1 fw-semibold text-decoration-none"
                style={{ fontSize: '0.73rem' }}
              >
                <i className="bi bi-stopwatch me-1" />Focus #1
              </a>
            )}
            <button
              type="button"
              className="btn btn-sm btn-accent rounded-pill px-3 py-1 fw-bold"
              style={{ fontSize: '0.73rem' }}
              onClick={() => setPlannerOpen(true)}
            >
              <i className="bi bi-calendar2-check-fill me-1" />Auto-Plan Day
            </button>
          </div>
        </div>
      )}

      {/* Main 2-column Workspace */}
      <div className="row g-3 align-items-start">
        {/* Left Main Area */}
        <div className="col-12 col-xl-9">
          {/* Compact Filter Strip */}
          <div className="dash-card py-2 px-3 mb-3">
            <div className="row g-2 align-items-center">
              <div className="col-12 col-md-4">
                <div className="input-group input-group-sm">
                  <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob"><i className="bi bi-search" /></span>
                  <input
                    type="search"
                    className="form-control border-start-0"
                    placeholder="Filter tasks…"
                    aria-label="Search tasks"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="col-4 col-md-2">
                <select className="form-select form-select-sm" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All statuses</option>
                  {['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-4 col-md-2">
                <select className="form-select form-select-sm" aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="">All priorities</option>
                  {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-4 col-md-3">
                <select className="form-select form-select-sm" aria-label="Filter by project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">All projects</option>
                  {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="col-12 col-md-1 text-md-end">
                {hasFilters && (
                  <button
                    type="button"
                    className="btn btn-link btn-sm text-decoration-none p-0 text-muted-ayuob"
                    onClick={() => { setSearch(''); setStatus(''); setPriority(''); setProjectId(''); }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <ErrorBanner error={tasks.error || mutation.error} onRetry={() => void tasks.reload()} />

          {!tasks.loading && !projects.loading && visible.length > 0 && view !== 'calendar' && (
            <BulkSelectBar
              totalVisible={visible.length}
              selection={selection}
              itemLabel="tasks"
              busy={bulkBusy}
              onDeleteSelected={deleteSelectedTasks}
              className="mb-3"
            />
          )}

          {tasks.loading || projects.loading ? (
            <LoadingSkeleton cards={4} />
          ) : visible.length === 0 ? (
            <div className="dash-card mb-3">
              <EmptyState
                icon="bi-check2-square"
                title={tasks.items.length === 0 ? 'No tasks yet' : 'No matching tasks'}
                message={tasks.items.length === 0 ? 'Create a task to plan your day.' : 'Adjust your filters to see more tasks.'}
                action={tasks.items.length === 0
                  ? <button className="btn btn-accent" onClick={() => openNewWithStatus('To Do')}>Create task</button>
                  : <button className="btn btn-outline-secondary btn-sm" onClick={() => { setSearch(''); setStatus(''); setPriority(''); setProjectId(''); }}>Reset filters</button>}
              />
            </div>
          ) : view === 'kanban' ? (
            <div className="mb-3">
              <KanbanBoard
                tasks={visible}
                projectNames={projectNames}
                selectedIds={selection.selectedSet}
                onToggleSelect={selection.toggle}
                onMove={move}
                onChanged={() => void tasks.silentReload()}
                onAddTask={(colStatus) => openNewWithStatus(colStatus)}
                onViewCompleted={() => { setStatus('Completed'); setView('list'); }}
              />
            </div>
          ) : view === 'list' ? (
            <div className="dash-card mb-3">
              <div className="dash-card-head">
                <h3 className="dash-card-title"><i className="bi bi-list-ul text-primary" />All Tasks ({visible.length})</h3>
              </div>
              <div className="row g-2">
                {visible.map((t) => (
                  <div className="col-12 col-md-6" key={t.id}>
                    <TaskCard
                      task={t}
                      projectName={projectNames[t.project_id ?? '']}
                      selectable
                      selected={selection.isSelected(t.id)}
                      onToggleSelect={selection.toggle}
                      onChanged={() => void tasks.silentReload()}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : view === 'calendar' ? (
            <div className="dash-card mb-3">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-calendar3 text-primary" />
                  {calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </h3>
                <div className="d-flex gap-1">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))} aria-label="Previous month">
                    <i className="bi bi-chevron-left" />
                  </button>
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCalMonth(new Date())}>Today</button>
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))} aria-label="Next month">
                    <i className="bi bi-chevron-right" />
                  </button>
                </div>
              </div>
              <div className="calendar-grid mb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="small text-muted-ayuob text-center fw-semibold py-1">{d}</div>
                ))}
              </div>
              <div className="calendar-grid">
                {miniCells.map((d) => {
                  const key = d.toISOString().slice(0, 10);
                  const dayTasks = tasksByDue[key] ?? [];
                  const muted = d.getMonth() !== calMonth.getMonth();
                  return (
                    <div key={key} className={`calendar-cell ${muted ? 'muted' : ''} ${key === today ? 'today' : ''}`}>
                      <div className="calendar-day-num">{d.getDate()}</div>
                      {dayTasks.slice(0, 3).map((t) => (
                        <a key={t.id} href={`/tasks/${t.id}`} className="calendar-event-chip text-decoration-none" title={t.title}>
                          {t.title}
                        </a>
                      ))}
                      {dayTasks.length > 3 && <span className="small text-muted-ayuob">+{dayTasks.length - 3} more</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="dash-card mb-3">
              <div className="dash-card-head">
                <h3 className="dash-card-title"><i className="bi bi-calendar3-week text-primary" />Task Timeline</h3>
              </div>
              <div className="timeline">
                {[...visible].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')).map((t) => (
                  <div className="timeline-item d-flex align-items-start gap-2" key={t.id}>
                    <input
                      type="checkbox"
                      className="form-check-input mt-1 flex-shrink-0"
                      checked={selection.isSelected(t.id)}
                      onChange={() => selection.toggle(t.id)}
                      aria-label={`Select ${t.title}`}
                    />
                    <div>
                      <a href={`/tasks/${t.id}`} className="fw-semibold small text-decoration-none">{t.title}</a>
                      <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                        {t.status} · {t.priority} · {t.due_date ? `Due ${new Date(`${t.due_date}T00:00:00`).toLocaleDateString()}` : 'No due date'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Statistics & Deadlines */}
          <div className="row g-3">
            <div className="col-12 col-lg-7">
              <div className="dash-card">
                <div className="dash-card-head">
                  <h3 className="dash-card-title">
                    <i className="bi bi-bar-chart-fill text-primary" />
                    Task Statistics
                  </h3>
                  <div className="btn-group btn-group-sm" role="group" aria-label="Task chart range">
                    {([7, 30, 90] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={`btn ${statRange === r ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`}
                        onClick={() => setStatRange(r)}
                      >
                        {r}D
                      </button>
                    ))}
                  </div>
                </div>
                <MultiLineChart
                  labels={chartData.labels}
                  series={[
                    { label: 'Completed', values: chartData.completedSeries, color: '#22c55e', fill: true },
                    { label: 'Created', values: chartData.createdSeries, color: '#2563eb', fill: false },
                    { label: 'Overdue', values: chartData.overdueSeries, color: '#ef4444', fill: false },
                  ]}
                  height={200}
                />
              </div>
            </div>

            <div className="col-12 col-lg-5">
              <div className="dash-card">
                <div className="dash-card-head">
                  <h3 className="dash-card-title">
                    <i className="bi bi-alarm text-primary" />
                    Upcoming Deadlines
                  </h3>
                  <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setView('list')}>
                    View all →
                  </button>
                </div>
                {upcomingDeadlines.length === 0 ? (
                  <EmptyState icon="bi-calendar-check" title="No pending deadlines" message="Tasks with due dates appear here." />
                ) : (
                  upcomingDeadlines.map((t) => {
                    const due = t.due_date!;
                    const dot = deadlineColor(due, today);
                    const label = due === today
                      ? 'Today'
                      : due < today
                        ? 'Overdue'
                        : new Date(`${due}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                    return (
                      <a href={`/tasks/${t.id}`} className="activity-row align-items-center text-decoration-none text-reset" key={t.id}>
                        <span className="status-dot" style={{ background: dot, width: 8, height: 8 }} />
                        <div className="flex-grow-1 min-w-0">
                          <div className="small fw-medium text-truncate">{t.title}</div>
                        </div>
                        <span className="notif-time" style={due <= today ? { color: '#ef4444', fontWeight: 600 } : undefined}>
                          {label}
                        </span>
                      </a>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="col-12 col-xl-3">
          {/* Mini Calendar + Today's Events */}
          <div className="dash-card mb-3">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title"><i className="bi bi-calendar3 text-primary" />Calendar</h3>
              <a className="dash-link" href="/calendar">View all →</a>
            </div>

            <div className="d-flex align-items-center justify-content-between mb-2">
              <button
                type="button"
                className="btn btn-sm border-0 text-muted-ayuob p-1"
                aria-label="Previous month"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
              >
                <i className="bi bi-chevron-left" />
              </button>
              <strong className="small">{calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
              <button
                type="button"
                className="btn btn-sm border-0 text-muted-ayuob p-1"
                aria-label="Next month"
                onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
              >
                <i className="bi bi-chevron-right" />
              </button>
            </div>

            <div className="mini-cal-grid mb-3">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="mini-cal-dow">{d}</div>
              ))}
              {miniCells.map((d) => {
                const key = localKey(d);
                const muted = d.getMonth() !== calMonth.getMonth();
                const isToday = key === today;
                const isSel = key === selectedDay && !isToday;
                const hasEv = Boolean(eventsByDay[key]?.length || tasksByDue[key]?.length);
                const rest = isRestDay(key, restConfig);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDay(key)}
                    title={rest ? `${key} · ${getRestDayReason(key, restConfig)}` : key}
                    className={`mini-cal-day ${muted ? 'muted' : ''} ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''} ${hasEv ? 'has-event' : ''} ${rest ? 'is-rest-day' : ''}`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>

            <div className="border-top border-ayuob pt-2">
              {isRestDay(selectedDay, restConfig) && (
                <div
                  className="rounded-3 px-2 py-1 mb-2 d-flex align-items-center gap-1 fw-semibold"
                  style={{ background: 'rgba(99, 102, 241, 0.14)', color: '#4f46e5', fontSize: '0.7rem' }}
                >
                  <i className="bi bi-moon-stars-fill" />
                  <span>{getRestDayReason(selectedDay, restConfig)}</span>
                </div>
              )}
              <div className="small fw-bold mb-2">
                {selectedDay === today ? "Today's Events" : `Events · ${new Date(`${selectedDay}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
              </div>
              {selectedEvents.length === 0 ? (
                <div className="text-muted-ayuob" style={{ fontSize: '0.73rem' }}>No calendar events on this day.</div>
              ) : (
                selectedEvents.slice(0, 4).map((ev) => (
                  <a href="/calendar" key={ev.id} className="d-flex align-items-center gap-2 py-1 text-decoration-none text-reset" style={{ fontSize: '0.75rem' }}>
                    <span className="status-dot" style={{ background: ev.color || '#22c55e' }} />
                    <span className="text-muted-ayuob text-nowrap">
                      {ev.all_day ? 'All Day' : new Date(ev.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="text-truncate fw-medium">{ev.title}</span>
                  </a>
                ))
              )}
            </div>
          </div>

          {/* Productivity Card */}
          <div className="dash-card mb-3">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title"><i className="bi bi-bar-chart-fill text-primary" />Productivity</h3>
              <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>This Week</span>
            </div>
            <div className="d-flex align-items-center gap-3">
              <div style={{ width: 112, flexShrink: 0 }}>
                <DoughnutChart
                  labels={['Done', 'Remaining']}
                  values={[metrics.rate, Math.max(0, 100 - metrics.rate)]}
                  colors={['#84e61f', 'rgba(100,116,139,0.14)']}
                  showLegend={false}
                  cutout="76%"
                  borderRadius={8}
                  centerLabel={`${metrics.rate}%`}
                  centerSub="Done"
                  height={112}
                />
              </div>
              <div className="min-w-0">
                <div className={`small fw-bold ${weekDelta >= 0 ? 'text-success' : 'text-danger'}`}>
                  {weekDelta >= 0 ? `+${weekDelta} ↑` : `${weekDelta} ↓`}
                </div>
                <div className="text-muted-ayuob mb-2" style={{ fontSize: '0.72rem' }}>vs last week</div>
                <div className="fw-bold" style={{ fontSize: '1.1rem', lineHeight: 1.1 }}>{focusHours}h</div>
                <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>Total Focus Time</div>
              </div>
            </div>
          </div>

          {/* Stay Focused Promo Card */}
          <div className="promo-dark-card">
            <svg className="promo-art" viewBox="0 0 110 100" aria-hidden="true">
              <path d="M18 100 L54 42 L78 72 L94 52 L110 100 Z" fill="#1e40af" opacity="0.45" />
              <path d="M40 100 L76 34 L110 100 Z" fill="#0ea5e9" opacity="0.35" />
              <path d="M76 20 L76 36 M76 20 L88 24 L76 28" stroke="#ef4444" strokeWidth="2.5" fill="#ef4444" />
            </svg>
            <div className="position-relative" style={{ zIndex: 1 }}>
              <span className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2" style={{ width: 32, height: 32, background: 'rgba(255,255,255,0.12)' }}>
                <i className="bi bi-bullseye text-danger" />
              </span>
              <h4 className="fw-bold mb-1" style={{ fontSize: '1.05rem', color: '#fff' }}>Stay Focused!</h4>
              <p className="promo-sub mb-3">You&apos;re doing great. Keep going!</p>
              <a href="/focus" className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold">
                Start Focus Session →
              </a>
            </div>
          </div>
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create task" size="lg">
        <TaskForm
          key={defaultStatus}
          projects={projects.items}
          defaultProject={projectId}
          defaultStatus={defaultStatus}
          busy={busy}
          error={formError}
          submitLabel="Create task"
          onSubmit={create}
          onCancel={() => setCreateOpen(false)}
        />
      </Modal>

      <RestDaysModal open={restOpen} onClose={() => setRestOpen(false)} />
      <SmartDayPlannerModal
        open={plannerOpen}
        onClose={() => setPlannerOpen(false)}
        tasks={tasks.items}
        events={events.items}
        onApplied={() => void Promise.all([tasks.silentReload(), events.silentReload()])}
        onOpenRestModal={() => setRestOpen(true)}
      />
    </>
  );
}
