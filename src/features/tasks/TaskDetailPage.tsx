import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { useProjectImageUrl } from '../../services/projectImage';
import type { ActivityLog, Note, Priority, Project, Subtask, Task, TaskStatus } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import EmptyState from '../../components/ui/EmptyState';
import UserAvatar from '../../components/ui/UserAvatar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import TaskForm from './TaskForm';

type TaskTab = 'overview' | 'checklist' | 'attachments' | 'activity' | 'comments';

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Not set';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMonthDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatHistoryTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today, ${timeStr}`;
  return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

function getStatusStyle(status: TaskStatus): { bg: string; color: string; icon: string } {
  switch (status) {
    case 'Completed':
      return { bg: '#dcfce7', color: '#15803d', icon: 'bi-check-circle-fill' };
    case 'In Progress':
      return { bg: '#dcfce7', color: '#15803d', icon: 'bi-play-fill' };
    case 'Review':
      return { bg: '#fef3c7', color: '#b45309', icon: 'bi-eye-fill' };
    case 'Cancelled':
      return { bg: '#f1f5f9', color: '#475569', icon: 'bi-archive-fill' };
    default:
      return { bg: '#dbeafe', color: '#1d4ed8', icon: 'bi-circle-fill' };
  }
}

function getPriorityStyle(priority: Priority): { bg: string; color: string; icon: string } {
  switch (priority) {
    case 'Critical':
      return { bg: '#fee2e2', color: '#dc2626', icon: 'bi-exclamation-circle-fill' };
    case 'High':
      return { bg: '#fee2e2', color: '#dc2626', icon: 'bi-exclamation-circle-fill' };
    case 'Medium':
      return { bg: '#fef3c7', color: '#b45309', icon: 'bi-flag-fill' };
    default:
      return { bg: '#dcfce7', color: '#15803d', icon: 'bi-arrow-down-circle-fill' };
  }
}

function getCategoryIcon(category: string): string {
  const c = (category || '').toLowerCase();
  if (c.includes('research') || c.includes('lab') || c.includes('science')) return 'bi-eyedropper';
  if (c.includes('health') || c.includes('clinic') || c.includes('med')) return 'bi-heart-pulse-fill';
  if (c.includes('agri') || c.includes('crop') || c.includes('soil') || c.includes('farm')) return 'bi-tree-fill';
  if (c.includes('learn') || c.includes('study') || c.includes('academ') || c.includes('edu')) return 'bi-mortarboard-fill';
  if (c.includes('dev') || c.includes('code') || c.includes('tech')) return 'bi-code-slash';
  if (c.includes('business') || c.includes('work')) return 'bi-briefcase-fill';
  return 'bi-globe2';
}

function parseDescription(raw: string | null | undefined): {
  introLines: string[];
  numberedSteps: Array<{ num: number; text: string }>;
  footerLines: string[];
} {
  if (!raw || !raw.trim()) return { introLines: [], numberedSteps: [], footerLines: [] };
  const introLines: string[] = [];
  const numberedSteps: Array<{ num: number; text: string }> = [];
  const footerLines: string[] = [];

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const stepMatch = trimmed.match(/^(\d+)\.\s*(.+)$/);
    if (stepMatch) {
      numberedSteps.push({ num: Number(stepMatch[1]), text: stepMatch[2].trim() });
    } else if (/^(?:Reminder:|Comments\s)/i.test(trimmed)) {
      footerLines.push(trimmed);
    } else if (numberedSteps.length === 0) {
      introLines.push(trimmed);
    } else {
      footerLines.push(trimmed);
    }
  }
  return { introLines, numberedSteps, footerLines };
}

function computeTaskProgress(t: Task, subtasks: Subtask[]): number {
  if (t.status === 'Completed') return 100;
  if (subtasks.length > 0) {
    const done = subtasks.filter((s) => s.completed).length;
    return Math.round((done / subtasks.length) * 100);
  }
  if (t.status === 'Review') return 80;
  if (t.status === 'In Progress') return 50;
  return 0;
}

function computeTaskHealth(t: Task, progress: number): {
  label: string;
  headline: string;
  message: string;
  badgeBg: string;
  badgeColor: string;
  ringColor: string;
  icon: string;
} {
  if (t.status === 'Completed') {
    return {
      label: 'Completed',
      headline: 'Completed',
      message: 'Great job! This task is finished.',
      badgeBg: '#dbeafe',
      badgeColor: '#1d4ed8',
      ringColor: '#2563eb',
      icon: 'bi-patch-check-fill',
    };
  }
  if (t.status === 'Cancelled') {
    return {
      label: 'Archived',
      headline: 'Archived',
      message: 'This task is archived. Restore anytime.',
      badgeBg: '#f1f5f9',
      badgeColor: '#475569',
      ringColor: '#64748b',
      icon: 'bi-archive-fill',
    };
  }
  if (t.due_date) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(t.due_date.length === 10 ? `${t.due_date}T12:00:00` : t.due_date);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        label: 'Overdue',
        headline: 'Overdue',
        message: `Due ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'} ago. Prioritize finishing this.`,
        badgeBg: '#fee2e2',
        badgeColor: '#dc2626',
        ringColor: '#dc2626',
        icon: 'bi-exclamation-triangle-fill',
      };
    }
    if (diffDays <= 2 && progress < 70) {
      return {
        label: 'Due Soon',
        headline: 'Attention Needed',
        message: `Due ${diffDays === 0 ? 'today' : `in ${diffDays} day${diffDays === 1 ? '' : 's'}`}. Keep momentum up!`,
        badgeBg: '#fef3c7',
        badgeColor: '#b45309',
        ringColor: '#f59e0b',
        icon: 'bi-clock-history',
      };
    }
  }
  return {
    label: 'On Track',
    headline: 'On Track',
    message: progress >= 50 ? 'Great progress! Keep going.' : 'Ready to move forward steadily.',
    badgeBg: '#dcfce7',
    badgeColor: '#15803d',
    ringColor: '#16a34a',
    icon: 'bi-check-circle-fill',
  };
}

function ProgressDonut({ value, color }: { value: number; color: string }) {
  const clamped = Math.min(100, Math.max(0, value));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" className="flex-shrink-0" aria-label={`Progress ${clamped}%`}>
      <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="8" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 42 42)"
        style={{ transition: 'stroke-dashoffset 0.35s ease' }}
      />
      <text
        x="42"
        y="46"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="currentColor"
      >
        {clamped}%
      </text>
    </svg>
  );
}

export default function TaskDetailPage({ id }: { id: string }) {
  return (
    <ProtectedRoute>
      <TaskDetailPageContent id={id} />
    </ProtectedRoute>
  );
}

function TaskDetailPageContent({ id }: { id: string }) {
  const { profile } = useAuth();
  const task = useApiData<Task>(`/api/tasks/${id}`);
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const subtasks = useApiList<Subtask>(`/api/tasks/${id}/subtasks`, undefined, [id]);
  const taskNotes = useApiList<Note>('/api/notes', { task_id: id, page_size: 100 }, [id]);
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 100 });

  const [tab, setTab] = useState<TaskTab>('overview');
  const [tags, setTags] = useState<string[]>([]);
  const [tagsLoaded, setTagsLoaded] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');

  // Quick action states
  const [commentText, setCommentText] = useState('');
  const [attachTitle, setAttachTitle] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const toast = useToast();

  const t = task.data;
  const linkedProject = useMemo(
    () => (t?.project_id ? projects.items.find((p) => p.id === t.project_id) ?? null : null),
    [t?.project_id, projects.items],
  );
  const projectImgUrl = useProjectImageUrl(linkedProject?.project_image);

  const currentTags = tagsLoaded ? tags : (t?.tags ?? []);

  async function refreshTags() {
    try {
      const fresh = await api.get<string[]>(`/api/tasks/${id}/tags`);
      setTags(fresh);
      setTagsLoaded(true);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (t && !tagsLoaded) void refreshTags();
  }, [t, tagsLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSelectedProjectId(t?.project_id ?? '');
  }, [t?.project_id]);

  const parsedDesc = useMemo(() => parseDescription(t?.description), [t?.description]);
  const doneSubtasksCount = useMemo(() => subtasks.items.filter((s) => s.completed).length, [subtasks.items]);
  const progressPct = useMemo(() => (t ? computeTaskProgress(t, subtasks.items) : 0), [t, subtasks.items]);
  const health = useMemo(() => (t ? computeTaskHealth(t, progressPct) : null), [t, progressPct]);

  const comments = useMemo(
    () => taskNotes.items.filter((n) => !(n.tags ?? []).includes('task-attachment')),
    [taskNotes.items],
  );
  const attachments = useMemo(
    () => taskNotes.items.filter((n) => (n.tags ?? []).includes('task-attachment')),
    [taskNotes.items],
  );

  const history = useMemo(
    () => activity.items.filter((a) => a.entity_id === id || a.metadata?.task_id === id),
    [activity.items, id],
  );

  async function toggleSubtask(s: Subtask) {
    try {
      await api.patch(`/api/subtasks/${s.id}`, { completed: !s.completed });
      await subtasks.reload();
    } catch (err) {
      toast.error('Could not update subtask', err instanceof Error ? err.message : undefined);
    }
  }

  async function addSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    try {
      setBusy(true);
      await api.post(`/api/tasks/${id}/subtasks`, { title: subtaskTitle.trim() });
      setSubtaskTitle('');
      await subtasks.reload();
      toast.success('Subtask added');
    } catch (err) {
      toast.error('Could not add subtask', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function convertChecklistToSubtasks() {
    if (!parsedDesc.numberedSteps.length) return;
    try {
      setBusy(true);
      for (const step of parsedDesc.numberedSteps) {
        await api.post(`/api/tasks/${id}/subtasks`, { title: step.text.slice(0, 195) });
      }
      await subtasks.reload();
      toast.success(`Added ${parsedDesc.numberedSteps.length} subtasks from checklist`);
    } catch (err) {
      toast.error('Could not convert checklist', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveTags(e: React.FormEvent) {
    e.preventDefault();
    const added = tagInput.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean);
    if (!added.length) return;
    const all = [...new Set([...currentTags, ...added])];
    try {
      setBusy(true);
      await api.put(`/api/tasks/${id}/tags`, { tags: all });
      setTags(all);
      setTagsLoaded(true);
      setTagInput('');
      toast.success('Tags saved');
    } catch (err) {
      toast.error('Could not save tags', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function removeTag(tagToRemove: string) {
    const next = currentTags.filter((x) => x !== tagToRemove);
    try {
      setBusy(true);
      await api.put(`/api/tasks/${id}/tags`, { tags: next });
      setTags(next);
      setTagsLoaded(true);
      toast.success('Tag removed');
    } catch (err) {
      toast.error('Could not remove tag', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function save(values: Record<string, unknown>) {
    setBusy(true);
    setFormError(null);
    try {
      await api.patch(`/api/tasks/${id}`, values);
      toast.success('Task saved');
      setEditOpen(false);
      await task.reload();
      await activity.reload();
      if ('tags' in values) await refreshTags();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save task');
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(nextStatus: TaskStatus) {
    if (!t || t.status === nextStatus) return;
    try {
      setBusy(true);
      if (nextStatus === 'Completed') {
        await api.patch(`/api/tasks/${id}/complete`, {});
      } else {
        await api.patch(`/api/tasks/${id}`, { status: nextStatus });
      }
      toast.success('Status updated', nextStatus);
      await task.reload();
      await activity.reload();
    } catch (err) {
      toast.error('Could not update status', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function duplicateTask() {
    if (!t) return;
    try {
      setBusy(true);
      const copy = await api.post<Task>('/api/tasks', {
        title: `${t.title} (Copy)`,
        description: t.description,
        project_id: t.project_id,
        status: 'To Do',
        priority: t.priority,
        category: t.category,
        start_date: t.start_date,
        due_date: t.due_date,
        estimated_minutes: t.estimated_minutes,
        tags: currentTags,
        subtasks: subtasks.items.map((s) => ({ title: s.title })),
      });
      toast.success('Task duplicated');
      window.location.replace(`/tasks/${copy.id}`);
    } catch (err) {
      toast.error('Could not duplicate task', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim() || !t) return;
    try {
      setBusy(true);
      await api.post('/api/notes', {
        title: `Comment on ${t.title.slice(0, 60)}`,
        content: commentText.trim(),
        category: 'Personal',
        task_id: id,
        project_id: t.project_id,
        tags: ['task-comment'],
      });
      setCommentText('');
      await taskNotes.reload();
      toast.success('Comment posted');
    } catch (err) {
      toast.error('Could not post comment', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function addAttachment(e: React.FormEvent) {
    e.preventDefault();
    if (!attachTitle.trim() || !t) return;
    try {
      setBusy(true);
      await api.post('/api/notes', {
        title: attachTitle.trim(),
        content: attachUrl.trim() || attachTitle.trim(),
        category: 'Technical',
        task_id: id,
        project_id: t.project_id,
        tags: ['task-attachment'],
      });
      setAttachTitle('');
      setAttachUrl('');
      await taskNotes.reload();
      toast.success('Attachment link saved');
    } catch (err) {
      toast.error('Could not add attachment', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function linkProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      setBusy(true);
      await api.patch(`/api/tasks/${id}`, { project_id: selectedProjectId || null });
      setProjectPickerOpen(false);
      await task.reload();
      toast.success(selectedProjectId ? 'Task linked to project' : 'Project unlinked');
    } catch (err) {
      toast.error('Could not link project', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!t) return;
    try {
      setBusy(true);
      await api.post('/api/notifications', {
        type: 'task_reminder',
        title: `Reminder: ${t.title.slice(0, 160)}`,
        message: reminderMessage.trim() || (t.due_date ? `Due ${formatShortDate(t.due_date)}` : 'Follow up on this task.'),
        link: `/tasks/${id}`,
      });
      setReminderMessage('');
      setReminderOpen(false);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
      toast.success('Reminder added to Notifications');
    } catch (err) {
      toast.error('Could not set reminder', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function shareTask() {
    if (!t) return;
    const shareText = `${t.title}\nStatus: ${t.status} | Priority: ${t.priority}\n${window.location.href}`;
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success('Task link copied to clipboard');
    } catch {
      toast.info('Share link', window.location.href);
    }
  }

  const statusStyle = t ? getStatusStyle(t.status) : getStatusStyle('To Do');
  const priorityStyle = t ? getPriorityStyle(t.priority) : getPriorityStyle('Medium');
  const catIcon = getCategoryIcon(t?.category ?? 'General');

  const tabItems: Array<{ key: TaskTab; label: string; icon: string; count?: number }> = [
    { key: 'overview', label: 'Overview', icon: 'bi-house-door-fill' },
    { key: 'checklist', label: 'Checklist', icon: 'bi-check2-square', count: subtasks.items.length },
    { key: 'attachments', label: 'Attachments', icon: 'bi-paperclip', count: attachments.length },
    { key: 'activity', label: 'Activity', icon: 'bi-graph-up-arrow', count: history.length },
    { key: 'comments', label: 'Comments', icon: 'bi-chat-left-text', count: comments.length },
  ];

  return (
    <AppShell
      title={t?.title ?? 'Task Details'}
      subtitle="Task details and history"
      breadcrumbs={['Tasks', t?.title ?? id]}
      hideHeader
    >
      {/* Top Breadcrumb + Action Pills */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <nav aria-label="Breadcrumb" className="proj-detail-breadcrumb">
          <a href="/dashboard">Home</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.68rem' }} />
          <a href="/tasks">Tasks</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.68rem' }} />
          <span className="crumb-current">Task Details</span>
        </nav>

        {t && (
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span className="proj-meta-pill" style={{ background: priorityStyle.bg, color: priorityStyle.color }}>
              <i className={`bi ${priorityStyle.icon}`} />
              {t.priority}
            </span>
            <button
              type="button"
              className="proj-meta-pill border-0"
              style={{ background: statusStyle.bg, color: statusStyle.color, cursor: 'pointer' }}
              disabled={busy}
              title={t.status === 'Completed' ? 'Reopen task' : 'Mark as Completed'}
              onClick={() => void updateStatus(t.status === 'Completed' ? 'In Progress' : 'Completed')}
            >
              <i className={`bi ${statusStyle.icon}`} />
              {t.status}
            </button>
            <button type="button" className="proj-action-pill" onClick={() => setEditOpen(true)}>
              <i className="bi bi-pencil-fill" />
              <span>Edit</span>
            </button>
            <button type="button" className="proj-action-pill" disabled={busy} onClick={() => void duplicateTask()}>
              <i className="bi bi-files" />
              <span>Duplicate</span>
            </button>
            <ConfirmDialog
              title="Move task to Recycle Bin?"
              message="This task, its subtasks, and its tags will be moved to your Recycle Bin so you can restore them anytime."
              danger
              confirmLabel="Move to Recycle Bin"
              onConfirm={async () => {
                await api.del(`/api/tasks/${id}`);
                window.location.replace('/tasks');
              }}
              trigger={(open) => (
                <button type="button" className="proj-action-pill proj-action-pill-danger" onClick={open}>
                  <i className="bi bi-trash-fill" />
                  <span>Delete</span>
                </button>
              )}
            />
          </div>
        )}
      </div>

      {task.loading ? (
        <LoadingSkeleton rows={8} />
      ) : task.error || !t ? (
        <ErrorBanner error={task.error ?? 'Task not found'} onRetry={() => void task.reload()} />
      ) : (
        <>
          {/* Hero Header Row */}
          <div className="d-flex flex-wrap align-items-start gap-3 mb-4">
            <div className="d-flex flex-column align-items-start gap-2">
              <a href="/tasks" className="task-back-pill">
                <i className="bi bi-arrow-left" />
                <span>Back</span>
              </a>
              <div className="task-hero-emblem" aria-hidden="true">
                {projectImgUrl ? (
                  <img src={projectImgUrl} alt={linkedProject?.name ?? t.title} />
                ) : (
                  <i className={`bi ${catIcon}`} />
                )}
              </div>
            </div>

            <div className="flex-grow-1" style={{ minWidth: 240 }}>
              <h1
                className="fw-bold mb-2"
                style={{ fontSize: 'clamp(1.25rem, 2.2vw, 1.65rem)', lineHeight: 1.28, letterSpacing: '-0.02em' }}
              >
                {t.title}
              </h1>

              <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                {linkedProject ? (
                  <a
                    href={`/projects/${linkedProject.id}`}
                    className="proj-meta-pill text-decoration-none"
                    style={{ background: '#eff6ff', color: '#1d4ed8' }}
                  >
                    <i className="bi bi-folder-fill" />
                    {linkedProject.name}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="proj-meta-pill border-0"
                    style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-muted)', cursor: 'pointer' }}
                    onClick={() => setProjectPickerOpen((v) => !v)}
                  >
                    <i className="bi bi-folder-plus" />
                    Link Project
                  </button>
                )}

                <span className="proj-meta-pill" style={{ background: '#f3e8ff', color: '#7e22ce' }}>
                  <i className={`bi ${catIcon}`} />
                  {t.category}
                </span>

                {currentTags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="proj-meta-pill"
                    style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-text)', border: '1px solid var(--ayuob-border)' }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {/* 5-Card Horizontal KPI Strip */}
              <div className="proj-detail-kpi-grid">
                <div className="proj-detail-kpi">
                  <span className="proj-detail-kpi-ico" style={{ background: '#dbeafe', color: '#2563eb' }}>
                    <i className="bi bi-calendar3" />
                  </span>
                  <div className="min-w-0">
                    <div className="proj-detail-kpi-label">Due Date</div>
                    <div className="proj-detail-kpi-val" style={{ fontSize: '0.94rem' }}>
                      {t.due_date ? formatShortDate(t.due_date) : 'No due date'}
                    </div>
                  </div>
                </div>

                <div className="proj-detail-kpi">
                  <span className="proj-detail-kpi-ico" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                    <i className="bi bi-clock" />
                  </span>
                  <div className="min-w-0">
                    <div className="proj-detail-kpi-label">Time Estimate</div>
                    <div className="proj-detail-kpi-val" style={{ fontSize: '0.94rem' }}>
                      {t.estimated_minutes > 0 ? `~ ${t.estimated_minutes} min` : 'Not set'}
                    </div>
                  </div>
                </div>

                <div className="proj-detail-kpi">
                  <span className="proj-detail-kpi-ico" style={{ background: '#dcfce7', color: '#16a34a' }}>
                    <i className="bi bi-check-circle-fill" />
                  </span>
                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex align-items-center justify-content-between">
                      <span className="proj-detail-kpi-label">Progress</span>
                      <span className="fw-bold small">{progressPct}%</span>
                    </div>
                    <div className="proj-detail-progress-track mt-1" style={{ height: 6 }}>
                      <div className="proj-detail-progress-fill" style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>
                </div>

                <button type="button" className="proj-detail-kpi" onClick={() => setTab('checklist')}>
                  <span className="proj-detail-kpi-ico" style={{ background: '#dcfce7', color: '#15803d' }}>
                    <i className="bi bi-list-check" />
                  </span>
                  <div className="min-w-0">
                    <div className="proj-detail-kpi-label">Subtasks</div>
                    <div className="proj-detail-kpi-val" style={{ fontSize: '0.96rem' }}>
                      {doneSubtasksCount} / {subtasks.items.length}
                    </div>
                  </div>
                </button>

                <div className="proj-detail-kpi">
                  <span className="proj-detail-kpi-ico" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                    <i className="bi bi-people-fill" />
                  </span>
                  <div className="min-w-0">
                    <div className="proj-detail-kpi-label">Assigned To</div>
                    <div className="proj-detail-kpi-val" style={{ fontSize: '0.94rem' }}>
                      You
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Main Content */}
          <div className="row g-3 align-items-start">
            {/* LEFT 8 COLS */}
            <div className="col-12 col-xl-8 d-flex flex-column gap-3">
              {/* Underline Tabs */}
              <div className="dash-card p-0 overflow-hidden">
                <div className="proj-detail-tabs px-3 pt-1" role="tablist" aria-label="Task sections">
                  {tabItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.key}
                      className={`proj-detail-tab ${tab === item.key ? 'active' : ''}`}
                      onClick={() => setTab(item.key)}
                    >
                      <i className={`bi ${item.icon}`} />
                      <span>{item.label}</span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className="proj-detail-tab-count">{item.count}</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="p-3 p-md-4">
                  {/* TAB: OVERVIEW */}
                  {tab === 'overview' && (
                    <div className="row g-3 align-items-start">
                      <div className="col-12 col-lg-8">
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                          <div className="d-flex align-items-center gap-2">
                            <i className="bi bi-file-earmark-text-fill" style={{ color: '#1d4ed8', fontSize: '1.1rem' }} />
                            <h5 className="mb-0 fw-bold">Task Description</h5>
                          </div>
                          {t.status !== 'Completed' ? (
                            <button
                              type="button"
                              className="proj-soft-lime-btn"
                              disabled={busy}
                              onClick={() => void updateStatus('Completed')}
                            >
                              <i className="bi bi-check2" />
                              <span>Mark Complete</span>
                            </button>
                          ) : (
                            <span className="proj-meta-pill" style={{ background: '#dcfce7', color: '#15803d' }}>
                              <i className="bi bi-check-circle-fill" />
                              Completed
                            </span>
                          )}
                        </div>

                        {parsedDesc.introLines.length === 0 && parsedDesc.numberedSteps.length === 0 ? (
                          <p className="text-muted-ayuob small mb-0">
                            No description added yet. Click Edit to describe goals, requirements, or checklist steps.
                          </p>
                        ) : (
                          <>
                            {parsedDesc.introLines.map((line, i) => (
                              <p key={i} className="mb-2" style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>
                                {line}
                              </p>
                            ))}

                            {parsedDesc.numberedSteps.length > 0 && (
                              <div className="d-flex flex-column gap-2 mt-3">
                                {parsedDesc.numberedSteps.map((step) => (
                                  <div key={step.num} className="d-flex align-items-start gap-2">
                                    <span className="task-checklist-num">{step.num}</span>
                                    <span style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>{step.text}</span>
                                  </div>
                                ))}
                                {subtasks.items.length === 0 && (
                                  <div className="mt-2">
                                    <button
                                      type="button"
                                      className="proj-soft-lime-btn"
                                      disabled={busy}
                                      onClick={() => void convertChecklistToSubtasks()}
                                    >
                                      <i className="bi bi-magic" />
                                      <span>Convert {parsedDesc.numberedSteps.length} steps into trackable Subtasks</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {parsedDesc.footerLines.length > 0 && (
                              <div className="mt-3 pt-2 border-top border-ayuob small text-muted-ayuob">
                                {parsedDesc.footerLines.map((line, idx) => (
                                  <div key={idx}>{line}</div>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Right visual feature tile */}
                      <div className="col-12 col-lg-4">
                        <div className="task-visual-card">
                          {projectImgUrl && (
                            <>
                              <img className="task-visual-bg" src={projectImgUrl} alt={linkedProject?.name ?? t.category} />
                              <div className="task-visual-scrim" />
                            </>
                          )}
                          <div className="position-relative d-flex justify-content-between align-items-center" style={{ zIndex: 1 }}>
                            <span
                              className="badge rounded-pill"
                              style={{ background: 'rgba(255,255,255,0.16)', backdropFilter: 'blur(6px)', fontSize: '0.7rem' }}
                            >
                              {t.category}
                            </span>
                            <span style={{ color: '#97f827', fontSize: '1.3rem' }}>
                              <i className={`bi ${catIcon}`} />
                            </span>
                          </div>

                          {!projectImgUrl && (
                            <div className="position-relative text-center my-3" style={{ zIndex: 1 }}>
                              <div
                                className="d-inline-flex align-items-center justify-content-center rounded-4"
                                style={{
                                  width: 58,
                                  height: 58,
                                  background: 'rgba(255,255,255,0.12)',
                                  border: '1px solid rgba(255,255,255,0.2)',
                                  fontSize: '1.8rem',
                                  color: '#97f827',
                                }}
                              >
                                <i className={`bi ${catIcon}`} />
                              </div>
                            </div>
                          )}

                          <div className="position-relative d-flex align-items-end gap-2 mt-auto" style={{ zIndex: 1 }}>
                            <span style={{ color: '#97f827', fontSize: '1.2rem' }}>
                              <i className="bi bi-bar-chart-fill" />
                            </span>
                            <div className="min-w-0">
                              <div className="fw-bold small text-truncate">
                                {linkedProject?.name || t.category}
                              </div>
                              <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>
                                {progressPct}% complete · {t.actual_minutes}/{t.estimated_minutes || 0} min
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB: CHECKLIST */}
                  {tab === 'checklist' && (
                    <div>
                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                        <h5 className="mb-0 fw-bold">
                          Checklist &amp; Subtasks ({doneSubtasksCount}/{subtasks.items.length})
                        </h5>
                        {parsedDesc.numberedSteps.length > 0 && subtasks.items.length === 0 && (
                          <button
                            type="button"
                            className="proj-soft-lime-btn"
                            disabled={busy}
                            onClick={() => void convertChecklistToSubtasks()}
                          >
                            <i className="bi bi-magic" />
                            <span>Import from description</span>
                          </button>
                        )}
                      </div>

                      <form className="d-flex gap-2 mb-3" onSubmit={addSubtask}>
                        <input
                          className="form-control form-control-sm"
                          placeholder="Add a new subtask step…"
                          aria-label="New subtask"
                          value={subtaskTitle}
                          onChange={(e) => setSubtaskTitle(e.target.value)}
                        />
                        <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>
                          <i className="bi bi-plus-lg" />
                          <span>Add</span>
                        </button>
                      </form>

                      {subtasks.items.length === 0 ? (
                        <EmptyState
                          icon="bi-list-check"
                          title="No subtasks yet"
                          message="Break this task into smaller checkable steps above."
                        />
                      ) : (
                        <div className="d-flex flex-column gap-2">
                          {subtasks.items.map((s, idx) => (
                            <div className="task-subtask-row" key={s.id}>
                              <button
                                type="button"
                                className={`task-subtask-toggle ${s.completed ? 'is-done' : ''}`}
                                aria-label={`Toggle ${s.title}`}
                                onClick={() => void toggleSubtask(s)}
                              >
                                {s.completed && <i className="bi bi-check-lg" style={{ fontSize: '0.8rem' }} />}
                              </button>
                              <span className="small text-muted-ayuob fw-semibold">{idx + 1}.</span>
                              <span className={`small fw-medium flex-grow-1 ${s.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>
                                {s.title}
                              </span>
                              <span
                                className="badge rounded-pill"
                                style={{
                                  background: s.completed ? '#dcfce7' : 'var(--ayuob-soft)',
                                  color: s.completed ? '#15803d' : 'var(--ayuob-muted)',
                                  fontSize: '0.7rem',
                                }}
                              >
                                {s.completed ? 'Completed' : 'Pending'}
                              </span>
                              <span className="small text-muted-ayuob d-none d-sm-inline" style={{ fontSize: '0.74rem' }}>
                                <i className="bi bi-calendar3 me-1" />
                                {formatMonthDay(s.created_at)}
                              </span>
                              <ConfirmDialog
                                title="Move subtask to Recycle Bin?"
                                message={`Remove “${s.title}”? You can restore it from Recycle Bin.`}
                                danger
                                onConfirm={async () => {
                                  await api.del(`/api/subtasks/${s.id}`);
                                  await subtasks.reload();
                                }}
                                trigger={(open) => (
                                  <button type="button" className="btn btn-sm btn-link text-danger p-1" onClick={open} aria-label="Delete subtask">
                                    <i className="bi bi-trash3" />
                                  </button>
                                )}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB: ATTACHMENTS */}
                  {tab === 'attachments' && (
                    <div>
                      <h5 className="fw-bold mb-3">Attachments &amp; Resource Links</h5>
                      <form className="row g-2 mb-3" onSubmit={addAttachment}>
                        <div className="col-12 col-md-5">
                          <input
                            className="form-control form-control-sm"
                            placeholder="Attachment title (e.g. Dataset Spec PDF)…"
                            value={attachTitle}
                            onChange={(e) => setAttachTitle(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-md-5">
                          <input
                            className="form-control form-control-sm"
                            placeholder="URL or reference path (https://…)"
                            value={attachUrl}
                            onChange={(e) => setAttachUrl(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-md-2 d-grid">
                          <button type="submit" className="proj-lime-btn py-1" disabled={busy}>Add</button>
                        </div>
                      </form>

                      {attachments.length === 0 ? (
                        <EmptyState
                          icon="bi-paperclip"
                          title="No attachments yet"
                          message="Attach links, repositories, documents, or datasets related to this task."
                        />
                      ) : (
                        <div className="d-flex flex-column gap-2">
                          {attachments.map((att) => {
                            const isLink = /^https?:\/\//i.test(att.content.trim());
                            return (
                              <div
                                key={att.id}
                                className="d-flex align-items-center justify-content-between gap-2 p-3 rounded-3"
                                style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}
                              >
                                <div className="d-flex align-items-center gap-3 min-w-0">
                                  <span
                                    className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                                    style={{ width: 36, height: 36, background: '#dbeafe', color: '#1d4ed8' }}
                                  >
                                    <i className="bi bi-paperclip" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="fw-semibold small text-truncate">{att.title}</div>
                                    <div className="small text-muted-ayuob text-truncate">
                                      {isLink ? (
                                        <a href={att.content.trim()} target="_blank" rel="noreferrer noopener">
                                          {att.content.trim()}
                                        </a>
                                      ) : (
                                        att.content
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <ConfirmDialog
                                  title="Remove attachment?"
                                  message={`Move "${att.title}" to Recycle Bin?`}
                                  danger
                                  onConfirm={async () => {
                                    await api.del(`/api/notes/${att.id}`);
                                    await taskNotes.reload();
                                  }}
                                  trigger={(open) => (
                                    <button type="button" className="btn btn-sm btn-link text-danger p-1" onClick={open} aria-label="Remove attachment">
                                      <i className="bi bi-trash3" />
                                    </button>
                                  )}
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB: ACTIVITY */}
                  {tab === 'activity' && (
                    <div>
                      <h5 className="fw-bold mb-3">Full Task Activity</h5>
                      {history.length === 0 ? (
                        <EmptyState icon="bi-clock-history" title="No history yet" message="Changes to this task will appear here." />
                      ) : (
                        <div className="task-history-list">
                          {history.map((a) => (
                            <div className="task-history-item" key={a.id}>
                              <span className="task-history-dot" />
                              <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="task-history-avatar" />
                              <div>
                                <div className="text-muted-ayuob" style={{ fontSize: '0.74rem' }}>
                                  {formatHistoryTime(a.created_at)}
                                </div>
                                <div className="small fw-semibold text-capitalize">
                                  {a.action} {a.entity_type}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB: COMMENTS */}
                  {tab === 'comments' && (
                    <div>
                      <h5 className="fw-bold mb-3">Comments &amp; Updates</h5>
                      <form className="mb-3" onSubmit={postComment}>
                        <textarea
                          rows={3}
                          className="form-control mb-2"
                          placeholder="Write a progress update, question, or reminder note…"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                        />
                        <div className="d-flex justify-content-end">
                          <button type="submit" className="proj-lime-btn" disabled={busy || !commentText.trim()}>
                            <i className="bi bi-send-fill" />
                            <span>Post Comment</span>
                          </button>
                        </div>
                      </form>

                      {comments.length === 0 ? (
                        <EmptyState icon="bi-chat-left-text" title="No comments yet" message="Leave notes or progress updates on this task." />
                      ) : (
                        <div className="d-flex flex-column gap-2">
                          {comments.map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-3"
                              style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}
                            >
                              <div className="d-flex justify-content-between align-items-center mb-1">
                                <div className="d-flex align-items-center gap-2">
                                  <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="task-history-avatar" />
                                  <span className="small fw-bold">{profile?.full_name || 'You'}</span>
                                  <span className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                                    {formatHistoryTime(c.created_at)}
                                  </span>
                                </div>
                                <ConfirmDialog
                                  title="Delete comment?"
                                  message="Move this comment to Recycle Bin?"
                                  danger
                                  onConfirm={async () => {
                                    await api.del(`/api/notes/${c.id}`);
                                    await taskNotes.reload();
                                  }}
                                  trigger={(open) => (
                                    <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={open} aria-label="Delete comment">
                                      <i className="bi bi-trash3" style={{ fontSize: '0.78rem' }} />
                                    </button>
                                  )}
                                />
                              </div>
                              <p className="small mb-0" style={{ whiteSpace: 'pre-wrap' }}>{c.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* SUBTASKS CARD (Always visible below Overview tab, matching mockup!) */}
              {tab === 'overview' && (
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-check-circle-fill" style={{ color: '#16a34a', fontSize: '1.1rem' }} />
                      <h5 className="mb-0 fw-bold">Subtasks</h5>
                    </div>
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none fw-bold small"
                      style={{ color: '#4d7c0f' }}
                      onClick={() => setTab('checklist')}
                    >
                      View All →
                    </button>
                  </div>

                  <form className="d-flex gap-2 mb-3" onSubmit={addSubtask}>
                    <input
                      className="form-control form-control-sm"
                      placeholder="Add a subtask…"
                      aria-label="New subtask"
                      value={subtaskTitle}
                      onChange={(e) => setSubtaskTitle(e.target.value)}
                    />
                    <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>
                      <i className="bi bi-plus-lg" />
                      <span>Add</span>
                    </button>
                  </form>

                  {subtasks.items.length === 0 ? (
                    <div className="proj-empty-panel">
                      <div className="mb-1" style={{ color: '#2563eb', fontSize: '1.5rem' }}>
                        <i className="bi bi-list-check" />
                      </div>
                      <div className="fw-bold small">No subtasks yet</div>
                      <div className="text-muted-ayuob small">
                        Add subtasks above{parsedDesc.numberedSteps.length > 0 ? ' or convert your description checklist in one click.' : ' to track step-by-step progress.'}
                      </div>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      {subtasks.items.slice(0, 6).map((s, idx) => (
                        <div className="task-subtask-row" key={s.id}>
                          <button
                            type="button"
                            className={`task-subtask-toggle ${s.completed ? 'is-done' : ''}`}
                            aria-label={`Toggle ${s.title}`}
                            onClick={() => void toggleSubtask(s)}
                          >
                            {s.completed && <i className="bi bi-check-lg" style={{ fontSize: '0.8rem' }} />}
                          </button>
                          <span className="small text-muted-ayuob fw-semibold">{idx + 1}.</span>
                          <span className={`small fw-medium flex-grow-1 ${s.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>
                            {s.title}
                          </span>
                          <span
                            className="badge rounded-pill"
                            style={{
                              background: s.completed ? '#dcfce7' : 'var(--ayuob-soft)',
                              color: s.completed ? '#15803d' : 'var(--ayuob-muted)',
                              fontSize: '0.7rem',
                            }}
                          >
                            {s.completed ? 'Completed' : 'Pending'}
                          </span>
                          <span className="small text-muted-ayuob d-none d-sm-inline" style={{ fontSize: '0.74rem' }}>
                            <i className="bi bi-calendar3 me-1" />
                            {formatMonthDay(s.created_at)}
                          </span>
                          <ConfirmDialog
                            title="Move subtask to Recycle Bin?"
                            message={`Remove “${s.title}”?`}
                            danger
                            onConfirm={async () => {
                              await api.del(`/api/subtasks/${s.id}`);
                              await subtasks.reload();
                            }}
                            trigger={(open) => (
                              <button type="button" className="btn btn-sm btn-link text-danger p-1" onClick={open} aria-label="Delete subtask">
                                <i className="bi bi-trash3" />
                              </button>
                            )}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* QUICK ACTIONS CARD */}
              <div className="dash-card">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-lightning-charge-fill text-primary" style={{ fontSize: '1rem' }} />
                  <h6 className="mb-0 fw-bold">Quick Actions</h6>
                </div>

                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="task-quick-action-btn" onClick={() => setTab('comments')}>
                    <i className="bi bi-chat-left-text-fill text-primary" />
                    <span>Add Comment</span>
                  </button>
                  <button type="button" className="task-quick-action-btn" onClick={() => setTab('attachments')}>
                    <i className="bi bi-paperclip text-primary" />
                    <span>Add Attachment</span>
                  </button>
                  <button type="button" className="task-quick-action-btn" onClick={() => setReminderOpen((v) => !v)}>
                    <i className="bi bi-bell-fill text-warning" />
                    <span>Set Reminder</span>
                  </button>
                  <button type="button" className="task-quick-action-btn" onClick={() => setProjectPickerOpen((v) => !v)}>
                    <i className="bi bi-link-45deg text-success" />
                    <span>Link to Project</span>
                  </button>
                  <button type="button" className="task-quick-action-btn" onClick={() => void shareTask()}>
                    <i className="bi bi-share-fill text-info" />
                    <span>Share Task</span>
                  </button>
                </div>

                {projectPickerOpen && (
                  <form className="d-flex flex-wrap align-items-center gap-2 mt-3 pt-3 border-top border-ayuob" onSubmit={linkProject}>
                    <select
                      className="form-select form-select-sm flex-grow-1"
                      style={{ maxWidth: 320 }}
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                    >
                      <option value="">No project (unassigned)</option>
                      {projects.items.map((proj) => (
                        <option key={proj.id} value={proj.id}>{proj.name}</option>
                      ))}
                    </select>
                    <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>Save Link</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => setProjectPickerOpen(false)}>Cancel</button>
                  </form>
                )}

                {reminderOpen && (
                  <form className="d-flex flex-wrap align-items-center gap-2 mt-3 pt-3 border-top border-ayuob" onSubmit={saveReminder}>
                    <input
                      className="form-control form-control-sm flex-grow-1"
                      style={{ minWidth: 200 }}
                      placeholder="Reminder note (optional, e.g. Review before 5 PM)…"
                      value={reminderMessage}
                      onChange={(e) => setReminderMessage(e.target.value)}
                    />
                    <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>Create Reminder</button>
                    <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill" onClick={() => setReminderOpen(false)}>Cancel</button>
                  </form>
                )}
              </div>
            </div>

            {/* RIGHT 4 COLS (4 Stacked Sidebar Cards) */}
            <div className="col-12 col-xl-4 d-flex flex-column gap-3">
              {/* 1. Task Details */}
              <div className="dash-card">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="d-flex align-items-center gap-2 fw-bold">
                    <i className="bi bi-info-circle-fill text-primary" />
                    <span>Task Details</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none small fw-semibold"
                    onClick={() => setEditOpen(true)}
                  >
                    <i className="bi bi-pencil me-1" />Edit
                  </button>
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Priority:</span>
                  <span className="proj-meta-pill" style={{ background: priorityStyle.bg, color: priorityStyle.color }}>
                    <i className={`bi ${priorityStyle.icon}`} />
                    {t.priority}
                  </span>
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Status:</span>
                  <select
                    className="form-select form-select-sm w-auto rounded-pill fw-semibold border-0"
                    style={{ background: statusStyle.bg, color: statusStyle.color, fontSize: '0.76rem' }}
                    value={t.status}
                    disabled={busy}
                    aria-label="Task status"
                    onChange={(e) => void updateStatus(e.target.value as TaskStatus)}
                  >
                    {(['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'] as TaskStatus[]).map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Category:</span>
                  <span className="proj-meta-pill" style={{ background: '#f3e8ff', color: '#7e22ce' }}>
                    <i className={`bi ${catIcon}`} />
                    {t.category}
                  </span>
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Project:</span>
                  {linkedProject ? (
                    <a
                      href={`/projects/${linkedProject.id}`}
                      className="proj-meta-pill text-decoration-none text-truncate"
                      style={{ background: '#eff6ff', color: '#1d4ed8', maxWidth: 185 }}
                    >
                      <i className="bi bi-folder-fill" />
                      <span className="text-truncate">{linkedProject.name}</span>
                    </a>
                  ) : (
                    <span className="small text-muted-ayuob">None</span>
                  )}
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Estimated Duration:</span>
                  <span className="fw-semibold small">
                    <i className="bi bi-clock me-1 text-primary" />
                    {t.estimated_minutes > 0 ? `~ ${t.estimated_minutes} min` : 'Not set'}
                  </span>
                </div>

                <div className="task-detail-kv">
                  <span className="text-muted-ayuob fw-semibold">Due Date:</span>
                  <span className="fw-semibold small">
                    <i className="bi bi-calendar3 me-1 text-primary" />
                    {formatShortDate(t.due_date)}
                  </span>
                </div>

                {/* Tags subsection */}
                <div className="mt-3 pt-3 border-top border-ayuob">
                  <div className="small fw-bold mb-2">Tags</div>
                  <div className="d-flex flex-wrap gap-1 mb-2">
                    {currentTags.length ? (
                      currentTags.map((tag) => (
                        <span
                          key={tag}
                          className="proj-meta-pill"
                          style={{ background: '#eff6ff', color: '#1d4ed8', fontSize: '0.72rem', padding: '4px 10px' }}
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            className="btn-close"
                            style={{ width: 8, height: 8, fontSize: '0.5rem' }}
                            aria-label={`Remove ${tag}`}
                            onClick={() => void removeTag(tag)}
                          />
                        </span>
                      ))
                    ) : (
                      <span className="small text-muted-ayuob">No tags yet</span>
                    )}
                  </div>
                  <form onSubmit={saveTags} className="d-flex gap-1">
                    <input
                      className="form-control form-control-sm"
                      placeholder="Add tags…"
                      aria-label="Add tags"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                    />
                    <button type="submit" className="btn btn-outline-secondary btn-sm" disabled={busy}>Add</button>
                  </form>
                </div>
              </div>

              {/* 2. Task Health */}
              {health && (
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div className="d-flex align-items-center gap-2 fw-bold">
                      <i className="bi bi-heart-pulse-fill" style={{ color: '#16a34a' }} />
                      <span>Task Health</span>
                    </div>
                    <span className="proj-meta-pill" style={{ background: health.badgeBg, color: health.badgeColor }}>
                      <i className={`bi ${health.icon}`} />
                      {health.label}
                    </span>
                  </div>

                  <div className="d-flex align-items-center gap-3">
                    <ProgressDonut value={progressPct} color={health.ringColor} />
                    <div>
                      <div className="fw-bold mb-1">{health.headline}</div>
                      <div className="small text-muted-ayuob">{health.message}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Task History */}
              <div className="dash-card">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <div className="d-flex align-items-center gap-2 fw-bold">
                    <i className="bi bi-clock-history" style={{ color: '#16a34a' }} />
                    <span>Task History</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-link p-0 text-decoration-none fw-bold small"
                    style={{ color: '#4d7c0f' }}
                    onClick={() => setTab('activity')}
                  >
                    View All →
                  </button>
                </div>

                {history.length === 0 ? (
                  <div className="small text-muted-ayuob">
                    Created {formatHistoryTime(t.created_at)}
                  </div>
                ) : (
                  <div className="task-history-list">
                    {history.slice(0, 4).map((a) => (
                      <div className="task-history-item" key={a.id}>
                        <span className="task-history-dot" />
                        <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="task-history-avatar" />
                        <div className="min-w-0">
                          <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                            {formatHistoryTime(a.created_at)}
                          </div>
                          <div className="small fw-semibold text-capitalize text-truncate">
                            Task {a.action}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Danger Zone */}
              <div className="dash-card task-danger-card">
                <div className="d-flex align-items-center gap-2 fw-bold text-danger mb-1">
                  <i className="bi bi-exclamation-triangle-fill" />
                  <span>Danger Zone</span>
                </div>
                <p className="small text-muted-ayuob mb-3">Be careful with these actions.</p>

                <div className="d-flex flex-wrap gap-2">
                  <ConfirmDialog
                    title="Move task to Recycle Bin?"
                    message="This task and its subtasks will be moved to your Recycle Bin where you can restore them anytime."
                    danger
                    confirmLabel="Move to Recycle Bin"
                    onConfirm={async () => {
                      await api.del(`/api/tasks/${id}`);
                      window.location.replace('/tasks');
                    }}
                    trigger={(open) => (
                      <button type="button" className="proj-action-pill proj-action-pill-danger flex-grow-1 justify-content-center" onClick={open}>
                        <i className="bi bi-trash-fill" />
                        <span>Delete Task</span>
                      </button>
                    )}
                  />

                  <button
                    type="button"
                    className="proj-action-pill flex-grow-1 justify-content-center"
                    disabled={busy}
                    onClick={() => void updateStatus(t.status === 'Cancelled' ? 'To Do' : 'Cancelled')}
                  >
                    <i className="bi bi-archive-fill" />
                    <span>{t.status === 'Cancelled' ? 'Restore Task' : 'Archive Task'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit task" size="lg">
        {t && <TaskForm projects={projects.items} initial={t} busy={busy} error={formError} onSubmit={save} onCancel={() => setEditOpen(false)} />}
      </Modal>
    </AppShell>
  );
}
