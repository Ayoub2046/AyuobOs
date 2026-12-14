import { useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiList, useMutation } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { ActivityLog, Priority, Project, ProjectStatus } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import DataTable, { type Column } from '../../components/ui/DataTable';
import ProjectCard from '../../components/projects/ProjectCard';
import ProjectThumb from '../../components/projects/ProjectThumb';
import PastelStatCard from '../../components/ui/PastelStatCard';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { DoughnutChart, GroupedBarChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import { PROJECT_IMAGE_ACCEPT, uploadAndSaveProjectImage } from '../../services/projectImage';
import type { UniversityVideoItem } from '../../services/videoHub';

type View = 'grid' | 'list' | 'kanban' | 'timeline';
const statuses: ProjectStatus[] = ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'];
const filterStatuses: { value: string; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'On Hold', label: 'On Hold' },
  { value: 'Planning', label: 'Planning' },
  { value: 'Idea', label: 'Idea' },
  { value: 'In Review', label: 'In Review' },
];
const priorityOptions: { value: Priority | ''; label: string; chipClass?: string }[] = [
  { value: '', label: 'All' },
  { value: 'Low', label: 'Low', chipClass: 'filter-chip-low' },
  { value: 'Medium', label: 'Medium', chipClass: 'filter-chip-medium' },
  { value: 'High', label: 'High', chipClass: 'filter-chip-high' },
  { value: 'Critical', label: 'Critical', chipClass: 'filter-chip-critical' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1d ago' : `${days}d ago`;
}

function activityMeta(a: ActivityLog): { icon: string; badgeClass: string; label: string } {
  const type = (a.entity_type || 'item').toLowerCase();
  const title = typeof a.metadata?.title === 'string' && a.metadata.title.trim()
    ? a.metadata.title.trim()
    : typeof a.metadata?.name === 'string' && a.metadata.name.trim()
      ? a.metadata.name.trim()
      : null;
  const action = a.action ? `${a.action.charAt(0).toUpperCase()}${a.action.slice(1)}` : 'Updated';
  const label = title ? `${action} ${type}: ${title}` : `${action} ${type}`;

  if (a.action === 'complete' || type.includes('task')) {
    return { icon: 'bi-check-circle-fill', badgeClass: 'bg-success-subtle text-success', label };
  }
  if (type.includes('project')) {
    return { icon: 'bi-folder-fill', badgeClass: 'bg-primary-subtle text-primary', label };
  }
  if (type.includes('milestone')) {
    return { icon: 'bi-flag-fill', badgeClass: 'bg-warning-subtle text-warning', label };
  }
  return { icon: 'bi-lightning-charge-fill', badgeClass: 'bg-info-subtle text-info', label };
}

interface ProjectsPageProps {
  view?: View;
  setView?: (view: View) => void;
}

export default function ProjectsPage({ view: controlledView, setView: controlledSetView }: ProjectsPageProps) {
  const { profile } = useAuth();
  const { items, loading, error, reload } = useApiList<Project>('/api/projects', { page_size: 200, sort: 'updated_at', dir: 'desc' });
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 12 });
  const projectVideos = useApiList<UniversityVideoItem>('/api/university', { item_type: 'video', entity_type: 'project' });
  const videoCountByProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of projectVideos.items) {
      if (!v.linked_entity_id) continue;
      map.set(v.linked_entity_id, (map.get(v.linked_entity_id) ?? 0) + 1);
    }
    return map;
  }, [projectVideos.items]);
  const [internalView, setInternalView] = useState<View>('grid');
  const view = controlledView ?? internalView;
  const setView = controlledSetView ?? setInternalView;

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [dragOver, setDragOver] = useState<ProjectStatus | null>(null);
  const [uploadingProjectId, setUploadingProjectId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const listFileRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadProjectRef = useRef<Project | null>(null);
  const mutation = useMutation();
  const toast = useToast();

  function triggerListImageUpload(project: Project) {
    pendingUploadProjectRef.current = project;
    listFileRef.current?.click();
  }

  async function handleListImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pendingUploadProjectRef.current;
    pendingUploadProjectRef.current = null;
    if (!file || !target) return;
    try {
      setUploadingProjectId(target.id);
      await uploadAndSaveProjectImage(target.id, file);
      toast.success('Project image updated', target.name);
      await reload();
    } catch (err) {
      toast.error('Could not upload image', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingProjectId(null);
    }
  }

  const categories = useMemo(
    () => Array.from(new Set(items.map((p) => p.category).filter(Boolean))).sort(),
    [items],
  );

  const visible = useMemo(() => items.filter((p) => {
    const q = search.trim().toLowerCase();
    return (!q || p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      && (!status || p.status === status)
      && (!priority || p.priority === priority)
      && (!category || p.category === category);
  }), [items, search, status, priority, category]);

  const visibleIds = useMemo(() => visible.map((p) => p.id), [visible]);
  const selection = useMultiSelect(visibleIds);

  async function deleteSelectedProjects() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('projects', selection.selectedIds);
      selection.clear();
      toast.success(
        `Moved ${res.deleted} project${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await reload();
    } catch (err) {
      toast.error('Could not delete selected projects', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const metrics = useMemo(() => {
    const total = items.length;
    const active = items.filter((p) => ['In Progress', 'In Review'].includes(p.status)).length;
    const completed = items.filter((p) => p.status === 'Completed').length;
    const onHold = items.filter((p) => p.status === 'On Hold').length;
    const planning = items.filter((p) => p.status === 'Planning' || p.status === 'Idea').length;

    const thisMonthKey = new Date().toISOString().slice(0, 7);
    const addedThisMonth = items.filter((p) => p.created_at?.slice(0, 7) === thisMonthKey).length;
    const completionPct = total ? Math.round((completed / total) * 100) : 0;

    // Health breakdown (mutually exclusive across all projects)
    const today = new Date().toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    let onTrack = 0;
    let atRisk = 0;
    let delayed = 0;
    for (const p of items) {
      const done = p.status === 'Completed' || p.status === 'Archived';
      if (!done && p.deadline && p.deadline < today) delayed += 1;
      else if (p.status === 'On Hold' || (!done && p.deadline && p.deadline <= soon && Number(p.progress) < 75)) atRisk += 1;
      else onTrack += 1;
    }
    const overallProgress = total
      ? Math.round(items.reduce((sum, p) => sum + Number(p.progress || 0), 0) / total)
      : 0;

    return { total, active, completed, onHold, planning, addedThisMonth, completionPct, onTrack, atRisk, delayed, overallProgress };
  }, [items]);

  const monthlyChart = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 5 }, (_, idx) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (4 - idx), 1));
      return { key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()] };
    });
    const activeVals = months.map((m) => items.filter((p) => (p.start_date || p.created_at).slice(0, 7) === m.key && ['In Progress', 'In Review'].includes(p.status)).length);
    const completedVals = months.map((m) => items.filter((p) => (p.completed_at || p.updated_at).slice(0, 7) === m.key && p.status === 'Completed').length);
    const planningVals = months.map((m) => items.filter((p) => p.created_at.slice(0, 7) === m.key && ['Planning', 'Idea', 'On Hold'].includes(p.status)).length);
    return { labels: months.map((m) => m.label), activeVals, completedVals, planningVals };
  }, [items]);

  const recentProjectActivity = useMemo(() => {
    const projectItems = activity.items.filter((a) => ['project', 'task', 'project milestone'].includes((a.entity_type || '').toLowerCase()));
    return (projectItems.length ? projectItems : activity.items).slice(0, 4);
  }, [activity.items]);

  function resetFilters() {
    setSearch('');
    setStatus('');
    setPriority('');
    setCategory('');
  }

  async function move(id: string, next: ProjectStatus) {
    await mutation.run(() => api.patch(`/api/projects/${id}`, { status: next }), () => {
      toast.success('Project status updated', next);
      void reload();
    });
  }

  const columns: Column<Project>[] = [
    {
      key: 'select',
      header: '',
      render: (p) => (
        <input
          type="checkbox"
          className="form-check-input m-0"
          checked={selection.isSelected(p.id)}
          aria-label={`Select ${p.name}`}
          onChange={() => selection.toggle(p.id)}
        />
      ),
    },
    {
      key: 'name',
      header: 'Project',
      render: (p) => (
        <div className="d-flex align-items-center gap-2">
          <ProjectThumb project={p} size={36} radius={10} />
          <div className="min-w-0">
            <a className="fw-semibold text-decoration-none d-block text-truncate" href={`/projects/${p.id}`}>{p.name}</a>
            <div className="small text-muted-ayuob text-truncate">{p.category}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{p.status}</span>,
    },
    { key: 'priority', header: 'Priority', render: (p) => p.priority },
    { key: 'progress', header: 'Progress', render: (p) => `${Number(p.progress).toFixed(0)}%` },
    { key: 'deadline', header: 'Deadline', render: (p) => p.deadline ? new Date(p.deadline).toLocaleDateString() : '—' },
    {
      key: 'actions',
      header: '',
      render: (p) => (
        <div className="d-inline-flex align-items-center gap-1">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            title={p.project_image ? `Change photo for ${p.name}` : `Set photo for ${p.name}`}
            aria-label={`Set photo for ${p.name}`}
            disabled={uploadingProjectId === p.id}
            onClick={() => triggerListImageUpload(p)}
          >
            <i className={`bi ${uploadingProjectId === p.id ? 'bi-arrow-repeat' : 'bi-camera'}`} />
          </button>
          <a className="btn btn-sm btn-outline-secondary" href={`/projects/${p.id}`} aria-label={`Open ${p.name}`}>
            <i className="bi bi-arrow-right" />
          </a>
        </div>
      ),
    },
  ];

  const firstName = profile?.full_name?.split(' ')[0] || 'there';

  return (
    <>
      <input
        ref={listFileRef}
        type="file"
        accept={PROJECT_IMAGE_ACCEPT}
        className="d-none"
        onChange={(e) => void handleListImagePick(e)}
      />
      {/* 4 Pastel KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="blue"
            icon="bi-folder-fill"
            value={loading ? '…' : metrics.total}
            label="Total Projects"
            badge={`↑ +${metrics.addedThisMonth}`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="green"
            icon="bi-play-fill"
            value={loading ? '…' : metrics.active}
            label="Active Projects"
            badge={`${metrics.total ? Math.round((metrics.active / metrics.total) * 100) : 0}%`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="purple"
            icon="bi-check-lg"
            value={loading ? '…' : metrics.completed}
            label="Completed"
            badge={`${metrics.completionPct}%`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="amber"
            icon="bi-pause-fill"
            value={loading ? '…' : metrics.onHold}
            label="On Hold"
            badge={`${metrics.planning} planning`}
          />
        </div>
      </div>

      <ErrorBanner error={error || mutation.error} onRetry={() => void reload()} />

      {/* Main 2-column Workspace */}
      <div className="row g-3 align-items-start">
        {/* Left: Projects Grid/List/Kanban/Timeline + Bottom Stats/Activity */}
        <div className="col-12 col-xl-9">
          {!controlledSetView && (
            <div className="d-flex justify-content-end mb-3">
              <div className="view-switcher" role="group" aria-label="View mode">
                {(['grid', 'list', 'kanban', 'timeline'] as View[]).map((v) => (
                  <button key={v} type="button" className={`view-switcher-btn text-capitalize ${view === v ? 'active' : ''}`} onClick={() => setView(v)}>
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!loading && visible.length > 0 && (
            <BulkSelectBar
              totalVisible={visible.length}
              selection={selection}
              itemLabel="projects"
              busy={bulkBusy}
              onDeleteSelected={deleteSelectedProjects}
              className="mb-3"
            />
          )}

          {loading ? (
            <LoadingSkeleton cards={6} />
          ) : visible.length === 0 ? (
            <div className="dash-card mb-3">
              <EmptyState
                icon="bi-kanban"
                title={items.length === 0 ? 'No projects yet' : 'No matching projects'}
                message={items.length === 0 ? 'Create a project to start tracking work.' : 'Try clearing or adjusting your active filters.'}
                action={items.length === 0
                  ? <a className="btn btn-accent" href="/projects/new">Create project</a>
                  : <button type="button" className="btn btn-outline-secondary btn-sm" onClick={resetFilters}>Reset filters</button>}
              />
            </div>
          ) : view === 'grid' ? (
            <div className="row g-3 mb-3">
              {visible.map((p) => (
                <div className="col-12 col-md-6 col-xl-4" key={p.id}>
                  <ProjectCard
                    project={p}
                    selectable
                    selected={selection.isSelected(p.id)}
                    videoCount={videoCountByProject.get(p.id) ?? 0}
                    onToggleSelect={selection.toggle}
                    onChanged={() => void reload()}
                  />
                </div>
              ))}
            </div>
          ) : view === 'list' ? (
            <div className="dash-card p-0 overflow-hidden mb-3">
              <DataTable columns={columns} rows={visible} />
            </div>
          ) : view === 'kanban' ? (
            <div className="kanban-board mb-3" style={{ gridTemplateColumns: `repeat(${statuses.length}, minmax(240px, 1fr))` }}>
              {statuses.map((s) => (
                <div
                  key={s}
                  className={`kanban-column ${dragOver === s ? 'drag-over' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(s); }}
                  onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(null);
                    const id = e.dataTransfer.getData('text/plain');
                    const project = visible.find((p) => p.id === id);
                    if (project && project.status !== s) void move(id, s);
                  }}
                >
                  <div className="kanban-column-title">
                    <span>{s}</span>
                    <span className="badge bg-body-tertiary text-muted-ayuob">{visible.filter((p) => p.status === s).length}</span>
                  </div>
                  {visible.filter((p) => p.status === s).map((p) => (
                    <div key={p.id} className={`task-card ${selection.isSelected(p.id) ? 'selectable-card-selected' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}>
                      <div className="d-flex align-items-center gap-2">
                        <input
                          type="checkbox"
                          className="form-check-input m-0 flex-shrink-0"
                          checked={selection.isSelected(p.id)}
                          aria-label={`Select ${p.name}`}
                          onChange={() => selection.toggle(p.id)}
                        />
                        <ProjectThumb project={p} size={30} radius={8} />
                        <div className="min-w-0">
                          <a className="small fw-semibold text-decoration-none d-block text-truncate" href={`/projects/${p.id}`}>{p.name}</a>
                          <div className="small text-muted-ayuob text-truncate">{p.category} · {Number(p.progress).toFixed(0)}%</div>
                        </div>
                      </div>
                      <div className="progress mt-2" style={{ height: 5 }}>
                        <div className="progress-bar" style={{ width: `${Number(p.progress) || 0}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="dash-card mb-3">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-calendar3-week text-primary" />
                  Project Timeline
                </h3>
                {visible.filter((p) => p.deadline).length === 0 && (
                  <span className="small text-muted-ayuob">No deadlines set</span>
                )}
              </div>
              <div className="timeline">
                {[...visible].filter((p) => p.deadline).sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')).map((p) => (
                  <div className="timeline-item d-flex align-items-start gap-2" key={p.id}>
                    <input
                      type="checkbox"
                      className="form-check-input mt-1 flex-shrink-0"
                      checked={selection.isSelected(p.id)}
                      aria-label={`Select ${p.name}`}
                      onChange={() => selection.toggle(p.id)}
                    />
                    <div>
                      <a href={`/projects/${p.id}`} className="fw-semibold small">{p.name}</a>
                      <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                        {p.status} · due {new Date(p.deadline!).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                ))}
                {visible.filter((p) => !p.deadline).map((p) => (
                  <div className="timeline-item d-flex align-items-start gap-2" key={p.id}>
                    <input
                      type="checkbox"
                      className="form-check-input mt-1 flex-shrink-0"
                      checked={selection.isSelected(p.id)}
                      aria-label={`Select ${p.name}`}
                      onChange={() => selection.toggle(p.id)}
                    />
                    <div>
                      <a href={`/projects/${p.id}`} className="fw-semibold small">{p.name}</a>
                      <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>No deadline set</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Analytics & Recent Activity */}
          <div className="row g-3">
            <div className="col-12 col-lg-6">
              <div className="dash-card">
                <div className="dash-card-head">
                  <h3 className="dash-card-title">
                    <i className="bi bi-bar-chart-fill text-primary" />
                    Project Statistics
                  </h3>
                  <div className="d-flex align-items-center gap-3 small" style={{ fontSize: '0.72rem' }}>
                    <span className="d-inline-flex align-items-center gap-1"><span className="status-dot" style={{ background: '#97f827' }} />Active</span>
                    <span className="d-inline-flex align-items-center gap-1"><span className="status-dot" style={{ background: '#0c2444' }} />Completed</span>
                    <span className="d-inline-flex align-items-center gap-1"><span className="status-dot" style={{ background: '#8b5cf6' }} />Planning</span>
                  </div>
                </div>
                <GroupedBarChart
                  labels={monthlyChart.labels}
                  series={[
                    { label: 'Active', values: monthlyChart.activeVals, color: '#97f827' },
                    { label: 'Completed', values: monthlyChart.completedVals, color: '#0c2444' },
                    { label: 'Planning', values: monthlyChart.planningVals, color: '#8b5cf6' },
                  ]}
                  height={200}
                />
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <div className="dash-card">
                <div className="dash-card-head">
                  <h3 className="dash-card-title">
                    <i className="bi bi-lightning-charge-fill text-warning" />
                    Recent Activity
                  </h3>
                  <a className="dash-link" href="/reports">View All →</a>
                </div>
                {activity.loading ? (
                  <LoadingSkeleton rows={4} />
                ) : recentProjectActivity.length === 0 ? (
                  <EmptyState icon="bi-clock-history" title="No project activity yet" message="Updates to projects and milestones appear here." />
                ) : (
                  recentProjectActivity.map((a) => {
                    const meta = activityMeta(a);
                    return (
                      <div className="activity-row align-items-center" key={a.id}>
                        <span className={`notif-ico ${meta.badgeClass}`} style={{ width: 28, height: 28, fontSize: '0.8rem' }}>
                          <i className={`bi ${meta.icon}`} />
                        </span>
                        <div className="flex-grow-1 min-w-0">
                          <div className="small fw-medium text-truncate">{meta.label}</div>
                        </div>
                        <span className="notif-time">{timeAgo(a.created_at)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar: Filters + Project Health + Promo Card */}
        <div className="col-12 col-xl-3">
          <div className="dash-card mb-3">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title"><i className="bi bi-funnel text-primary" />Filters</h3>
              {(status || priority || category || search) && (
                <span className="badge rounded-pill bg-primary-subtle text-primary" style={{ fontSize: '0.68rem' }}>
                  {visible.length} shown
                </span>
              )}
            </div>

            {/* Status chips */}
            <div className="mb-3">
              <div className="small fw-semibold mb-2">Status</div>
              <div className="d-flex flex-wrap gap-1">
                {filterStatuses.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    className={`filter-chip ${status === s.value ? 'active' : ''}`}
                    onClick={() => setStatus(s.value)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Priority chips */}
            <div className="mb-3">
              <div className="small fw-semibold mb-2">Priority</div>
              <div className="d-flex flex-wrap gap-1">
                {priorityOptions.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`filter-chip ${p.chipClass ?? ''} ${priority === p.value ? 'active' : ''}`}
                    onClick={() => setPriority(p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category dropdown */}
            <div className="mb-3">
              <label className="small fw-semibold mb-1 d-block" htmlFor="project-cat-filter">Category</label>
              <select
                id="project-cat-filter"
                className="form-select form-select-sm rounded-3"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>

            {/* Search input */}
            <div className="mb-3">
              <div className="input-group input-group-sm">
                <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob"><i className="bi bi-search" /></span>
                <input
                  type="search"
                  className="form-control border-start-0"
                  placeholder="Search projects…"
                  aria-label="Search projects"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="d-flex align-items-center justify-content-between gap-2">
              <button type="button" className="btn btn-primary-ayuob btn-sm flex-grow-1 rounded-3" onClick={() => void reload()}>
                <i className="bi bi-funnel-fill me-1" />Apply Filters
              </button>
              <button type="button" className="btn btn-link btn-sm text-decoration-none text-muted-ayuob px-2" onClick={resetFilters}>
                <i className="bi bi-arrow-counterclockwise me-1" />Reset
              </button>
            </div>
          </div>

          {/* Project Health */}
          <div className="dash-card mb-3">
            <div className="dash-card-head mb-2">
              <h3 className="dash-card-title"><i className="bi bi-activity text-primary" />Project Health</h3>
            </div>
            <div className="d-flex align-items-center gap-3">
              <div style={{ width: 120, flexShrink: 0 }}>
                <DoughnutChart
                  labels={['Progress', 'Remaining']}
                  values={[metrics.overallProgress, Math.max(0, 100 - metrics.overallProgress)]}
                  colors={['#84e61f', 'rgba(100,116,139,0.14)']}
                  showLegend={false}
                  cutout="76%"
                  borderRadius={8}
                  centerLabel={`${metrics.overallProgress}%`}
                  centerSub="Overall"
                  height={120}
                />
              </div>
              <div className="flex-grow-1 small">
                <div className="d-flex align-items-center justify-content-between py-1">
                  <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#22c55e' }} />On Track</span>
                  <strong>{metrics.onTrack}</strong>
                </div>
                <div className="d-flex align-items-center justify-content-between py-1">
                  <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#f59e0b' }} />At Risk</span>
                  <strong>{metrics.atRisk}</strong>
                </div>
                <div className="d-flex align-items-center justify-content-between py-1">
                  <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#ef4444' }} />Delayed</span>
                  <strong>{metrics.delayed}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Motivational Dark Card */}
          <div className="promo-dark-card">
            <svg className="promo-art" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="24" cy="20" r="2" fill="#97f827" opacity="0.8" />
              <circle cx="72" cy="18" r="1.5" fill="#fff" opacity="0.7" />
              <circle cx="84" cy="48" r="2" fill="#38bdf8" opacity="0.7" />
              <path d="M55 18 C72 24, 78 46, 62 66 L44 48 C48 34, 52 24, 55 18 Z" fill="#38bdf8" opacity="0.28" />
              <path d="M64 14 C75 26, 76 46, 60 64 L48 52 C54 38, 59 24, 64 14 Z" fill="#97f827" opacity="0.45" />
            </svg>
            <div className="position-relative" style={{ zIndex: 1 }}>
              <h4 className="fw-bold mb-1" style={{ fontSize: '1.05rem', color: '#fff' }}>Keep going, {firstName}!</h4>
              <p className="promo-sub mb-3">You&apos;re doing great with your projects.</p>
              <a href="/analytics" className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold">
                View Analytics →
              </a>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
