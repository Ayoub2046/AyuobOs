import type { Task } from '../../types';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';

const statusColors: Record<string, string> = { 'To Do': 'secondary', 'In Progress': 'primary', Review: 'info', Completed: 'success', Cancelled: 'dark' };
const priorityColors: Record<string, string> = { Low: 'secondary', Medium: 'info', High: 'warning', Critical: 'danger' };

interface TaskCardProps {
  task: Task;
  projectName?: string;
  draggable?: boolean;
  compact?: boolean;
  onChanged?: () => void;
}

export default function TaskCard({ task, projectName, draggable = false, compact = false, onChanged }: TaskCardProps) {
  const toast = useToast();
  const overdue = Boolean(task.due_date && new Date(task.due_date) < new Date(new Date().toISOString().slice(0, 10)) && task.status !== 'Completed' && task.status !== 'Cancelled');

  async function complete() {
    try {
      await api.patch(`/api/tasks/${task.id}/complete`, {});
      toast.success('Task completed', task.title);
      onChanged?.();
    } catch (err) { toast.error('Could not complete task', err instanceof Error ? err.message : undefined); }
  }

  return (
    <div
      className={`task-card ${draggable ? '' : 'cursor-default'}`}
      draggable={draggable}
      onDragStart={(e) => { if (draggable) { e.dataTransfer.setData('text/plain', task.id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); } }}
      onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}
    >
      <div className="d-flex align-items-start gap-2">
        {task.status !== 'Completed' ? (
          <input type="checkbox" className="form-check-input mt-1 flex-shrink-0" aria-label={`Complete ${task.title}`} onChange={() => void complete()} />
        ) : <i className="bi bi-check-circle-fill text-success mt-1" />}
        <div className="flex-grow-1 min-w-0">
          <a href={`/tasks/${task.id}`} className={`small fw-semibold text-decoration-none ${task.status === 'Completed' ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>{task.title}</a>
          {!compact && projectName && <div className="small text-muted-ayuob"><i className="bi bi-kanban me-1" />{projectName}</div>}
        </div>
      </div>
      <div className="d-flex flex-wrap gap-1 mt-2">
        <span className={`badge badge-status bg-${statusColors[task.status] ?? 'secondary'}`}>{task.status}</span>
        <span className={`badge badge-status bg-${priorityColors[task.priority] ?? 'secondary'}`}>{task.priority}</span>
        {task.due_date && <span className={`badge badge-status ${overdue ? 'bg-danger' : 'bg-light text-dark'}`}><i className="bi bi-clock me-1" />{new Date(task.due_date).toLocaleDateString()}</span>}
      </div>
      {!compact && task.tags && task.tags.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mt-2">{task.tags.slice(0, 5).map((tag) => <span key={tag} className="badge bg-body-tertiary text-muted-ayuob border border-ayuob">#{tag}</span>)}</div>
      )}
    </div>
  );
}
