import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ProjectForm from './ProjectForm';
import { api } from '../../services/api';
import type { Project } from '../../types';
import { useToast } from '../../components/ui/Toast';

export default function ProjectNewPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function submit(values: Record<string, unknown>) {
    try {
      setBusy(true); setError(null);
      const project = await api.post<Project>('/api/projects', values);
      toast.success('Project created', project.name);
      window.location.replace(`/projects/${project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create project');
    } finally { setBusy(false); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="New project" subtitle="Add a project to your workspace" breadcrumbs={['Projects', 'New']}>
        <div className="card-ayuob p-4" style={{ maxWidth: 1000 }}>
          <ProjectForm busy={busy} error={error} submitLabel="Create project" onSubmit={submit} onCancel={() => window.location.href = '/projects'} />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
