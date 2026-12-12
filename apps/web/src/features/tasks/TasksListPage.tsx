import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import TasksPage, { type TaskView } from './TasksPage';

const viewMeta: { key: TaskView; label: string; icon: string }[] = [
  { key: 'kanban', label: 'Kanban', icon: 'bi-kanban' },
  { key: 'list', label: 'List', icon: 'bi-list-ul' },
  { key: 'calendar', label: 'Calendar', icon: 'bi-calendar3' },
  { key: 'timeline', label: 'Timeline', icon: 'bi-calendar3-week' },
];

export default function TasksListPage() {
  const [view, setView] = useState<TaskView>('kanban');
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <ProtectedRoute>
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
              className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1"
              onClick={() => setCreateOpen(true)}
            >
              <i className="bi bi-plus-lg" />
              <span>New Task</span>
            </button>
          </div>
        </div>

        <TasksPage
          view={view}
          setView={setView}
          createOpen={createOpen}
          setCreateOpen={setCreateOpen}
        />
      </AppShell>
    </ProtectedRoute>
  );
}
