import { useEffect, useMemo, useState } from 'react';
import { useApiList, useMutation } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Project, Task, TaskStatus } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import KanbanBoard from '../../components/tasks/KanbanBoard';
import TaskCard from '../../components/tasks/TaskCard';
import TaskForm from './TaskForm';
import { useToast } from '../../components/ui/Toast';

export default function TasksPage() {
  const tasks = useApiList<Task>('/api/tasks', { page_size: 300, sort: 'created_at', dir: 'desc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [projectId, setProjectId] = useState('');
  const [view, setView] = useState<'kanban' | 'list' | 'today'>('kanban');
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const mutation = useMutation();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setCreateOpen(true);
    const p = params.get('project');
    if (p) setProjectId(p);
  }, []);

  const visible = useMemo(() => tasks.items.filter((t) => {
    const q = search.trim().toLowerCase();
    return (!q || t.title.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q))
      && (!status || t.status === status)
      && (!priority || t.priority === priority)
      && (!projectId || t.project_id === projectId);
  }), [tasks.items, search, status, priority, projectId]);

  const projectNames = useMemo(() => Object.fromEntries(projects.items.map((p) => [p.id, p.name])), [projects.items]);
  const todayTasks = useMemo(() => visible.filter((t) => t.due_date === today || t.start_date === today), [visible, today]);

  async function move(id: string, next: TaskStatus) {
    await mutation.run(() => api.patch(`/api/tasks/${id}`, { status: next }), () => { toast.success('Task moved', next); void tasks.reload(); });
  }

  async function create(values: Record<string, unknown>) {
    try {
      setBusy(true); setFormError(null);
      await api.post('/api/tasks', values);
      toast.success('Task created');
      setCreateOpen(false); await tasks.reload();
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Could not create task'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <div className="card-ayuob p-3 mb-3">
        <div className="row g-2">
          <div className="col-md-4"><input type="search" className="form-control form-control-sm" placeholder="Search tasks…" aria-label="Search tasks" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="col-6 col-md-2"><select className="form-select form-select-sm" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="col-6 col-md-2"><select className="form-select form-select-sm" aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="">All priorities</option>{['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="col-6 col-md-2"><select className="form-select form-select-sm" aria-label="Filter by project" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">All projects</option>{projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="col-6 col-md-2"><div className="btn-group w-100" role="group" aria-label="Task view">
            {(['kanban', 'list', 'today'] as const).map((v) => <button key={v} type="button" className={`btn btn-sm text-capitalize ${view === v ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setView(v)}>{v}</button>)}
          </div></div>
        </div>
      </div>

      <ErrorBanner error={tasks.error || mutation.error} onRetry={() => void tasks.reload()} />
      {tasks.loading || projects.loading ? <LoadingSkeleton cards={4} /> : visible.length === 0 ? (
        <EmptyState icon="bi-check2-square" title={tasks.items.length === 0 ? 'No tasks yet' : 'No matching tasks'} message={tasks.items.length === 0 ? 'Create a task to plan your day.' : 'Adjust your filters to see more tasks.'} action={tasks.items.length === 0 ? <button className="btn btn-accent" onClick={() => setCreateOpen(true)}>Create task</button> : undefined} />
      ) : view === 'kanban' ? (
        <KanbanBoard tasks={visible} projectNames={projectNames} onMove={move} />
      ) : view === 'today' ? (
        <div className="card-ayuob"><div className="card-header">Today's checklist <span className="small text-muted-ayuob fw-normal">· {todayTasks.filter((t) => t.status === 'Completed').length}/{todayTasks.length} done</span></div><div className="card-body">
          {todayTasks.length === 0 ? <EmptyState icon="bi-calendar-check" title="Nothing due today" message="Set a due date on a task to add it to today's checklist." /> : todayTasks.map((t) => <TaskCard key={t.id} task={t} projectName={projectNames[t.project_id ?? '']} onChanged={() => void tasks.reload()} />)}
        </div></div>
      ) : (
        <div className="card-ayuob"><div className="card-body">{visible.map((t) => <TaskCard key={t.id} task={t} projectName={projectNames[t.project_id ?? '']} onChanged={() => void tasks.reload()} />)}</div></div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create task" size="lg">
        <TaskForm projects={projects.items} defaultProject={projectId} busy={busy} error={formError} submitLabel="Create task" onSubmit={create} onCancel={() => setCreateOpen(false)} />
      </Modal>
    </>
  );
}
