import { useState } from 'react';
import type { Task, TaskStatus } from '../../types';
import TaskCard from './TaskCard';

const columns: TaskStatus[] = ['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'];

interface KanbanBoardProps {
  tasks: Task[];
  projectNames?: Record<string, string>;
  onMove: (taskId: string, status: TaskStatus) => Promise<void>;
}

export default function KanbanBoard({ tasks, projectNames, onMove }: KanbanBoardProps) {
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
    <div className="kanban-board" aria-label="Task Kanban board">
      {columns.map((status) => {
        const columnTasks = tasks.filter((t) => t.status === status);
        return (
          <div
            key={status}
            className={`kanban-column ${dragOver === status ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(status); }}
            onDragLeave={() => setDragOver((s) => (s === status ? null : s))}
            onDrop={(e) => void drop(e, status)}
          >
            <div className="kanban-column-title"><span>{status}</span><span className="badge bg-body-tertiary text-muted-ayuob">{columnTasks.length}</span></div>
            {columnTasks.length === 0 ? (
              <div className="text-muted-ayuob small text-center py-3" style={{ fontSize: '0.75rem' }}>Drop tasks here</div>
            ) : columnTasks.map((task) => (
              <TaskCard key={task.id} task={task} draggable compact projectName={task.project_id ? projectNames?.[task.project_id] : undefined} />
            ))}
          </div>
        );
      })}
      {moving && <div className="visually-hidden" role="status">Moving task…</div>}
    </div>
  );
}
