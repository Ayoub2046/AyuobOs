import type { Priority, Task } from '../../types';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';
import UserAvatar from '../ui/UserAvatar';
import { useAuth } from '../../hooks/useAuth';

const priorityPillClass: Record<Priority, string> = {
  Low: 'filter-chip-low',
  Medium: 'filter-chip-medium',
  High: 'filter-chip-high',
  Critical: 'filter-chip-critical',
};

function categoryVisual(category: string): { icon: string; iconBg: string; pillBg: string; pillColor: string } {
  const c = (category || '').toLowerCase();
  if (c.includes('edu') || c.includes('acad') || c.includes('learn')) {
    return { icon: 'bi-mortarboard-fill', iconBg: 'bg-primary-subtle text-primary', pillBg: 'rgba(37, 99, 235, 0.12)', pillColor: '#1d4ed8' };
  }
  if (c.includes('research') || c.includes('paper')) {
    return { icon: 'bi-file-earmark-text-fill', iconBg: 'bg-success-subtle text-success', pillBg: 'rgba(22, 163, 74, 0.12)', pillColor: '#15803d' };
  }
  if (c.includes('ai') || c.includes('ml') || c.includes('tts')) {
    return { icon: 'bi-cpu-fill', iconBg: 'bg-info-subtle text-info', pillBg: 'rgba(14, 165, 233, 0.12)', pillColor: '#0369a1' };
  }
  if (c.includes('design') || c.includes('ui')) {
    return { icon: 'bi-palette-fill', iconBg: 'bg-warning-subtle text-warning', pillBg: 'rgba(245, 158, 11, 0.14)', pillColor: '#b45309' };
  }
  if (c.includes('busi')) {
    return { icon: 'bi-briefcase-fill', iconBg: 'bg-secondary-subtle text-secondary', pillBg: 'rgba(124, 58, 237, 0.12)', pillColor: '#6d28d9' };
  }
  if (c.includes('test') || c.includes('bug')) {
    return { icon: 'bi-bug-fill', iconBg: 'bg-danger-subtle text-danger', pillBg: 'rgba(239, 68, 68, 0.12)', pillColor: '#b91c1c' };
  }
  if (c.includes('dev') || c.includes('code')) {
    return { icon: 'bi-code-slash', iconBg: 'bg-primary-subtle text-primary', pillBg: 'rgba(59, 130, 246, 0.12)', pillColor: '#1d4ed8' };
  }
  return { icon: 'bi-check2-square', iconBg: 'bg-secondary-subtle text-secondary', pillBg: 'rgba(100, 116, 139, 0.12)', pillColor: '#475569' };
}

function taskProgress(task: Task): number | null {
  if (task.status === 'Completed') return null;
  if (task.subtasks && task.subtasks.length > 0) {
    const done = task.subtasks.filter((s) => s.completed).length;
    return Math.round((done / task.subtasks.length) * 100);
  }
  if (task.estimated_minutes > 0 && task.actual_minutes > 0) {
    return Math.min(100, Math.round((task.actual_minutes / task.estimated_minutes) * 100));
  }
  if (task.status === 'Review') return 80;
  if (task.status === 'In Progress') return 55;
  return null;
}

interface TaskCardProps {
  task: Task;
  projectName?: string;
  draggable?: boolean;
  compact?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (taskId: string) => void;
  onChanged?: () => void;
}

export default function TaskCard({
  task,
  projectName,
  draggable = false,
  compact = false,
  selectable = false,
  selected = false,
  onToggleSelect,
  onChanged,
}: TaskCardProps) {
  const toast = useToast();
  const { profile } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const overdue = Boolean(task.due_date && task.due_date < today && task.status !== 'Completed' && task.status !== 'Cancelled');
  const visual = categoryVisual(task.category);
  const progress = taskProgress(task);
  const isCompleted = task.status === 'Completed';

  async function toggleComplete() {
    try {
      if (isCompleted) {
        await api.patch(`/api/tasks/${task.id}`, { status: 'To Do' });
        toast.info('Task reopened', task.title);
      } else {
        await api.patch(`/api/tasks/${task.id}/complete`, {});
        toast.success('Task completed', task.title);
      }
      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      onChanged?.();
    } catch (err) {
      toast.error('Could not update task', err instanceof Error ? err.message : undefined);
    }
  }

  return (
    <div
      className={`task-card-v2 ${draggable ? '' : 'cursor-default'} ${selected ? 'selectable-card-selected' : ''}`}
      draggable={draggable}
      onDragStart={(e) => {
        if (draggable) {
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
          e.currentTarget.classList.add('dragging');
        }
      }}
      onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}
    >
      <div className="d-flex align-items-start gap-2">
        {selectable && onToggleSelect && (
          <input
            type="checkbox"
            className="form-check-input mt-1 flex-shrink-0"
            checked={selected}
            aria-label={`Select ${task.title}`}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggleSelect(task.id)}
          />
        )}
        <span className={`task-card-ico ${visual.iconBg}`} aria-hidden="true">
          <i className={`bi ${visual.icon}`} />
        </span>
        <div className="flex-grow-1 min-w-0">
          <a
            href={`/tasks/${task.id}`}
            className={`small fw-semibold text-decoration-none d-block ${isCompleted ? 'text-decoration-line-through text-muted-ayuob' : 'text-reset'}`}
            style={{ lineHeight: 1.35 }}
          >
            {task.title}
          </a>
          {projectName && (
            <div className="text-muted-ayuob text-truncate mt-1" style={{ fontSize: '0.68rem' }}>
              <i className="bi bi-folder2 me-1" />{projectName}
            </div>
          )}
        </div>
        <a href={`/tasks/${task.id}`} className="text-muted-ayuob px-1" aria-label={`Open ${task.title}`} title="Task details">
          <i className="bi bi-three-dots-vertical" style={{ fontSize: '0.8rem' }} />
        </a>
      </div>

      {/* Priority & Category Pills */}
      <div className="d-flex flex-wrap align-items-center gap-1 mt-2">
        <span className={`badge rounded-pill border fw-semibold ${priorityPillClass[task.priority] ?? ''}`} style={{ fontSize: '0.65rem' }}>
          {task.priority}
        </span>
        <span className="badge rounded-pill fw-semibold" style={{ background: visual.pillBg, color: visual.pillColor, fontSize: '0.65rem' }}>
          {task.category}
        </span>
        {!compact && (
          <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.65rem' }}>
            {task.status}
          </span>
        )}
      </div>

      {/* Progress bar for In Progress / Review */}
      {progress !== null && (
        <div className="d-flex align-items-center gap-2 mt-2">
          <div className="progress flex-grow-1" style={{ height: 5 }}>
            <div
              className="progress-bar"
              style={{
                width: `${progress}%`,
                backgroundColor: task.status === 'Review' ? '#22c55e' : '#0ea5e9',
              }}
            />
          </div>
          <span className="text-muted-ayuob fw-semibold" style={{ fontSize: '0.66rem' }}>{progress}%</span>
        </div>
      )}

      {/* Tags in list/expanded view */}
      {!compact && task.tags && task.tags.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mt-2">
          {task.tags.slice(0, 5).map((tag) => (
            <span key={tag} className="badge bg-body-tertiary text-muted-ayuob border border-ayuob" style={{ fontSize: '0.65rem' }}>#{tag}</span>
          ))}
        </div>
      )}

      {/* Footer row */}
      <div className="d-flex align-items-center justify-content-between gap-2 mt-2 pt-2 border-top border-ayuob">
        <span className={`small ${overdue ? 'text-danger fw-semibold' : 'text-muted-ayuob'}`} style={{ fontSize: '0.7rem' }}>
          <i className="bi bi-calendar3 me-1" />
          {task.due_date ? new Date(`${task.due_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date'}
        </span>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn p-0 border-0 d-inline-flex align-items-center justify-content-center"
            onClick={() => void toggleComplete()}
            aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
            title={isCompleted ? 'Reopen task' : 'Mark completed'}
          >
            {isCompleted
              ? <i className="bi bi-check-circle-fill text-success" style={{ fontSize: '1.1rem' }} />
              : <i className="bi bi-check-circle text-muted-ayuob" style={{ fontSize: '0.95rem' }} />}
          </button>
          {!isCompleted && (
            <span style={{ width: 22, height: 22, display: 'inline-flex' }}>
              <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="avatar w-100 h-100" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
