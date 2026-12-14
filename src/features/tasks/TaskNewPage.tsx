import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Priority, Project, Task, TaskStatus } from '../../types';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';
import { downloadCsvTemplate, downloadExcelTemplate } from '../import/excelUtils';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE, type TrackTaskTemplate } from '../learning/trackWorkspaceConfig';

type TaskTemplate = TrackTaskTemplate;

const TASK_TEMPLATES: TaskTemplate[] = [
  {
    id: 'study',
    label: 'Study Task',
    icon: 'bi-mortarboard-fill',
    color: '#0c2444',
    category: 'Learning',
    priority: 'Medium',
    status: 'To Do',
    tags: ['Study', 'Learning'],
    description: 'Review key concepts, take structured notes, and complete practice exercises.',
  },
  {
    id: 'research',
    label: 'Research Task',
    icon: 'bi-eyedropper',
    color: '#2563eb',
    category: 'Research',
    priority: 'High',
    status: 'To Do',
    tags: ['AI', 'Research', 'Paper'],
    description: 'Read papers, analyze findings, and document methodology updates.',
  },
  {
    id: 'work',
    label: 'Work Task',
    icon: 'bi-briefcase-fill',
    color: '#0284c7',
    category: 'Business',
    priority: 'High',
    status: 'In Progress',
    tags: ['Work', 'Deliverable'],
    description: 'Complete client deliverable and verify acceptance criteria.',
  },
  {
    id: 'project',
    label: 'Project Task',
    icon: 'bi-folder-fill',
    color: '#1d4ed8',
    category: 'Development',
    priority: 'Medium',
    status: 'To Do',
    tags: ['Code', 'Feature'],
    description: 'Implement feature milestone, test edge cases, and push clean updates.',
  },
  {
    id: 'personal',
    label: 'Personal Task',
    icon: 'bi-person-fill',
    color: '#3b82f6',
    category: 'Personal',
    priority: 'Low',
    status: 'To Do',
    tags: ['Personal', 'Daily'],
    description: 'Personal life erranding, habit, or daily routine item.',
  },
  {
    id: 'meeting',
    label: 'Meeting Task',
    icon: 'bi-people-fill',
    color: '#2563eb',
    category: 'Business',
    priority: 'Medium',
    status: 'To Do',
    tags: ['Meeting', 'Agenda'],
    description: 'Prepare talking points, review updates, and record action items.',
  },
  {
    id: 'bugfix',
    label: 'Bug Fix',
    icon: 'bi-bug-fill',
    color: '#dc2626',
    category: 'Development',
    priority: 'Critical',
    status: 'In Progress',
    tags: ['Bug', 'Fix'],
    description: 'Reproduce issue, isolate root cause, apply patch, and verify tests.',
  },
  {
    id: 'review',
    label: 'Weekly Review',
    icon: 'bi-journal-check',
    color: '#16a34a',
    category: 'General',
    priority: 'Medium',
    status: 'To Do',
    tags: ['Planning', 'Review'],
    description: 'Audit completed tasks, check deadlines, and plan top priorities.',
  },
];

const CATEGORIES = ['Learning', 'Development', 'Research', 'Business', 'Personal', 'Academic', 'General'];
const STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Review', 'Completed'];
const REMINDERS = ['None', '15 minutes before', '1 hour before', '1 day before'];
const RECURRING = ['None', 'Daily', 'Weekly', 'Monthly'];

function priorityStyle(p: Priority): { dot: string; bg: string; color: string } {
  switch (p) {
    case 'Low': return { dot: '#22c55e', bg: 'rgba(34, 197, 94, 0.14)', color: '#15803d' };
    case 'Medium': return { dot: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)', color: '#b45309' };
    case 'High': return { dot: '#ea580c', bg: 'rgba(249, 115, 22, 0.16)', color: '#c2410c' };
    case 'Critical': return { dot: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', color: '#b91c1c' };
  }
}

function categoryIcon(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('learn') || c.includes('acad')) return 'bi-mortarboard-fill';
  if (c.includes('dev')) return 'bi-code-slash';
  if (c.includes('research')) return 'bi-eyedropper';
  if (c.includes('business')) return 'bi-briefcase-fill';
  if (c.includes('personal')) return 'bi-person-fill';
  return 'bi-check2-square';
}

function fmtDate(iso: string): string {
  if (!iso) return 'No due date';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtTime12(hhmm: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

export default function TaskNewPage() {
  return (
    <ProtectedRoute>
      <TaskNewPageContent />
    </ProtectedRoute>
  );
}

function TaskNewPageContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeCategories = profile?.is_owner ? ws.taskCategories : ws.taskCategories.filter((c) => c !== 'Business');
  const activeTemplates = ws.taskTemplates;

  const toast = useToast();
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const descRef = useRef<HTMLTextAreaElement | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueTime, setDueTime] = useState('10:00');
  const [reminder, setReminder] = useState('1 hour before');
  const [category, setCategory] = useState(() => {
    if (typeof window === 'undefined') return activeCategories[0];
    const c = new URLSearchParams(window.location.search).get('category');
    return c && activeCategories.includes(c) ? c : activeCategories[0];
  });

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('category');
    if (c && activeCategories.includes(c)) setCategory(c);
    else if (!activeCategories.includes(category)) setCategory(activeCategories[0]);
  }, [track]);
  const [projectId, setProjectId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  const [addToCalendar, setAddToCalendar] = useState(true);
  const [important, setImportant] = useState(false);
  const [allowComments, setAllowComments] = useState(false);
  const [recurring, setRecurring] = useState('None');
  const [isDailyCycle, setIsDailyCycle] = useState(false);
  const [cycleDays, setCycleDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [cycleType, setCycleType] = useState<'habit' | 'lesson' | 'project'>('habit');

  function toggleCycleDay(dayNum: number) {
    setCycleDays((prev) =>
      prev.includes(dayNum)
        ? (prev.length > 1 ? prev.filter((d) => d !== dayNum) : prev)
        : [...prev, dayNum].sort((a, b) => a - b),
    );
  }

  const [activeTemplate, setActiveTemplate] = useState<string | null>(null);
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.items.find((p) => p.id === projectId) ?? null,
    [projects.items, projectId],
  );

  function insertFormat(prefix: string, suffix = '') {
    const el = descRef.current;
    if (!el) {
      setDescription((prev) => `${prev}${prefix}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? description.length;
    const end = el.selectionEnd ?? description.length;
    const selected = description.slice(start, end);
    const next = `${description.slice(0, start)}${prefix}${selected || 'text'}${suffix}${description.slice(end)}`;
    setDescription(next);
    window.setTimeout(() => el.focus(), 0);
  }

  function addTag(raw?: string) {
    const cleaned = (raw ?? tagInput).trim().replace(/^#/, '');
    if (!cleaned) return;
    if (!tags.includes(cleaned)) setTags((prev) => [...prev, cleaned]);
    setTagInput('');
  }

  function applyTemplate(t: TaskTemplate) {
    setActiveTemplate(t.id);
    setCategory(t.category);
    setPriority(t.priority);
    setStatus(t.status);
    setTags(t.tags);
    if (!description.trim()) setDescription(t.description);
    toast.info('Template applied', t.label);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Task title is required.');
      return;
    }

    const effectivePriority: Priority = important && (priority === 'Low' || priority === 'Medium') ? 'High' : priority;
    const metaNotes: string[] = [];
    if (reminder !== 'None') metaNotes.push(`Reminder: ${reminder}`);
    if (recurring !== 'None') metaNotes.push(`Recurring: ${recurring}`);
    if (allowComments) metaNotes.push('Comments enabled');
    const fullDescription = [description.trim(), metaNotes.length ? metaNotes.join(' · ') : '']
      .filter(Boolean)
      .join('\n\n') || null;

    try {
      setBusy(true);

      // If marked as a Daily Cycle Task, create directly in Daily Habit Tracker so it resets fresh every assigned day in Today's Tasks!
      if (isDailyCycle) {
        const monthlyTarget = Math.max(1, Math.min(31, Math.round((cycleDays.length / 7) * 30)));
        await api.post('/api/tracker', {
          title: trimmedTitle,
          item_type: cycleType,
          project_id: projectId || null,
          assigned_days: cycleDays,
          monthly_target: monthlyTarget,
          color: cycleType === 'lesson' ? '#2563eb' : cycleType === 'project' ? '#7c3aed' : '#22c55e',
        });

        if (addToCalendar && dueDate) {
          const startLocal = new Date(`${dueDate}T${dueTime || '09:00'}:00`);
          const endLocal = new Date(startLocal.getTime() + 60 * 60 * 1000);
          const calType =
            category === 'Business' ? 'Business'
              : category === 'Research' ? 'Research'
                : category === 'Learning' ? 'Learning'
                  : category === 'Academic' ? 'Academic'
                    : 'Personal';
          const calExtras: string[] = [];
          if (reminder !== 'None') calExtras.push(`Reminder: ${reminder}`);
          calExtras.push(`Repeat: ${recurring === 'Weekly' ? 'Weekly' : 'Daily'}`);
          const calDesc = [description.trim(), calExtras.join(' · ')].filter(Boolean).join('\n\n') || null;
          await api.post('/api/calendar', {
            title: trimmedTitle,
            description: calDesc,
            type: calType,
            start_at: startLocal.toISOString(),
            end_at: endLocal.toISOString(),
            all_day: !dueTime,
            project_id: projectId || null,
          }).catch(() => undefined);
        }

        window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
        toast.success(
          `Daily Cycle "${trimmedTitle}" created!`,
          'It will show up fresh every assigned day in Today’s Tasks & Daily Habit Tracker.',
        );
        window.location.replace('/dashboard');
        return;
      }

      const created = await api.post<Task>('/api/tasks', {
        title: trimmedTitle,
        description: fullDescription,
        priority: effectivePriority,
        status,
        category,
        project_id: projectId || null,
        due_date: dueDate || null,
        start_date: dueDate || null,
        tags,
        estimated_minutes: 30,
        actual_minutes: 0,
      });

      if (addToCalendar && dueDate) {
        const startLocal = new Date(`${dueDate}T${dueTime || '09:00'}:00`);
        const endLocal = new Date(startLocal.getTime() + 60 * 60 * 1000);
        const calType =
          category === 'Business' ? 'Business'
            : category === 'Research' ? 'Research'
              : category === 'Learning' ? 'Learning'
                : category === 'Academic' ? 'Academic'
                  : 'Personal';
        const calExtras: string[] = [];
        if (reminder !== 'None') calExtras.push(`Reminder: ${reminder}`);
        if (recurring !== 'None') calExtras.push(`Repeat: ${recurring}`);
        const calDesc = [description.trim(), calExtras.length ? calExtras.join(' · ') : ''].filter(Boolean).join('\n\n') || null;
        await api.post('/api/calendar', {
          title: trimmedTitle,
          description: calDesc,
          type: calType,
          start_at: startLocal.toISOString(),
          end_at: endLocal.toISOString(),
          all_day: !dueTime,
          project_id: projectId || null,
          task_id: created.id,
        }).catch(() => undefined);
      }

      window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      toast.success('Task created', created.title);
      window.location.replace('/tasks');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create task';
      setError(msg);
      toast.error('Could not create task', msg);
    } finally {
      setBusy(false);
    }
  }

  const pStyle = priorityStyle(priority);
  const visibleTemplates = showAllTemplates ? activeTemplates : activeTemplates.slice(0, 6);

  return (
    <AppShell title="Create New Task" subtitle="Add a new task and keep your work on track." breadcrumbs={['Tasks', 'New']} hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span className="new-proj-hero-icon" aria-hidden="true">
            <i className="bi bi-check-circle-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">Create New Task</h1>
            <p className="page-subtitle mb-0">Add a new task and keep your work on track.</p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm rounded-pill px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
            onClick={() => {
              void downloadExcelTemplate('tasks', track).then(
                () => toast.success('Tasks Excel template downloaded', 'Pre-filled with today’s date, reminders & instructions.'),
                (err) => toast.error('Could not download template', err instanceof Error ? err.message : undefined),
              );
            }}
          >
            <i className="bi bi-file-earmark-excel-fill text-success" />
            <span>Download Template</span>
          </button>
          <ImportButton
            entity="tasks"
            size="sm"
            label="Import Tasks"
            className="rounded-pill px-3 py-2"
            onImported={() => { window.location.href = '/tasks'; }}
          />
          <a href="/tasks" className="new-proj-back-btn text-decoration-none">
            <i className="bi bi-arrow-left" />
            <span>Back to Tasks</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger rounded-4 small mb-3 d-flex align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="row g-4 align-items-start">
          {/* Left Column: Main Task Form Card */}
          <div className="col-12 col-xl-8">
            <div className="dash-card p-4 d-flex flex-column gap-4">
              {/* Task Title */}
              <div>
                <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-title">
                  <i className="bi bi-clipboard2-check-fill text-primary" />
                  <span>Task Title <span className="text-danger">*</span></span>
                </label>
                <input
                  id="nt-title"
                  type="text"
                  className="form-control rounded-3"
                  placeholder={ws.taskTitlePlaceholder}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              {/* Description with formatting toolbar */}
              <div>
                <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-desc">
                  <i className="bi bi-list-ul text-primary" />
                  <span>Description <span className="text-muted-ayuob fw-normal">(Optional)</span></span>
                </label>
                <div className="creator-editor-box">
                  <div className="creator-editor-toolbar">
                    <button type="button" title="Bold" onClick={() => insertFormat('**', '**')}><strong>B</strong></button>
                    <button type="button" title="Italic" onClick={() => insertFormat('*', '*')}><em>I</em></button>
                    <button type="button" title="Underline" onClick={() => insertFormat('__', '__')}><u>U</u></button>
                    <span className="creator-toolbar-sep" />
                    <button type="button" title="Bullet list" onClick={() => insertFormat('\n- ')}><i className="bi bi-list-ul" /></button>
                    <button type="button" title="Numbered list" onClick={() => insertFormat('\n1. ')}><i className="bi bi-list-ol" /></button>
                    <button type="button" title="Link" onClick={() => insertFormat('[', '](https://)')}><i className="bi bi-link-45deg" /></button>
                    <button type="button" title="Code" onClick={() => insertFormat('`', '`')}><i className="bi bi-code-slash" /></button>
                    <button
                      type="button"
                      className="ms-auto"
                      title={expandedDesc ? 'Compact editor' : 'Expand editor'}
                      onClick={() => setExpandedDesc((v) => !v)}
                    >
                      <i className={`bi ${expandedDesc ? 'bi-arrows-angle-contract' : 'bi-arrows-angle-expand'}`} />
                    </button>
                  </div>
                  <textarea
                    ref={descRef}
                    id="nt-desc"
                    rows={expandedDesc ? 7 : 3}
                    className="form-control border-0 shadow-none bg-transparent"
                    placeholder="Add more details about this task..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>

              {/* Priority & Status */}
              <div className="row g-3 align-items-end">
                <div className="col-12 col-md-7">
                  <div className="form-label fw-bold small d-flex align-items-center gap-2 mb-2">
                    <i className="bi bi-lightning-charge-fill text-primary" />
                    <span>Priority &amp; Status</span>
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => {
                      const st = priorityStyle(p);
                      const active = priority === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          className={`creator-prio-pill ${active ? 'active' : ''}`}
                          onClick={() => setPriority(p)}
                        >
                          <span className="status-dot" style={{ background: st.dot }} />
                          <span>{p}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="col-12 col-md-5">
                  <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-status">
                    <i className="bi bi-activity text-primary" />
                    <span>Status</span>
                  </label>
                  <select
                    id="nt-status"
                    className="form-select rounded-3"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {/* Due Date & Time + Reminder */}
              <div className="row g-3">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-due">
                    <i className="bi bi-calendar-event-fill text-primary" />
                    <span>Due Date &amp; Time</span>
                  </label>
                  <div className="row g-2">
                    <div className="col-7">
                      <input
                        id="nt-due"
                        type="date"
                        className="form-control rounded-3"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    </div>
                    <div className="col-5">
                      <input
                        id="nt-time"
                        type="time"
                        aria-label="Due time"
                        className="form-control rounded-3"
                        value={dueTime}
                        onChange={(e) => setDueTime(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="col-12 col-md-5">
                  <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-rem">
                    <i className="bi bi-bell-fill text-primary" />
                    <span>Reminder</span>
                  </label>
                  <select
                    id="nt-rem"
                    className="form-select rounded-3"
                    value={reminder}
                    onChange={(e) => setReminder(e.target.value)}
                  >
                    {REMINDERS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              {/* Category + Project */}
              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-cat">
                    <i className="bi bi-grid-fill text-primary" />
                    <span>Category</span>
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-primary">
                      <i className={`bi ${categoryIcon(category)}`} />
                    </span>
                    <select
                      id="nt-cat"
                      className="form-select border-ayuob"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {activeCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="col-12 col-md-6">
                  <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-proj">
                    <i className="bi bi-folder-fill text-primary" />
                    <span>Project <span className="text-muted-ayuob fw-normal">(Optional)</span></span>
                  </label>
                  <select
                    id="nt-proj"
                    className="form-select rounded-3"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    <option value="">No project linked</option>
                    {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="form-label fw-bold small d-flex align-items-center gap-2 mb-2" htmlFor="nt-tag">
                  <i className="bi bi-tag-fill text-primary" />
                  <span>Tags <span className="text-muted-ayuob fw-normal">(Optional)</span></span>
                </label>
                <div className="creator-tags-input">
                  {tags.map((tg) => (
                    <span key={tg} className="creator-tag-chip">
                      <span>{tg}</span>
                      <button type="button" aria-label={`Remove ${tg}`} onClick={() => setTags((prev) => prev.filter((x) => x !== tg))}>
                        <i className="bi bi-x" />
                      </button>
                    </span>
                  ))}
                  <input
                    id="nt-tag"
                    type="text"
                    placeholder="Add tag and press Enter..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag();
                      }
                    }}
                    onBlur={() => addTag()}
                  />
                </div>
              </div>

              {/* Additional Options */}
              <div className="pt-2 border-top border-ayuob">
                <div className="form-label fw-bold small d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-gear-fill text-primary" />
                  <span>Additional Options</span>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-3">
                  <label className="creator-inline-switch" htmlFor="nt-cal">
                    <span className="form-check form-switch m-0">
                      <input id="nt-cal" className="form-check-input notif-switch" type="checkbox" checked={addToCalendar} onChange={(e) => setAddToCalendar(e.target.checked)} />
                    </span>
                    <span>Add to Calendar</span>
                  </label>

                  <label className="creator-inline-switch" htmlFor="nt-imp">
                    <span className="form-check form-switch m-0">
                      <input id="nt-imp" className="form-check-input notif-switch" type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} />
                    </span>
                    <span><i className="bi bi-star me-1" />Mark as Important</span>
                  </label>

                  <label className="creator-inline-switch" htmlFor="nt-com">
                    <span className="form-check form-switch m-0">
                      <input id="nt-com" className="form-check-input notif-switch" type="checkbox" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
                    </span>
                    <span>Allow Comments</span>
                  </label>

                  <div className="d-inline-flex align-items-center gap-2 ms-auto">
                    <span className="small fw-semibold text-muted-ayuob"><i className="bi bi-arrow-repeat me-1" />Recurring</span>
                    <select
                      aria-label="Recurring Task"
                      className="form-select form-select-sm rounded-pill"
                      style={{ width: 112 }}
                      value={recurring}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRecurring(val);
                        if (val === 'Daily' || val === 'Weekly') setIsDailyCycle(true);
                        if (val === 'None') setIsDailyCycle(false);
                      }}
                    >
                      {RECURRING.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>

                {/* Daily Cycle Habit Tracker Integration */}
                <div
                  className="mt-3 p-3 rounded-4 border"
                  style={{
                    background: isDailyCycle ? 'rgba(34, 197, 94, 0.08)' : 'var(--ayuob-soft)',
                    borderColor: isDailyCycle ? 'rgba(34, 197, 94, 0.45)' : 'var(--ayuob-border)',
                  }}
                >
                  <label className="d-flex align-items-center justify-content-between gap-3 mb-0" style={{ cursor: 'pointer' }}>
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: 30, height: 30, background: '#dcfce7', color: '#15803d' }}
                      >
                        <i className="bi bi-arrow-repeat" />
                      </span>
                      <div className="min-w-0">
                        <div className="small fw-bold">Daily Cycle Task (Sync with Daily Habit Tracker)</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                          For repeating daily habits like <strong>Reading Quran</strong> or <strong>Gym / Push Up</strong> — shows fresh every assigned day in <strong>Today&apos;s Tasks</strong> and tracks your streak!
                        </div>
                      </div>
                    </div>
                    <span className="form-check form-switch m-0 flex-shrink-0">
                      <input
                        type="checkbox"
                        className="form-check-input notif-switch"
                        checked={isDailyCycle}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsDailyCycle(checked);
                          if (checked && recurring === 'None') setRecurring('Daily');
                          if (!checked) setRecurring('None');
                        }}
                      />
                    </span>
                  </label>

                  {isDailyCycle && (
                    <div className="mt-3 pt-3 border-top border-ayuob d-flex flex-column gap-2">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <span className="small fw-semibold">Repeat Days:</span>
                        <div className="d-flex gap-2">
                          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold" style={{ fontSize: '0.72rem' }} onClick={() => setCycleDays([0, 1, 2, 3, 4, 5, 6])}>
                            Every day
                          </button>
                          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold" style={{ fontSize: '0.72rem' }} onClick={() => setCycleDays([1, 2, 3, 4, 5])}>
                            Weekdays
                          </button>
                        </div>
                      </div>
                      <div className="d-flex flex-wrap gap-1">
                        {(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const).map((lbl, idx) => (
                          <button
                            key={lbl}
                            type="button"
                            className={`filter-chip flex-grow-1 justify-content-center ${cycleDays.includes(idx) ? 'active' : ''}`}
                            onClick={() => toggleCycleDay(idx)}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="d-flex flex-wrap align-items-center gap-2 pt-1">
                        <span className="small fw-semibold">Cycle Type:</span>
                        {([
                          ['habit', 'Daily Habit'],
                          ['lesson', 'Daily Lesson'],
                          ['project', 'Daily Project'],
                        ] as const).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            className={`filter-chip ${cycleType === key ? 'active' : ''}`}
                            onClick={() => setCycleType(key)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Task Preview + Quick Templates + Tips + Actions */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            {/* Task Preview Card (Soft Mint-White Container matching mockup) */}
            <div className="creator-preview-light">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill text-primary" />
                <h2 className="h6 fw-bold mb-0">Task Preview</h2>
              </div>

              <div className="creator-preview-inner">
                <div className="d-flex align-items-start gap-3 mb-3">
                  <span className="creator-preview-circle-ico" aria-hidden="true">
                    <i className={`bi ${categoryIcon(category)}`} />
                  </span>
                  <div className="flex-grow-1 min-w-0">
                    <div className="fw-bold text-truncate" style={{ fontSize: '1.02rem' }}>
                      {title.trim() || 'Task Title Here'}
                    </div>
                    <div className="small text-muted-ayuob text-truncate">
                      {description.trim() || 'This is a sample task description...'}
                    </div>
                  </div>
                </div>

                <div className="d-flex flex-wrap gap-2 mb-3">
                  <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ background: pStyle.bg, color: pStyle.color }}>
                    <i className="bi bi-lightning-charge-fill me-1" />{priority}
                  </span>
                  <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ background: 'rgba(37,99,235,0.12)', color: '#1d4ed8' }}>
                    <i className="bi bi-circle-fill me-1" style={{ fontSize: '0.5rem' }} />{status}
                  </span>
                  <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ background: 'rgba(124,58,237,0.12)', color: '#6d28d9' }}>
                    <i className={`bi ${categoryIcon(category)} me-1`} />{category}
                  </span>
                  {isDailyCycle && (
                    <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ background: '#dcfce7', color: '#15803d' }}>
                      <i className="bi bi-arrow-repeat me-1" />Daily Cycle ({cycleDays.length === 7 ? 'Every day' : `${cycleDays.length}d/wk`})
                    </span>
                  )}
                </div>

                <div className="d-flex flex-column gap-2 small text-muted-ayuob pt-2 border-top border-ayuob">
                  <div>
                    <i className="bi bi-calendar3 me-2 text-primary" />
                    <strong className="text-reset">Due:</strong> {fmtDate(dueDate)}
                    {dueTime && <span> · <i className="bi bi-clock mx-1" />{fmtTime12(dueTime)}</span>}
                  </div>
                  {selectedProject && (
                    <div className="text-truncate">
                      <i className="bi bi-folder-fill me-2 text-success" />
                      <strong className="text-reset">{selectedProject.name}</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Templates Card */}
            <div className="dash-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-lightning-charge-fill text-primary" />
                  <h2 className="h6 fw-bold mb-0">Quick Templates</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  style={{ color: '#4ea818', fontSize: '0.78rem' }}
                  onClick={() => setShowAllTemplates((v) => !v)}
                >
                  {showAllTemplates ? 'Show Less' : 'View All →'}
                </button>
              </div>
              <p className="small text-muted-ayuob mb-3">Use a template to get started quickly.</p>

              <div className="row g-2">
                {visibleTemplates.map((t) => {
                  const active = activeTemplate === t.id;
                  return (
                    <div className="col-6 col-sm-4" key={t.id}>
                      <button
                        type="button"
                        className={`new-proj-template-tile ${active ? 'active' : ''}`}
                        onClick={() => applyTemplate(t)}
                      >
                        {active && (
                          <span className="new-proj-template-check" aria-hidden="true">
                            <i className="bi bi-check-lg" />
                          </span>
                        )}
                        <i className={`bi ${t.icon} new-proj-template-ico`} style={{ color: t.color }} />
                        <span className="new-proj-template-lbl">{t.label}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bulk Import Tasks (CSV / Excel) Card */}
            <div
              className="dash-card p-3"
              style={{
                background: 'linear-gradient(135deg, rgba(151, 248, 39, 0.12) 0%, rgba(14, 165, 233, 0.06) 100%)',
                border: '1px solid rgba(101, 163, 13, 0.28)',
              }}
            >
              <div className="d-flex align-items-center gap-2 mb-1">
                <i className="bi bi-file-earmark-spreadsheet-fill text-success fs-5" />
                <h2 className="h6 fw-bold mb-0">Bulk Import Daily Tasks</h2>
              </div>
              <p className="small text-muted-ayuob mb-3" style={{ fontSize: '0.77rem' }}>
                Planning multiple tasks for today or this week? Download our template (includes <strong>Due Time</strong>, <strong>Reminders</strong>, <strong>Subtasks</strong> &amp; <strong>Calendar Sync</strong>) and import them all in seconds.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <ImportButton
                  entity="tasks"
                  size="sm"
                  label="Import CSV / Excel"
                  className="btn-accent text-dark border-0 rounded-pill px-3 fw-bold flex-grow-1 justify-content-center"
                  onImported={() => { window.location.href = '/tasks'; }}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                  onClick={() => {
                    void downloadExcelTemplate('tasks', track).then(
                      () => toast.success('Excel template downloaded', 'Includes Data examples for today + Instructions tab.'),
                      (err) => toast.error('Download failed', err instanceof Error ? err.message : undefined),
                    );
                  }}
                >
                  <i className="bi bi-file-earmark-excel me-1 text-success" />
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                  onClick={() => {
                    downloadCsvTemplate('tasks', track);
                    toast.success('CSV template downloaded');
                  }}
                >
                  <i className="bi bi-filetype-csv me-1" />
                  CSV
                </button>
              </div>
            </div>

            {/* Tips Card */}
            <div className="new-proj-tips-card">
              <i className="bi bi-rocket-takeoff-fill new-proj-tips-watermark" aria-hidden="true" />
              <div className="d-flex align-items-center gap-2 mb-2 position-relative">
                <i className="bi bi-lightbulb-fill" style={{ color: '#22c55e', fontSize: '1.15rem' }} />
                <h3 className="h6 fw-bold mb-0" style={{ color: '#0c2444' }}>Tips</h3>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 position-relative small" style={{ color: '#1e293b' }}>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Be specific and clear in your task title.</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Set a due date to stay on track.</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Use tags to organize your tasks.</span>
                </li>
              </ul>
            </div>

            {/* Bottom Actions */}
            <div className="d-flex justify-content-end align-items-center gap-2 pt-1">
              <a href="/tasks" className="new-proj-cancel-btn text-decoration-none">
                <i className="bi bi-x-lg" />
                <span>Cancel</span>
              </a>
              <button type="submit" className="new-proj-submit-btn flex-grow-1 flex-sm-grow-0" disabled={busy}>
                <i className="bi bi-check-lg" />
                <span>{busy ? 'Creating…' : 'Create Task'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
