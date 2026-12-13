import { useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { ActivityLog, Project, Subtask, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import EmptyState from '../../components/ui/EmptyState';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import TaskForm from './TaskForm';

export default function TaskDetailPage({ id }: { id: string }) {
  return (
    <ProtectedRoute>
      <TaskDetailPageContent id={id} />
    </ProtectedRoute>
  );
}

function TaskDetailPageContent({ id }: { id: string }) {
  const task = useApiData<Task>(`/api/tasks/${id}`);
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const subtasks = useApiList<Subtask>(`/api/tasks/${id}/subtasks`, undefined, [id]);
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 100 });
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const toast = useToast();

  const currentTags = tags.length ? tags : task.data?.tags ?? [];

  async function refreshTags() {
    try { setTags(await api.get<string[]>(`/api/tasks/${id}/tags`)); } catch { /* ignore */ }
  }
  useEffect(() => { if (task.data && !tags.length) void refreshTags(); }, [task.data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleSubtask(s: Subtask) {
    try { await api.patch(`/api/subtasks/${s.id}`, { completed: !s.completed }); await subtasks.reload(); }
    catch (err) { toast.error('Could not update subtask', err instanceof Error ? err.message : undefined); }
  }
  async function addSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    try { await api.post(`/api/tasks/${id}/subtasks`, { title: subtaskTitle.trim() }); setSubtaskTitle(''); await subtasks.reload(); toast.success('Subtask added'); }
    catch (err) { toast.error('Could not add subtask', err instanceof Error ? err.message : undefined); }
  }
  async function saveTags(e: React.FormEvent) {
    e.preventDefault();
    const all = [...new Set([...currentTags, ...tagInput.split(',').map((t) => t.trim()).filter(Boolean)])];
    try { await api.put(`/api/tasks/${id}/tags`, { tags: all }); setTags(all); setTagInput(''); toast.success('Tags saved'); }
    catch (err) { toast.error('Could not save tags', err instanceof Error ? err.message : undefined); }
  }
  async function save(values: Record<string, unknown>) {
    setBusy(true); setFormError(null);
    try {
      await api.patch(`/api/tasks/${id}`, values);
      toast.success('Task saved'); setEditOpen(false); await task.reload();
      if ('tags' in values) await refreshTags();
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Could not save task'); }
    finally { setBusy(false); }
  }

  const history = activity.items.filter((a) => a.entity_id === id);

  return (
    <AppShell title={task.data?.title ?? 'Task'} subtitle="Task details and history" breadcrumbs={['Tasks', task.data?.title ?? id]}
        actions={<button className="btn btn-outline-secondary btn-sm" onClick={() => setEditOpen(true)}><i className="bi bi-pencil me-1" />Edit</button>}>
        {task.loading ? <LoadingSkeleton rows={8} /> : task.error || !task.data ? <ErrorBanner error={task.error ?? 'Task not found'} onRetry={() => void task.reload()} /> : (
          <div className="row g-3">
            <div className="col-lg-8">
              <div className="card-ayuob mb-3"><div className="card-header d-flex justify-content-between"><span>Overview</span>
                {task.data.status !== 'Completed' && <button className="btn btn-accent btn-sm" onClick={async () => { await api.patch(`/api/tasks/${id}/complete`, {}); await task.reload(); toast.success('Task completed'); }}><i className="bi bi-check2 me-1" />Complete</button>}
              </div><div className="card-body">
                <div className="d-flex gap-2 flex-wrap mb-3">
                  <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{task.data.status}</span>
                  <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{task.data.priority}</span>
                  <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{task.data.category}</span>
                </div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{task.data.description || 'No description.'}</p>
                <div className="row small text-muted-ayuob mt-4">
                  <div className="col-md-4">Start: {task.data.start_date ? new Date(task.data.start_date).toLocaleDateString() : '—'}</div>
                  <div className="col-md-4">Due: {task.data.due_date ? new Date(task.data.due_date).toLocaleDateString() : '—'}</div>
                  <div className="col-md-4">Time: {task.data.actual_minutes} / {task.data.estimated_minutes} min</div>
                </div>
              </div></div>

              <div className="card-ayuob mb-3"><div className="card-header">Subtasks</div><div className="card-body">
                <form className="d-flex gap-2 mb-3" onSubmit={addSubtask}><input className="form-control form-control-sm" placeholder="New subtask…" aria-label="New subtask" value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} /><button className="btn btn-accent btn-sm" disabled={busy}>Add</button></form>
                {subtasks.items.length === 0 ? <EmptyState icon="bi-list-check" title="No subtasks" /> : subtasks.items.map((s) => (
                  <div className="d-flex align-items-center gap-2 mb-2" key={s.id}>
                    <input type="checkbox" className="form-check-input" checked={s.completed} aria-label={`Toggle ${s.title}`} onChange={() => void toggleSubtask(s)} />
                    <span className={`small flex-grow-1 ${s.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>{s.title}</span>
                    <ConfirmDialog title="Delete subtask?" message={`Remove “${s.title}”?`} danger onConfirm={async () => { await api.del(`/api/subtasks/${s.id}`); await subtasks.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger border-0" onClick={open} aria-label="Delete subtask"><i className="bi bi-trash" /></button>} />
                  </div>
                ))}
              </div></div>

              <div className="card-ayuob"><div className="card-header">Task history</div><div className="card-body">
                {history.length === 0 ? <EmptyState icon="bi-clock-history" title="No history yet" message="Changes to this task will be recorded here." /> : (
                  <div className="timeline">{history.map((a) => <div className="timeline-item small" key={a.id}><span className="text-capitalize fw-semibold">{a.action} {a.entity_type}</span><div className="text-muted-ayuob">{new Date(a.created_at).toLocaleString()}</div></div>)}</div>
                )}
              </div></div>
            </div>

            <div className="col-lg-4">
              <div className="card-ayuob mb-3"><div className="card-header">Tags</div><div className="card-body">
                <div className="d-flex flex-wrap gap-1 mb-3">{currentTags.length ? currentTags.map((t) => <span className="badge bg-primary-subtle text-primary-emphasis" key={t}>#{t}</span>) : <span className="small text-muted-ayuob">No tags</span>}</div>
                <form onSubmit={saveTags} className="d-flex gap-1"><input className="form-control form-control-sm" placeholder="Add tags…" aria-label="Add tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)} /><button className="btn btn-outline-secondary btn-sm">Add</button></form>
              </div></div>
              <div className="card-ayuob"><div className="card-header">Danger zone</div><div className="card-body">
                <ConfirmDialog title="Delete task?" message="This task and its subtasks will be permanently deleted." danger confirmLabel="Delete task" onConfirm={async () => { await api.del(`/api/tasks/${id}`); window.location.replace('/tasks'); }} trigger={(open) => <button className="btn btn-outline-danger btn-sm" onClick={open}><i className="bi bi-trash me-1" />Delete task</button>} />
              </div></div>
            </div>
          </div>
        )}
        <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit task" size="lg">
          {task.data && <TaskForm projects={projects.items} initial={task.data} busy={busy} error={formError} onSubmit={save} onCancel={() => setEditOpen(false)} />}
        </Modal>
    </AppShell>
  );
}
