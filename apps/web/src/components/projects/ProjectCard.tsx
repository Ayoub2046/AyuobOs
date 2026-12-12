import type { Project } from '../../types';
import ProgressBar from '../ui/ProgressBar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { api } from '../../services/api';

const statusColors: Record<string, string> = {
  Idea: 'secondary', Planning: 'info', 'In Progress': 'primary',
  'On Hold': 'warning', 'In Review': 'info', Completed: 'success', Archived: 'secondary',
};
const priorityColors: Record<string, string> = { Low: 'secondary', Medium: 'info', High: 'warning', Critical: 'danger' };

interface ProjectCardProps {
  project: Project;
  view?: 'grid' | 'list';
  onChanged?: () => void;
}

export default function ProjectCard({ project, view = 'grid', onChanged }: ProjectCardProps) {
  const toast = useToast();
  const progress = Number(project.progress) || 0;

  async function remove() {
    try {
      await api.del(`/api/projects/${project.id}`);
      toast.success('Project deleted', project.name);
      onChanged?.();
    } catch (err) { toast.error('Could not delete project', err instanceof Error ? err.message : undefined); }
  }

  if (view === 'list') {
    return (
      <tr>
        <td><a className="fw-semibold" href={`/projects/${project.id}`}>{project.name}</a><div className="small text-muted-ayuob">{project.category}</div></td>
        <td><span className={`badge badge-status bg-${statusColors[project.status] ?? 'secondary'}`}>{project.status}</span></td>
        <td><span className={`badge badge-status bg-${priorityColors[project.priority] ?? 'secondary'}`}>{project.priority}</span></td>
        <td style={{ minWidth: 140 }}><ProgressBar value={progress} showValue={false} /></td>
        <td className="small text-muted-ayuob">{project.deadline ? new Date(project.deadline).toLocaleDateString() : '—'}</td>
        <td className="text-end">
          <a className="btn btn-sm btn-outline-secondary" href={`/projects/${project.id}`} aria-label="Open project"><i className="bi bi-arrow-right" /></a>{' '}
          <ConfirmDialog title="Delete project?" message={<><strong>{project.name}</strong> and its milestones will be permanently deleted. Tasks will remain but become unassigned.</>} danger confirmLabel="Delete project" onConfirm={remove} trigger={(open) => <button className="btn btn-sm btn-outline-danger" onClick={open} aria-label="Delete project"><i className="bi bi-trash" /></button>} />
        </td>
      </tr>
    );
  }

  return (
    <div className="card-ayuob h-100 d-flex flex-column">
      <div className="card-body d-flex flex-column flex-grow-1">
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div>
            <a href={`/projects/${project.id}`} className="fw-semibold text-decoration-none">{project.name}</a>
            <div className="small text-muted-ayuob mt-1">{project.category}</div>
          </div>
          <ConfirmDialog title="Delete project?" message={<><strong>{project.name}</strong> will be permanently deleted.</>} danger confirmLabel="Delete project" onConfirm={remove} trigger={(open) => <button className="btn btn-sm btn-outline-danger border-0" onClick={open} aria-label="Delete project"><i className="bi bi-trash" /></button>} />
        </div>
        <p className="small text-muted-ayuob mt-3 mb-2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {project.description || 'No description yet.'}
        </p>
        <div className="d-flex gap-1 flex-wrap mb-3">
          <span className={`badge badge-status bg-${statusColors[project.status] ?? 'secondary'}`}>{project.status}</span>
          <span className={`badge badge-status bg-${priorityColors[project.priority] ?? 'secondary'}`}>{project.priority}</span>
        </div>
        <div className="mt-auto">
          <ProgressBar value={progress} label="Progress" />
          <div className="d-flex justify-content-between small text-muted-ayuob mt-3">
            <span><i className="bi bi-calendar-event me-1" />{project.deadline ? new Date(project.deadline).toLocaleDateString() : 'No deadline'}</span>
            <span className="text-capitalize">{project.progress_mode?.replace('_', ' ')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
