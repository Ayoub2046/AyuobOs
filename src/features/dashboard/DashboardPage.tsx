import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import Dashboard from './Dashboard';

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <AppShell title="Dashboard" subtitle="Your personal command center" breadcrumbs={['Dashboard']} hideHeader>
        <Dashboard />
      </AppShell>
    </ProtectedRoute>
  );
}
