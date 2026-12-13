import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ImportButton from '../../components/import/ImportButton';
import ProjectsPage from './ProjectsPage';

type View = 'grid' | 'list' | 'kanban' | 'timeline';

const viewMeta: { key: View; label: string; icon: string }[] = [
  { key: 'grid', label: 'Grid', icon: 'bi-grid-fill' },
  { key: 'list', label: 'List', icon: 'bi-list-ul' },
  { key: 'kanban', label: 'Kanban', icon: 'bi-kanban' },
  { key: 'timeline', label: 'Timeline', icon: 'bi-calendar3-week' },
];

export default function ProjectsListPage() {
  const [view, setView] = useState<View>('grid');
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <ProtectedRoute>
      <AppShell title="My Projects" subtitle="Manage and track all your projects in one place." breadcrumbs={['Projects']} hideHeader>
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="subpage-crumb">
          <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <span className="fw-semibold text-reset">Projects</span>
        </nav>

        {/* Page Header */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-dark" aria-hidden="true">
              <i className="bi bi-folder-fill" />
            </span>
            <div>
              <h1 className="page-title fw-bold">My Projects</h1>
              <p className="page-subtitle mb-0">Manage and track all your projects in one place.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="view-switcher" role="group" aria-label="Projects view">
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
            <ImportButton entity="projects" label="Import" onImported={() => setRefreshKey((k) => k + 1)} />
            <a className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1" href="/projects/new">
              <i className="bi bi-plus-lg" />
              <span>New Project</span>
            </a>
          </div>
        </div>

        <ProjectsPage key={refreshKey} view={view} setView={setView} />
      </AppShell>
    </ProtectedRoute>
  );
}
