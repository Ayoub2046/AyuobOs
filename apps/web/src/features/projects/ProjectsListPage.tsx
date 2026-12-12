import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ProjectsPage from './ProjectsPage';

export default function ProjectsListPage() {
  return (
    <ProtectedRoute>
      <AppShell title="Projects" subtitle="Plan, track and deliver your work" breadcrumbs={['Projects']}
        actions={<a className="btn btn-accent btn-sm" href="/projects/new"><i className="bi bi-plus-lg me-1" />New project</a>}>
        <ProjectsPage />
      </AppShell>
    </ProtectedRoute>
  );
}
