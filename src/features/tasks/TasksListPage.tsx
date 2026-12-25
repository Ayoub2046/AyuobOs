import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ImportButton from '../../components/import/ImportButton';
import { downloadExcelTemplate } from '../import/excelUtils';
import { useAuth } from '../../hooks/useAuth';
import { resolveLearningTrack } from '../learning/learningTracks';
import { useToast } from '../../components/ui/Toast';
import { formatWeeklyRestSummary, isRestDay, localIsoDate, normalizeRestDaysConfig } from '../../services/restDays';
import TasksPage, { type TaskView } from './TasksPage';

const viewMeta: { key: TaskView; label: string; icon: string }[] = [
  { key: 'kanban', label: 'Kanban', icon: 'bi-kanban' },
  { key: 'list', label: 'List', icon: 'bi-list-ul' },
  { key: 'calendar', label: 'Calendar', icon: 'bi-calendar3' },
  { key: 'timeline', label: 'Timeline', icon: 'bi-calendar3-week' },
];

export default function TasksListPage() {
  return (
    <ProtectedRoute>
      <TasksListPageContent />
    </ProtectedRoute>
  );
}

function TasksListPageContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const toast = useToast();
  const [view, setView] = useState<TaskView>('kanban');
  const [createOpen, setCreateOpen] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );
  const todayIso = useMemo(() => localIsoDate(), []);
  const todayIsRest = useMemo(() => isRestDay(todayIso, restConfig), [todayIso, restConfig]);
  const restLabel = todayIsRest
    ? 'Rest Day Today'
    : restConfig.weekly_days.length || restConfig.custom_dates.length
      ? `Rest: ${formatWeeklyRestSummary(restConfig)}`
      : 'Rest Days';

  return (
      <AppShell title="My Tasks" subtitle="Manage your daily tasks and stay productive." breadcrumbs={['Tasks']} hideHeader>
        <nav aria-label="Breadcrumb" className="subpage-crumb">
          <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <a href="/dashboard">Dashboard</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <span className="fw-semibold text-reset">Tasks</span>
        </nav>

        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-green rounded-circle" aria-hidden="true">
              <i className="bi bi-check-lg" />
            </span>
            <div>
              <h1 className="page-title fw-bold">My Tasks</h1>
              <p className="page-subtitle mb-0">Manage your daily tasks and stay productive.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="view-switcher" role="group" aria-label="Tasks view">
              {viewMeta.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  className={`view-switcher-btn ${view === v.key ? 'active' : ''}`}
                  onClick={() => setView(v.key)}
                >
                  <i className={`bi ${v.icon}`} />
                  <span>{v.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              style={{
                background: 'linear-gradient(135deg, #07172d, #0f2c59)',
                color: '#97f827',
                border: '1px solid rgba(151, 248, 39, 0.45)',
              }}
              onClick={() => setPlannerOpen(true)}
              title="Auto-plan your day, check workload capacity, timeblock Calendar & rescue overdue tasks"
            >
              <i className="bi bi-lightning-charge-fill" />
              <span>Smart Plan</span>
            </button>
            <button
              type="button"
              className="btn rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              style={{
                background: todayIsRest ? '#6366f1' : 'rgba(99, 102, 241, 0.12)',
                color: todayIsRest ? '#ffffff' : '#4f46e5',
                border: '1px solid rgba(99, 102, 241, 0.35)',
              }}
              onClick={() => setRestOpen(true)}
              title="Configure weekly & custom Rest Days (streaks protected, reminders paused)"
            >
              <i className="bi bi-moon-stars-fill" />
              <span>{restLabel}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              onClick={() => {
                void downloadExcelTemplate('tasks', track).then(
                  () => toast.success('Tasks Excel template downloaded', 'Includes today’s sample tasks, reminders, subtasks & instructions.'),
                  (err) => toast.error('Could not download template', err instanceof Error ? err.message : undefined),
                );
              }}
            >
              <i className="bi bi-file-earmark-arrow-down-fill text-success" />
              <span>Template</span>
            </button>
            <ImportButton entity="tasks" label="Import Tasks" onImported={() => setRefreshKey((k) => k + 1)} />
            <a
              href="/tasks/new"
              className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none"
            >
              <i className="bi bi-plus-lg" />
              <span>New Task</span>
            </a>
          </div>
        </div>

        <TasksPage
          key={refreshKey}
          view={view}
          setView={setView}
          createOpen={createOpen}
          setCreateOpen={setCreateOpen}
          restOpen={restOpen}
          setRestOpen={setRestOpen}
          plannerOpen={plannerOpen}
          setPlannerOpen={setPlannerOpen}
        />
      </AppShell>
  );
}
