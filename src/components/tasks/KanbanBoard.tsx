import { useState } from 'react';
import type { Task, TaskStatus } from '../../types';
import TaskCard from './TaskCard';

const columns: {
  status: TaskStatus;
  colClass: string;
  dotColor: string;
  badgeBg: string;
  badgeColor: string;
}[] = [
  { status: 'To Do', colClass: 'kanban-col-todo', dotColor: '#2563eb', badgeBg: 'rgba(37, 99, 235, 0.14)', badgeColor: '#1d4ed8' },
  { status: 'In Progress', colClass: 'kanban-col-progress', dotColor: '#7c3aed', badgeBg: 'rgba(124, 58, 237, 0.14)', badgeColor: '#6d28d9' },
  { status: 'Review', colClass: 'kanban-col-review', dotColor: '#f59e0b', badgeBg: 'rgba(245, 158, 11, 0.16)', badgeColor: '#b45309' },
  { status: 'Completed', colClass: 'kanban-col-completed', dotColor: '#22c55e', badgeBg: 'rgba(34, 197, 94, 0.16)', badgeColor: '#15803d' },
];

interface KanbanBoardProps {
  tasks: Task[];
  projectNames?: Record<string, string>;
  selectedIds?: Set<string>;
  onToggleSelect?: (taskId: string) => void;
  onMove: (taskId: string, status: TaskStatus) => Promise<void>;
  onChanged?: () => void;
  onAddTask?: (status: TaskStatus) => void;
  onViewCompleted?: () => void;
}

export default function KanbanBoard({ tasks, projectNames, selectedIds, onToggleSelect, onMove, onChanged, onAddTask, onViewCompleted }: KanbanBoardProps) {
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);
  const [moving, setMoving] = useState(false);

  async function drop(e: React.DragEvent, status: TaskStatus) {
    e.preventDefault();
    setDragOver(null);
    const taskId = e.dataTransfer.getData('text/plain');
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === status || moving) return;
    setMoving(true);
    try { await onMove(taskId, status); } finally { setMoving(false); }
  }

  return (
    <div className="kanban-board-v2" aria-label="Task Kanban board">
      {columns.map((col) => {
        const columnTasks = tasks.filter((t) => t.status === col.status);
        const visibleTasks = col.status === 'Completed' ? columnTasks.slice(0, 4) : columnTasks;
        return (
          <div
            key={col.status}
            className={`kanban-col-v2 ${col.colClass} ${dragOver === col.status ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(col.status); }}
            onDragLeave={() => setDragOver((s) => (s === col.status ? null : s))}
            onDrop={(e) => void drop(e, col.status)}
          >
            <div className="kanban-col-head">
              <div className="d-flex align-items-center gap-2">
                <span className="status-dot" style={{ background: col.dotColor, width: 8, height: 8 }} />
                <span className="fw-bold small">{col.status}</span>
                <span className="kanban-count-pill" style={{ background: col.badgeBg, color: col.badgeColor }}>
                  {columnTasks.length}
                </span>
              </div>
              {onAddTask && (
                <button
                  type="button"
                  className="kanban-add-btn"
                  aria-label={`Add task to ${col.status}`}
                  title={`Add task to ${col.status}`}
                  onClick={() => onAddTask(col.status)}
                >
                  <i className="bi bi-plus-lg" />
                </button>
              )}
            </div>

            {visibleTasks.length === 0 ? (
              <div className="text-muted-ayuob small text-center py-4" style={{ fontSize: '0.75rem' }}>
                Drop tasks here
              </div>
            ) : (
              visibleTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  draggable
                  compact
                  selectable={Boolean(onToggleSelect)}
                  selected={Boolean(selectedIds?.has(task.id))}
                  onToggleSelect={onToggleSelect}
                  projectName={task.project_id ? projectNames?.[task.project_id] : undefined}
                  onChanged={onChanged}
                />
              ))
            )}

            {col.status === 'Completed' && columnTasks.length > 0 && onViewCompleted && (
              <button
                type="button"
                className="btn btn-sm w-100 fw-semibold mt-1"
                style={{ background: 'rgba(34, 197, 94, 0.16)', color: '#15803d', borderRadius: 10 }}
                onClick={onViewCompleted}
              >
                View all completed →
              </button>
            )}
          </div>
        );
      })}
      {moving && <div className="visually-hidden" role="status">Moving task…</div>}
    </div>
  );
}
