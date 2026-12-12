import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import TasksPage from './TasksPage';

export default function TasksListPage() {
  return (
    <ProtectedRoute>
      <AppShell title="Tasks" subtitle="Your daily checklist and Kanban board" breadcrumbs={['Tasks']}>
        <TasksPage />
      </AppShell>
    </ProtectedRoute>
  );
}
