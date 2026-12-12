import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { ActivityLog, Project, ProjectMilestone, ProjectStatus, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import ProgressBar from '../../components/ui/ProgressBar';
import Modal from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import ProjectForm from './ProjectForm';
import TaskCard from '../../components/tasks/TaskCard';

type Tab = 'overview' | 'tasks' | 'milestones' | 'progress' | 'activity' | 'resources' | 'technologies' | 'notes' | 'settings';
const tabs: { key: Tab; label: string; icon: string }[] = [
  { key: 'overview', label: 'Overview', icon: 'bi-grid' },
  { key: 'tasks', label: 'Tasks', icon: 'bi-check2-square' },
  { key: 'milestones', label: 'Milestones', icon: 'bi-flag' },
  { key: 'progress', label: 'Progress', icon: 'bi-bar-chart' },
  { key: 'activity', label: 'Activity', icon: 'bi-clock-history' },
  { key: 'resources', label: 'Links & GitHub', icon: 'bi-link-45deg' },
  { key: 'technologies', label: 'Technologies', icon: 'bi-code-slash' },
  { key: 'notes', label: 'Notes', icon: 'bi-sticky' },
  { key: 'settings', label: 'Settings', icon: 'bi-gear' },
];

// Status color mapping for pill tabs
const statusColorMap: Record<ProjectStatus, string> = {
  Idea: 'secondary',
  Planning: 'primary',
  'In Progress': 'success',
  'On Hold': 'info',
  'In Review': 'warning',
  Completed: 'danger',
  Archived: 'secondary',
};

export default function ProjectDetailPage({ id }: { id: string }) {
  return (
    <ProtectedRoute>
      <ProjectDetailPageContent id={id} />
    </ProtectedRoute>
  );
}

function ProjectDetailPageContent({ id }: { id: string }) {
  const project = useApiData<Project>(`/api/projects/${id}`);
  const milestones = useApiList<ProjectMilestone>('/api/milestones', { project_id: id, page_size: 100, sort: 'due_date', dir: 'asc' }, [id]);
  const tasks = useApiList<Task>('/api/tasks', { project_id: id, page_size: 100 }, [id]);
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 30 });
  const [tab, setTab] = useState<Tab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [manualProgress, setManualProgress] = useState<number | ''>('');
  const [github, setGithub] = useState<Record<string, unknown> | null>(null);
  const [githubChecked, setGithubChecked] = useState(false);
  const toast = useToast();

  const p = project.data;
  const repoMatch = p?.repository_url?.match(/github\.com\/([^/]+)\/([^/#?]+)/);

  // Team members from project (placeholder - would come from API in full implementation)
  const teamMembers = p?.team_members ?? [];

  function checkGithub() {
    if (githubChecked || !repoMatch) return;
    setGithubChecked(true);
    void api.get<Record<string, unknown>>(`/api/github/repo/${repoMatch[1]}/${repoMatch[2].replace(/\.git$/, '')}`)
      .then(setGithub).catch(() => setGithub(null));
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!milestoneTitle.trim()) return;
    setBusy(true);
    try {
      await api.post('/api/milestones', { project_id: id, title: milestoneTitle.trim() });
      setMilestoneTitle(''); toast.success('Milestone added');
      await milestones.reload(); await project.reload();
    } catch (err) { toast.error('Could not add milestone', err instanceof Error ? err.message : undefined); }
    finally { setBusy(false); }
  }

  async function toggleMilestone(m: ProjectMilestone) {
    try {
      await api.patch(`/api/milestones/${m.id}`, { completed: !m.completed });
      await milestones.reload(); await project.reload();
    } catch (err) { toast.error('Could not update milestone', err instanceof Error ? err.message : undefined); }
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setBusy(true);
    try {
      await api.post('/api/tasks', { title: taskTitle.trim(), project_id: id });
      setTaskTitle(''); toast.success('Task added');
      await tasks.reload(); await project.reload();
    } catch (err) { toast.error('Could not add task', err instanceof Error ? err.message : undefined); }
    finally { setBusy(false); }
  }

  async function saveEdit(values: Record<string, unknown>) {
    setBusy(true); setFormError(null);
    try {
      await api.patch(`/api/projects/${id}`, values);
      toast.success('Project saved'); setEditOpen(false); await project.reload();
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Could not save'); }
    finally { setBusy(false); }
  }

  async function saveProgress(e: React.FormEvent) {
    e.preventDefault();
    if (manualProgress === '') return;
    try {
      await api.patch(`/api/projects/${id}/progress`, { progress: Number(manualProgress) });
      toast.success('Manual progress saved'); await project.reload();
    } catch (err) { toast.error('Could not save progress', err instanceof Error ? err.message : undefined); }
  }

  async function duplicateProject() {
    if (!p) return;
    try {
      setBusy(true);
      const suffix = Date.now().toString(36).slice(-4);
      const copy = await api.post<Project>('/api/projects', {
        name: `${p.name} (Copy)`,
        slug: `${p.slug}-copy-${suffix}`,
        description: p.description,
        category: p.category,
        status: 'Planning',
        priority: p.priority,
        progress_mode: p.progress_mode,
        ...(p.progress_mode === 'manual' ? { progress: Number(p.progress) } : {}),
        start_date: p.start_date,
        deadline: p.deadline,
        repository_url: p.repository_url,
        deployment_url: p.deployment_url,
        documentation_url: p.documentation_url,
        technologies: p.technologies ?? [],
        notes: p.notes,
      });
      toast.success('Project duplicated', 'Tasks and milestones are not copied.');
      window.location.replace(`/projects/${copy.id}`);
    } catch (err) {
      toast.error('Could not duplicate project', err instanceof Error ? err.message : undefined);
    } finally { setBusy(false); }
  }

  return (
    <AppShell title={p?.name ?? 'Project'} subtitle={p?.category} breadcrumbs={['Projects', p?.name ?? id]}
        actions={<>
          <button className="btn btn-outline-secondary btn-sm" onClick={() => setEditOpen(true)}><i className="bi bi-pencil me-1" />Edit</button>
          <button className="btn btn-outline-primary btn-sm" title="Duplicate project" disabled={busy || !p} onClick={() => void duplicateProject()}><i className="bi bi-files me-1" />Duplicate</button>
          <ConfirmDialog title="Delete project?" message="This project and its milestones will be permanently deleted." danger confirmLabel="Delete project" onConfirm={async () => { await api.del(`/api/projects/${id}`); window.location.replace('/projects'); }} trigger={(open) => <button className="btn btn-outline-danger btn-sm" onClick={open}><i className="bi bi-trash me-1" />Delete</button>} />
        </>}>
        {project.loading ? <LoadingSkeleton rows={8} /> : project.error || !p ? <ErrorBanner error={project.error ?? 'Project not found'} onRetry={() => void project.reload()} /> : (
          <>
            <div className="card-ayuob p-3 mb-3">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                <div>
                  <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob me-2">{p.status}</span>
                  <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{p.priority}</span>
                  <div className="small text-muted-ayuob mt-2">{p.start_date ? `Started ${new Date(p.start_date).toLocaleDateString()}` : 'No start date'} · {p.deadline ? `Due ${new Date(p.deadline).toLocaleDateString()}` : 'No deadline'}</div>
                </div>
                <div style={{ minWidth: 220, flex: 1, maxWidth: 360 }}><ProgressBar value={Number(p.progress)} label="Progress" /></div>
              </div>
            </div>
            {/* Budget & time tracking summary */}
            <div className="card-ayuob p-3 mb-3 border-top border-ayuob border-start border-4">
              <div className="d-flex justify-content-between align-items-start">
                <div>
                  <h6 className="mb-2 small text-uppercase text-muted-ayuob">Budget & Time</h6>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className="d-flex align-items-center gap-1">
                        <span><i className="bi bi-calendar-event me-1" /></span>
                        <span>Total logged</span>
                      </div>
                      <div className="mt-1 small text-muted-ayuob">{p.actual_minutes ?? 0} min</div>
                    </div>
                    <div className="col-6">
                      <div className="d-flex align-items-center gap-1">
                        <span><i className="bi bi-dollar-sign me-1" /></span>
                        <span>Estimated budget</span>
                      </div>
                      <div className="mt-1 small text-muted-ayuob">${p.estimated_budget ?? 0}</div>
                    </div>
                  </div>
                </div>
                <div className="progress progress-sm mt-2" style={{ height: 4 }} aria-label="Progress"><div className="progress-bar" style={{ width: `${Number(p.progress) || 0}%` }} aria-valuenow={Number(p.progress)} aria-valuemin={0} aria-valuemax={100} /></div>
              </div>
            </div>
            <div className="d-flex flex-column flex-sm-row gap-2 mb-3">
              {tabs.map((t) => (
                <button key={t.key} type="button"
                  className={`pill-tab ${tab === t.key ? 'active' : ''} d-inline-flex align-items-center gap-1 rounded-pill py-2 px-3 text-capitalize`}
                  role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                  <i className={`bi ${t.icon} me-1 small ${statusColorMap[p?.status as ProjectStatus] || 'text-muted-ayuob'}`} />
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'overview' && (
              <div className="card-ayuob p-3 mb-3">
                <div className="card-header">Description</div>
                <div className="card-body"><p className="mb-0">{p.description || 'No description yet.'}</p></div>
                <div className="card-footer small text-muted-ayuob">
                  <div className="row g-2">
                    <div className="col-6"><span className="text-capitalize">{p.category}</span></div>
                    <div className="col-6"><strong>{tasks.items.length} tasks</strong></div>
                  </div>
                  <div className="row g-2 mt-2">
                    <div className="col-6"><strong>{milestones.items.length} milestones</strong></div>
                    <div className="col-6"><span className="text-capitalize">{p.progress_mode?.replace('_', ' ')}</span></div>
                  </div>
                  <div className="row g-2 mt-2">
                    <div className="col-6"><strong>{Number(p.progress)}%</strong></div>
                    <div className="col-6">{p.deadline ? `Due ${new Date(p.deadline).toLocaleDateString()}` : 'No deadline'}</div>
                  </div>
                </div>
                {/* Team members section */}
                {teamMembers.length ? (
                  <div className="mt-3 small text-muted-ayuob">
                    <div className="d-flex align-items-center justify-content-between">
                      <span>Team</span>
                      <span className="text-capitalize">{teamMembers.length} members</span>
                    </div>
                    {teamMembers.map((m: {name: string; email?: string}, idx: number) => (
                      <div key={idx} className="d-flex align-items-center gap-2 mt-1">
                        <span className="badge bg-body-tertiary border border-ayuob rounded-pill px-2 py-1 small">{m.name || (m.email ?? '')}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 text-caption small text-muted-ayuob">No team members assigned</div>
                )}
              </div>
            )}

            {tab === 'tasks' && (
              <div className="card-ayuob"><div className="card-header d-flex justify-content-between"><span>Project tasks</span><a className="small" href={`/tasks?project=${id}`}>Open in tasks →</a></div><div className="card-body">
                <form className="d-flex gap-2 mb-3" onSubmit={addTask}>
                  <input className="form-control form-control-sm" placeholder="New task title…" aria-label="New task title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
                  <button className="btn btn-accent btn-sm" disabled={busy}>Add task</button>
                </form>
                {tasks.loading ? <LoadingSkeleton rows={4} /> : tasks.items.length === 0 ? <EmptyState icon="bi-check2-square" title="No tasks yet" message="Add a task to this project." /> : tasks.items.map((t) => <TaskCard key={t.id} task={t} onChanged={() => { void tasks.reload(); void project.reload(); }} />)}
              </div></div>
            )}

            {tab === 'milestones' && (
              <div className="card-ayuob"><div className="card-header">Milestones</div><div className="card-body">
                <form className="d-flex gap-2 mb-3" onSubmit={addMilestone}>
                  <input className="form-control form-control-sm" placeholder="Milestone title…" aria-label="New milestone title" value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} />
                  <button className="btn btn-accent btn-sm" disabled={busy}>Add milestone</button>
                </form>
                {milestones.loading ? <LoadingSkeleton rows={3} /> : milestones.items.length === 0 ? <EmptyState icon="bi-flag" title="No milestones" message="Break this project into measurable milestones." /> : (
                  <div className="list-group list-group-flush">
                    {milestones.items.map((m) => (
                      <div className="list-group-item d-flex align-items-center gap-2 px-0 border-ayuob" key={m.id}>
                        <input className="form-check-input" type="checkbox" checked={m.completed} aria-label={`Toggle ${m.title}`} onChange={() => void toggleMilestone(m)} />
                        <span className={`flex-grow-1 small ${m.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>{m.title}</span>
                        <span className="small text-muted-ayuob">{m.due_date ? new Date(m.due_date).toLocaleDateString() : ''}</span>
                        <ConfirmDialog title="Delete milestone?" message={`Remove “${m.title}”?`} danger onConfirm={async () => { await api.del(`/api/milestones/${m.id}`); await milestones.reload(); await project.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger border-0" onClick={open} aria-label="Delete milestone"><i className="bi bi-trash" /></button>} />
                      </div>
                    ))}
                  </div>
                )}
              </div></div>
            )}

            {tab === 'progress' && (
              <div className="row g-3">
                <div className="col-md-7"><div className="card-ayuob"><div className="card-header">Progress tracking</div><div className="card-body">
                  <ProgressBar value={Number(p.progress)} label={p.name} />
                  <div className="small text-muted-ayuob mt-3">
                    <strong>Calculation method:</strong> {p.progress_mode === 'auto_tasks' ? 'Completed tasks ÷ (all tasks except cancelled) × 100, recalculated by the database when tasks change.' : p.progress_mode === 'auto_milestones' ? 'Completed milestones ÷ all milestones × 100, recalculated by the database when milestones change.' : 'Manual — only the owner-set value is used; automatic recalculation is disabled.'}
                  </div>
                </div></div></div>
                <div className="col-md-5"><div className="card-ayuob"><div className="card-header">Set manual progress</div><div className="card-body">
                  <form onSubmit={saveProgress}>
                    <label className="form-label small" htmlFor="manual-progress">Progress percentage</label>
                    <div className="input-group"><input id="manual-progress" type="number" min={0} max={100} className="form-control" value={manualProgress} onChange={(e) => setManualProgress(e.target.value === '' ? '' : Number(e.target.value))} placeholder={String(p.progress)} /><button className="btn btn-primary-ayuob" type="submit">Save & switch to manual</button></div>
                    <div className="form-text">Saving switches the project to manual mode to prevent mixed progress sources.</div>
                  </form>
                </div></div></div>
              </div>
            )}

            {tab === 'activity' && (
              <div className="card-ayuob"><div className="card-header">Activity timeline</div><div className="card-body">
                {activity.loading ? <LoadingSkeleton rows={5} /> : (() => {
                  const relevant = activity.items.filter((a) => a.entity_id === id || a.metadata?.project_id === id);
                  return relevant.length === 0 ? <EmptyState icon="bi-clock-history" title="No activity recorded" /> : (
                    <div className="timeline">{relevant.map((a) => <div className="timeline-item small" key={a.id}><span className="text-capitalize fw-semibold">{a.action} {a.entity_type}</span><div className="text-muted-ayuob">{new Date(a.created_at).toLocaleString()}</div></div>)}</div>
                  );
                })()}
              </div></div>
            )}

            {tab === 'resources' && (
              <div className="row g-3">
                <div className="col-md-6"><div className="card-ayuob"><div className="card-header">Resources & links</div><div className="card-body">
                  {[['Repository', p.repository_url], ['Deployment', p.deployment_url], ['Documentation', p.documentation_url]].map(([label, url]) => (
                    <div className="mb-2" key={label}><span className="small text-muted-ayuob">{label}</span><div>{url ? <a href={String(url)} target="_blank" rel="noreferrer noopener">{String(url)}</a> : <span className="text-muted-ayuob">Not set</span>}</div></div>
                  ))}
                </div></div></div>
                <div className="col-md-6"><div className="card-ayuob"><div className="card-header">GitHub activity <span className="small fw-normal text-muted-ayuob">· optional</span></div><div className="card-body">
                  {!repoMatch ? <EmptyState icon="bi-github" title="No linked repository" message="Add a GitHub repository URL in project settings." /> : github ? (
                    <>
                      <h6><a href={String(github.html_url)} target="_blank" rel="noreferrer noopener">{String(github.full_name)}</a></h6>
                      <p className="small text-muted-ayuob">{String(github.description ?? '')}</p>
                      <div className="small">Language: {String(github.language ?? '—')} · ★ {String(github.stars ?? 0)}</div>
                      <button className="btn btn-sm btn-outline-secondary mt-3" onClick={() => void api.get<{ message: string; date: string; author: string; html_url: string }[]>(`/api/github/repo/${repoMatch[1]}/${repoMatch[2].replace(/\.git$/, '')}/commits`).then((commits) => toast.info(`Latest commit: ${commits[0]?.message ?? 'none'}`)).catch((e) => toast.error('GitHub unavailable', e instanceof Error ? e.message : undefined))}>Load latest commits</button>
                    </>
                  ) : <EmptyState icon="bi-github" title="GitHub integration unavailable" message="Configure GITHUB_TOKEN on the API to display repository data. Project links still work." />}
                </div></div></div>
              </div>
            )}

            {tab === 'technologies' && (
              <div className="card-ayuob"><div className="card-header">Technologies</div><div className="card-body">
                {p.technologies?.length ? <div className="d-flex flex-wrap gap-2">{p.technologies.map((t) => <span className="badge bg-primary-subtle text-primary-emphasis" key={t}>{t}</span>)}</div> : <EmptyState icon="bi-code-slash" title="No technologies listed" message="Add technologies in project settings." />}
              </div></div>
            )}

            {tab === 'notes' && <div className="card-ayuob"><div className="card-header">Project notes</div><div className="card-body"><p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{p.notes || 'No notes yet.'}</p></div></div>}

            {tab === 'settings' && (
              <div className="row g-3">
                <div className="col-lg-8"><div className="card-ayuob p-4"><h5 className="mb-3">Project settings</h5><ProjectForm initial={p} busy={busy} error={formError} onSubmit={saveEdit} /></div></div>
                <div className="col-lg-4"><div className="card-ayuob p-4"><h5 className="mb-3">Danger zone</h5><p className="small text-muted-ayuob">Deleting a project removes its milestones. Tasks remain but become unassigned.</p>
                  <ConfirmDialog title="Delete project?" message="This cannot be undone." danger confirmLabel="Delete permanently" onConfirm={async () => { await api.del(`/api/projects/${id}`); window.location.replace('/projects'); }} trigger={(open) => <button className="btn btn-danger btn-sm" onClick={open}>Delete project</button>} />
                </div></div>
              </div>
            )}
          </>
        )}
        <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit project" size="lg">
          {p && <ProjectForm initial={p} busy={busy} error={formError} onSubmit={saveEdit} onCancel={() => setEditOpen(false)} />}
        </Modal>
    </AppShell>
  );
}
