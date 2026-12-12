import { useMemo, useState } from 'react';
import { useApiList, useMutation } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Project, ProjectStatus } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import DataTable, { type Column } from '../../components/ui/DataTable';
import ProjectCard from '../../components/projects/ProjectCard';
import { useToast } from '../../components/ui/Toast';

type View = 'grid' | 'list' | 'kanban' | 'timeline';
const statuses: ProjectStatus[] = ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'];

interface ProjectsPageProps {
  view?: View;
  setView?: (view: View) => void;
}

export default function ProjectsPage({ view: controlledView, setView: controlledSetView }: ProjectsPageProps) {
  const { items, loading, error, reload } = useApiList<Project>('/api/projects', { page_size: 200, sort: 'updated_at', dir: 'desc' });
  const [internalView, setInternalView] = useState<View>('grid');
  // Supports both standalone use and a controlled view switcher hosted by the page.
  const view = controlledView ?? internalView;
  const setView = controlledSetView ?? setInternalView;
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [dragOver, setDragOver] = useState<ProjectStatus | null>(null);
  const mutation = useMutation();
  const toast = useToast();

  const visible = useMemo(() => items.filter((p) => {
    const q = search.trim().toLowerCase();
    return (!q || p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      && (!status || p.status === status)
      && (!priority || p.priority === priority);
  }), [items, search, status, priority]);

  async function move(id: string, next: ProjectStatus) {
    await mutation.run(() => api.patch(`/api/projects/${id}`, { status: next }), () => {
      toast.success('Project status updated', next);
      void reload();
    });
  }

  const columns: Column<Project>[] = [
    { key: 'name', header: 'Project', render: (p) => <><a className="fw-semibold" href={`/projects/${p.id}`}>{p.name}</a><div className="small text-muted-ayuob">{p.category}</div></> },
    { key: 'status', header: 'Status', render: (p) => <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{p.status}</span> },
    { key: 'priority', header: 'Priority', render: (p) => p.priority },
    { key: 'progress', header: 'Progress', render: (p) => `${Number(p.progress).toFixed(0)}%` },
    { key: 'deadline', header: 'Deadline', render: (p) => p.deadline ? new Date(p.deadline).toLocaleDateString() : '—' },
    { key: 'actions', header: '', render: (p) => <a className="btn btn-sm btn-outline-secondary" href={`/projects/${p.id}`}><i className="bi bi-arrow-right" /></a> },
  ];

  return (
    <>
      <div className="card-ayuob p-3 mb-3">
        <div className="row g-2 align-items-center">
          <div className="col-md-4">
            <input className="form-control" type="search" placeholder="Search projects…" aria-label="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="col-6 col-md-2">
            <select className="form-select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select className="form-select" aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All priorities</option>{['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-12 col-md-4 d-flex justify-content-md-end gap-1">
            {!controlledSetView && (
              <div className="btn-group" role="group" aria-label="View mode">
                {(['grid', 'list', 'kanban', 'timeline'] as View[]).map((v) => (
                  <button key={v} type="button" className={`btn btn-sm ${view === v ? 'btn-primary-ayuob' : 'btn-outline-secondary'} text-capitalize`} onClick={() => setView(v)}>{v}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ErrorBanner error={error || mutation.error} onRetry={() => void reload()} />
      {loading ? <LoadingSkeleton cards={6} /> : visible.length === 0 ? (
        <EmptyState icon="bi-kanban" title={items.length === 0 ? 'No projects yet' : 'No matching projects'} message={items.length === 0 ? 'Create a project to start tracking work.' : 'Try a different search or filter.'} action={items.length === 0 ? <a className="btn btn-accent" href="/projects/new">Create project</a> : undefined} />
      ) : view === 'grid' ? (
        <div className="row g-3">{visible.map((p) => <div className="col-12 col-md-6 col-xl-4" key={p.id}><ProjectCard project={p} onChanged={() => void reload()} /></div>)}</div>
      ) : view === 'list' ? (
        <div className="card-ayuob"><DataTable columns={columns} rows={visible} /></div>
      ) : view === 'kanban' ? (
        <div className="kanban-board" style={{ gridTemplateColumns: `repeat(${statuses.length}, minmax(240px, 1fr))` }}>
          {statuses.map((s) => (
            <div key={s} className={`kanban-column ${dragOver === s ? 'drag-over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(s); }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => { e.preventDefault(); setDragOver(null); const id = e.dataTransfer.getData('text/plain'); const project = visible.find((p) => p.id === id); if (project && project.status !== s) void move(id, s); }}>
              <div className="kanban-column-title"><span>{s}</span><span className="badge bg-body-tertiary text-muted-ayuob">{visible.filter((p) => p.status === s).length}</span></div>
              {visible.filter((p) => p.status === s).map((p) => (
                <div key={p.id} className="task-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}>
                  <a className="small fw-semibold text-decoration-none" href={`/projects/${p.id}`}>{p.name}</a>
                  <div className="small text-muted-ayuob">{p.category} · {Number(p.progress).toFixed(0)}%</div>
                  <div className="progress mt-2" style={{ height: 5 }}><div className="progress-bar" style={{ width: `${Number(p.progress) || 0}%` }} /></div>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : view === 'timeline' ? (
        <div className="card-ayuob">
          <div className="card-header">Project timeline {visible.filter((p) => p.deadline).length === 0 && <span className="small text-muted-ayuob fw-normal">· no deadlines set</span>}</div>
          <div className="card-body">
            <div className="timeline">
              {[...visible].filter((p) => p.deadline).sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')).map((p) => (
                <div className="timeline-item" key={p.id}><a href={`/projects/${p.id}`} className="fw-semibold small">{p.name}</a><div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>{p.status} · due {new Date(p.deadline!).toLocaleDateString()}</div></div>
              ))}
              {visible.filter((p) => !p.deadline).map((p) => (
                <div className="timeline-item" key={p.id}><a href={`/projects/${p.id}`} className="fw-semibold small">{p.name}</a><div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>No deadline set</div></div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
