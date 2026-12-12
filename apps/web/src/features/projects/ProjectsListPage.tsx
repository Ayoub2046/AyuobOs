import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ProjectsPage from './ProjectsPage';

type View = 'grid' | 'list' | 'kanban' | 'timeline';
const views: View[] = ['grid', 'list', 'kanban', 'timeline'];

export default function ProjectsListPage() {
  const [view, setView] = useState<View>('grid');

  return (
    <ProtectedRoute>
      <AppShell title="Projects" subtitle="Plan, track and deliver your work" breadcrumbs={['Projects']}>
        <div className="d-flex flex-column flex-sm-row gap-2 mb-3">
          <a className="btn btn-accent" href="/projects/new"><i className="bi bi-plus-lg me-1" />New project</a>

          <div className="btn-group btn-group-sm" role="group" aria-label="Projects view">
            {views.map((v) => (
              <button key={v} type="button"
                className={`btn ${view === v ? 'btn-primary-ayuob active' : 'btn-outline-secondary'} text-capitalize`}
                onClick={() => setView(v)}>{v}</button>
            ))}
          </div>
        </div>

        <ProjectsPage view={view} setView={setView} />
      </AppShell>
    </ProtectedRoute>
  );
}
