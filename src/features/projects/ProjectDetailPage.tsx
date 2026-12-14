import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import {
  PROJECT_IMAGE_ACCEPT,
  uploadAndSaveProjectImage,
  useProjectImageUrl,
} from '../../services/projectImage';
import type { ActivityLog, Priority, Project, ProjectMilestone, ProjectStatus, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import ProgressBar from '../../components/ui/ProgressBar';
import Modal from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { useToast } from '../../components/ui/Toast';
import ProjectForm from './ProjectForm';
import TaskCard from '../../components/tasks/TaskCard';
import { resolveLearningTrack } from '../learning/learningTracks';
import LinkedVideosWidget from '../../components/video/LinkedVideosWidget';
import { youtubeThumbUrl, type UniversityVideoItem } from '../../services/videoHub';

type Tab = 'overview' | 'tasks' | 'milestones' | 'videos' | 'progress' | 'activity' | 'resources' | 'technologies' | 'notes' | 'settings';

interface TeamMemberItem {
  name: string;
  email?: string;
}

const META_LINE_RE = /^(?:Budget:|Team:|Visibility:)/i;

function parseProjectMeta(p: Project | null): {
  budget: number;
  team: TeamMemberItem[];
  visibility: string | null;
  cleanNotes: string;
} {
  if (!p) return { budget: 0, team: [], visibility: null, cleanNotes: '' };

  let budget = typeof p.estimated_budget === 'number' && !Number.isNaN(p.estimated_budget) ? p.estimated_budget : 0;
  let team: TeamMemberItem[] = Array.isArray(p.team_members) ? p.team_members.filter((m) => m?.name || m?.email) : [];
  let visibility: string | null = null;

  const rawNotes = p.notes ?? '';
  const keptLines: string[] = [];

  for (const line of rawNotes.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      keptLines.push(line);
      continue;
    }
    if (META_LINE_RE.test(trimmed)) {
      const segments = trimmed.split(/\s*·\s*/);
      for (const seg of segments) {
        const bMatch = seg.match(/^Budget:\s*\$?\s*([\d,.]+)/i);
        if (bMatch && budget === 0) {
          const parsed = Number(bMatch[1].replace(/,/g, ''));
          if (!Number.isNaN(parsed)) budget = parsed;
        }
        const tMatch = seg.match(/^Team:\s*(.+)$/i);
        if (tMatch && team.length === 0) {
          team = tMatch[1]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((name) => ({ name }));
        }
        const vMatch = seg.match(/^Visibility:\s*(.+)$/i);
        if (vMatch) visibility = vMatch[1].trim();
      }
    } else {
      keptLines.push(line);
    }
  }

  return {
    budget,
    team,
    visibility,
    cleanNotes: keptLines.join('\n').trim(),
  };
}

function buildUpdatedNotes(
  existingNotes: string | null,
  overrides: { budget?: number; team?: TeamMemberItem[]; cleanNotes?: string },
): string | null {
  const existing = parseProjectMeta({ notes: existingNotes } as Project);
  const nextClean = overrides.cleanNotes !== undefined ? overrides.cleanNotes.trim() : existing.cleanNotes;
  const nextBudget = overrides.budget !== undefined ? overrides.budget : existing.budget;
  const nextTeam = overrides.team !== undefined ? overrides.team : existing.team;
  const nextVis = existing.visibility;

  const metaParts: string[] = [];
  if (nextBudget > 0) metaParts.push(`Budget: $${nextBudget}`);
  if (nextTeam.length > 0) metaParts.push(`Team: ${nextTeam.map((m) => m.name || m.email || '').filter(Boolean).join(', ')}`);
  if (nextVis) metaParts.push(`Visibility: ${nextVis}`);

  const blocks: string[] = [];
  if (nextClean) blocks.push(nextClean);
  if (metaParts.length > 0) blocks.push(metaParts.join(' · '));
  return blocks.join('\n\n') || null;
}

function getCategoryVisual(category: string): { icon: string; typeLabel: string } {
  const c = (category || 'General').toLowerCase();
  if (c.includes('edu') || c.includes('learn') || c.includes('academ') || c.includes('course')) {
    return { icon: 'bi-mortarboard-fill', typeLabel: 'Education Project' };
  }
  if (c.includes('health') || c.includes('clinic') || c.includes('med') || c.includes('nurs') || c.includes('pharma')) {
    return { icon: 'bi-heart-pulse-fill', typeLabel: 'Health Science Project' };
  }
  if (c.includes('agri') || c.includes('crop') || c.includes('soil') || c.includes('farm') || c.includes('livestock')) {
    return { icon: 'bi-tree-fill', typeLabel: 'Agricultural Project' };
  }
  if (c.includes('research') || c.includes('lab') || c.includes('science') || c.includes('paper')) {
    return { icon: 'bi-eyedropper', typeLabel: 'Research Project' };
  }
  if (c.includes('ai') || c.includes('ml') || c.includes('data')) {
    return { icon: 'bi-cpu-fill', typeLabel: 'AI & Data Project' };
  }
  if (c.includes('dev') || c.includes('web') || c.includes('app') || c.includes('soft') || c.includes('tech')) {
    return { icon: 'bi-code-slash', typeLabel: 'Development Project' };
  }
  if (c.includes('business') || c.includes('client') || c.includes('startup')) {
    return { icon: 'bi-briefcase-fill', typeLabel: 'Business Project' };
  }
  if (c.includes('design') || c.includes('ui')) {
    return { icon: 'bi-palette-fill', typeLabel: 'Design Project' };
  }
  return { icon: 'bi-folder-fill', typeLabel: `${category || 'General'} Project` };
}

function getStatusPillStyle(status: ProjectStatus): { bg: string; color: string; icon: string } {
  switch (status) {
    case 'In Progress':
      return { bg: '#dcfce7', color: '#15803d', icon: 'bi-play-circle-fill' };
    case 'Completed':
      return { bg: '#dbeafe', color: '#1d4ed8', icon: 'bi-check-circle-fill' };
    case 'Planning':
      return { bg: '#e0f2fe', color: '#0369a1', icon: 'bi-compass-fill' };
    case 'In Review':
      return { bg: '#fef3c7', color: '#b45309', icon: 'bi-eye-fill' };
    case 'On Hold':
      return { bg: '#ffedd5', color: '#c2410c', icon: 'bi-pause-circle-fill' };
    case 'Archived':
      return { bg: '#f1f5f9', color: '#475569', icon: 'bi-archive-fill' };
    default:
      return { bg: '#f3e8ff', color: '#7e22ce', icon: 'bi-lightbulb-fill' };
  }
}

function getPriorityPillStyle(priority: Priority): { bg: string; color: string; icon: string } {
  switch (priority) {
    case 'Critical':
      return { bg: '#fee2e2', color: '#dc2626', icon: 'bi-exclamation-circle-fill' };
    case 'High':
      return { bg: '#ffedd5', color: '#ea580c', icon: 'bi-flag-fill' };
    case 'Medium':
      return { bg: '#fef9c3', color: '#a16207', icon: 'bi-dash-circle-fill' };
    default:
      return { bg: '#dcfce7', color: '#15803d', icon: 'bi-arrow-down-circle-fill' };
  }
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDurationMinutes(mins: number): string {
  if (!mins || mins <= 0) return '0 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h} hr${h === 1 ? '' : 's'}`;
}

function computeEstimatedDuration(start: string | null, deadline: string | null): string {
  if (!start || !deadline) return 'Not set';
  const s = new Date(start.length === 10 ? `${start}T12:00:00` : start);
  const e = new Date(deadline.length === 10 ? `${deadline}T12:00:00` : deadline);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 'Not set';
  const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
  if (days < 14) return `${days} day${days === 1 ? '' : 's'}`;
  const weeks = Math.round(days / 7);
  if (days < 60) return `${weeks} week${weeks === 1 ? '' : 's'} (${days}d)`;
  const months = Math.max(1, Math.round(days / 30));
  return `~${months} month${months === 1 ? '' : 's'}`;
}

function computeProjectHealth(p: Project, completedTasks: number, totalTasks: number): {
  label: string;
  message: string;
  badgeBg: string;
  badgeColor: string;
  variant: 'success' | 'info' | 'warning' | 'danger' | 'muted';
  icon: string;
} {
  if (p.status === 'Completed') {
    return {
      label: 'Completed',
      message: 'This project is complete. Great work!',
      badgeBg: '#dbeafe',
      badgeColor: '#1d4ed8',
      variant: 'info',
      icon: 'bi-patch-check-fill',
    };
  }
  if (p.status === 'On Hold' || p.status === 'Archived') {
    return {
      label: p.status,
      message: 'This project is currently paused. Resume anytime.',
      badgeBg: '#f1f5f9',
      badgeColor: '#475569',
      variant: 'muted',
      icon: 'bi-pause-circle-fill',
    };
  }
  if (p.deadline) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(p.deadline.length === 10 ? `${p.deadline}T12:00:00` : p.deadline);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        label: 'Overdue',
        message: `Deadline passed ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'} ago. Review tasks or adjust timeline.`,
        badgeBg: '#fee2e2',
        badgeColor: '#dc2626',
        variant: 'danger',
        icon: 'bi-exclamation-triangle-fill',
      };
    }
    if (diffDays <= 3 && Number(p.progress) < 75) {
      return {
        label: 'At Risk',
        message: `Due in ${diffDays === 0 ? 'today' : `${diffDays} day${diffDays === 1 ? '' : 's'}`} — focus on completing remaining tasks.`,
        badgeBg: '#fef3c7',
        badgeColor: '#b45309',
        variant: 'warning',
        icon: 'bi-clock-history',
      };
    }
  }
  const extra = totalTasks > 0 ? ` (${completedTasks}/${totalTasks} tasks done)` : '';
  return {
    label: 'On Track',
    message: `Your project is on track. Keep going!${extra}`,
    badgeBg: '#dcfce7',
    badgeColor: '#15803d',
    variant: 'success',
    icon: 'bi-check-circle-fill',
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProjectDetailPage({ id }: { id: string }) {
  return (
    <ProtectedRoute>
      <ProjectDetailPageContent id={id} />
    </ProtectedRoute>
  );
}

function ProjectDetailPageContent({ id }: { id: string }) {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const isTech = track === 'tech';

  const project = useApiData<Project>(`/api/projects/${id}`);
  const milestones = useApiList<ProjectMilestone>('/api/milestones', { project_id: id, page_size: 100, sort: 'due_date', dir: 'asc' }, [id]);
  const tasks = useApiList<Task>('/api/tasks', { project_id: id, page_size: 100 }, [id]);
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 30 });
  const projectVideos = useApiList<UniversityVideoItem>('/api/university', { item_type: 'video', entity_type: 'project', entity_id: id }, [id]);

  const [tab, setTab] = useState<Tab>('overview');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    const valid: Tab[] = ['overview', 'tasks', 'milestones', 'videos', 'progress', 'activity', 'resources', 'technologies', 'notes', 'settings'];
    if (requested && valid.includes(requested as Tab)) {
      setTab(requested as Tab);
    }
  }, []);
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Interactive quick-add states
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');

  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const [timelineEditorOpen, setTimelineEditorOpen] = useState(false);
  const [startDateInput, setStartDateInput] = useState('');
  const [deadlineInput, setDeadlineInput] = useState('');

  const [memberEditorOpen, setMemberEditorOpen] = useState(false);
  const [memberInput, setMemberInput] = useState('');

  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const [notesDraft, setNotesDraft] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);

  const [manualProgress, setManualProgress] = useState<number | ''>('');
  const [github, setGithub] = useState<Record<string, unknown> | null>(null);
  const [githubChecked, setGithubChecked] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [localLogoPreview, setLocalLogoPreview] = useState<string | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);

  const toast = useToast();
  const p = project.data;
  const resolvedLogoUrl = useProjectImageUrl(p?.project_image);
  const logoUrl = localLogoPreview || resolvedLogoUrl;

  const meta = useMemo(() => parseProjectMeta(p), [p]);
  const teamMembers = meta.team;
  const estimatedBudget = meta.budget;

  const repoMatch = p?.repository_url?.match(/github\.com\/([^/]+)\/([^/#?]+)/);

  // Sync notes draft & date inputs when project loads
  useEffect(() => {
    if (!p) return;
    setStartDateInput(p.start_date ? p.start_date.slice(0, 10) : '');
    setDeadlineInput(p.deadline ? p.deadline.slice(0, 10) : '');
    setBudgetInput(estimatedBudget > 0 ? String(estimatedBudget) : '');
    if (!notesDirty) {
      setNotesDraft(meta.cleanNotes);
    }
  }, [p, estimatedBudget, meta.cleanNotes, notesDirty]);

  // Reset local preview when project changes
  useEffect(() => {
    setLocalLogoPreview(null);
  }, [p?.id, p?.project_image]);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !p) return;
    try {
      setUploadingLogo(true);
      const uploaded = await uploadAndSaveProjectImage(p.id, file);
      setLocalLogoPreview(uploaded.previewUrl);
      toast.success('Project profile image updated');
      await project.reload();
    } catch (err) {
      toast.error('Could not upload image', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingLogo(false);
    }
  }

  // Automatically fetch GitHub repo metadata when user visits Links & GitHub tab
  useEffect(() => {
    if (tab !== 'resources' || githubChecked || !repoMatch) return;
    setGithubChecked(true);
    void api
      .get<Record<string, unknown>>(`/api/github/repo/${repoMatch[1]}/${repoMatch[2].replace(/\.git$/, '')}`)
      .then(setGithub)
      .catch(() => setGithub(null));
  }, [tab, githubChecked, repoMatch]);

  const tabItems = useMemo(
    (): { key: Tab; label: string; icon: string; count?: number }[] => [
      { key: 'overview', label: 'Overview', icon: 'bi-house-door-fill' },
      { key: 'tasks', label: 'Tasks', icon: 'bi-check2-square', count: tasks.items.length },
      { key: 'milestones', label: 'Milestones', icon: 'bi-flag-fill', count: milestones.items.length },
      { key: 'videos', label: 'Videos', icon: 'bi-youtube', count: projectVideos.items.length },
      { key: 'progress', label: 'Progress', icon: 'bi-bar-chart-fill' },
      { key: 'activity', label: 'Activity', icon: 'bi-lightning-charge-fill' },
      { key: 'resources', label: isTech ? 'Links & GitHub' : 'Links & Resources', icon: 'bi-link-45deg' },
      { key: 'technologies', label: isTech ? 'Technologies' : 'Tools & Methods', icon: isTech ? 'bi-cpu-fill' : 'bi-tools' },
      { key: 'notes', label: 'Notes', icon: 'bi-journal-text' },
      { key: 'settings', label: 'Settings', icon: 'bi-gear-fill' },
    ],
    [isTech, tasks.items.length, milestones.items.length, projectVideos.items.length],
  );

  const totalLoggedMinutes = useMemo(() => {
    const projectLogged = Number(p?.actual_minutes) || 0;
    const tasksLogged = tasks.items.reduce((sum, t) => sum + (Number(t.actual_minutes) || 0), 0);
    return projectLogged + tasksLogged;
  }, [p?.actual_minutes, tasks.items]);

  const completedTasksCount = useMemo(
    () => tasks.items.filter((t) => t.status === 'Completed').length,
    [tasks.items],
  );

  const completedMilestonesCount = useMemo(
    () => milestones.items.filter((m) => m.completed).length,
    [milestones.items],
  );

  const taskIds = useMemo(() => tasks.items.map((t) => t.id), [tasks.items]);
  const taskSelection = useMultiSelect(taskIds);
  const [bulkDeletingTasks, setBulkDeletingTasks] = useState(false);

  async function deleteSelectedProjectTasks() {
    if (taskSelection.count === 0) return;
    try {
      setBulkDeletingTasks(true);
      const res = await bulkDeleteItems('tasks', taskSelection.selectedIds);
      taskSelection.clear();
      toast.success(`Moved ${res.deleted} task${res.deleted === 1 ? '' : 's'} to Recycle Bin`);
      await tasks.reload();
      await project.reload();
    } catch (err) {
      toast.error('Could not delete selected tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkDeletingTasks(false);
    }
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!milestoneTitle.trim()) return;
    setBusy(true);
    try {
      await api.post('/api/milestones', {
        project_id: id,
        title: milestoneTitle.trim(),
        due_date: milestoneDue || null,
      });
      setMilestoneTitle('');
      setMilestoneDue('');
      toast.success('Milestone added');
      await milestones.reload();
      await project.reload();
    } catch (err) {
      toast.error('Could not add milestone', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function toggleMilestone(m: ProjectMilestone) {
    try {
      await api.patch(`/api/milestones/${m.id}`, { completed: !m.completed });
      await milestones.reload();
      await project.reload();
    } catch (err) {
      toast.error('Could not update milestone', err instanceof Error ? err.message : undefined);
    }
  }

  async function addTask(e: React.FormEvent, titleValue = taskTitle, onReset?: () => void) {
    e.preventDefault();
    if (!titleValue.trim()) return;
    setBusy(true);
    try {
      await api.post('/api/tasks', {
        title: titleValue.trim(),
        project_id: id,
        category: p?.category || 'General',
      });
      if (onReset) onReset();
      else setTaskTitle('');
      toast.success('Task added');
      await tasks.reload();
      await project.reload();
    } catch (err) {
      toast.error('Could not add task', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(values: Record<string, unknown>) {
    setBusy(true);
    setFormError(null);
    try {
      await api.patch(`/api/projects/${id}`, values);
      toast.success('Project saved');
      setEditOpen(false);
      await project.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  async function saveTimeline(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, {
        start_date: startDateInput || null,
        deadline: deadlineInput || null,
      });
      toast.success('Timeline updated');
      setTimelineEditorOpen(false);
      await project.reload();
    } catch (err) {
      toast.error('Could not update timeline', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function addTags(e: React.FormEvent) {
    e.preventDefault();
    if (!p || !tagInput.trim()) return;
    const incoming = tagInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    const nextTags = [...new Set([...(p.technologies ?? []), ...incoming])];
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { technologies: nextTags });
      setTagInput('');
      toast.success('Tags updated');
      await project.reload();
    } catch (err) {
      toast.error('Could not update tags', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function removeTag(tagToRemove: string) {
    if (!p) return;
    const nextTags = (p.technologies ?? []).filter((t) => t !== tagToRemove);
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { technologies: nextTags });
      toast.success('Tag removed');
      await project.reload();
    } catch (err) {
      toast.error('Could not remove tag', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function addTeamMember(e: React.FormEvent) {
    e.preventDefault();
    if (!p || !memberInput.trim()) return;
    const name = memberInput.trim();
    if (teamMembers.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
      setMemberInput('');
      return;
    }
    const nextTeam = [...teamMembers, { name }];
    const nextNotes = buildUpdatedNotes(p.notes, { team: nextTeam });
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { notes: nextNotes });
      setMemberInput('');
      toast.success('Team member added');
      await project.reload();
    } catch (err) {
      toast.error('Could not add member', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function removeTeamMember(nameToRemove: string) {
    if (!p) return;
    const nextTeam = teamMembers.filter((m) => m.name !== nameToRemove);
    const nextNotes = buildUpdatedNotes(p.notes, { team: nextTeam });
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { notes: nextNotes });
      toast.success('Team member removed');
      await project.reload();
    } catch (err) {
      toast.error('Could not remove member', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    const parsed = Math.max(0, Number(budgetInput.replace(/[^0-9.]/g, '')) || 0);
    const nextNotes = buildUpdatedNotes(p.notes, { budget: parsed });
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { notes: nextNotes });
      setBudgetEditorOpen(false);
      toast.success('Estimated budget saved');
      await project.reload();
    } catch (err) {
      toast.error('Could not save budget', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    const nextNotes = buildUpdatedNotes(p.notes, { cleanNotes: notesDraft });
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}`, { notes: nextNotes });
      setNotesDirty(false);
      toast.success('Project notes saved');
      await project.reload();
    } catch (err) {
      toast.error('Could not save notes', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveProgress(e: React.FormEvent) {
    e.preventDefault();
    if (manualProgress === '') return;
    setBusy(true);
    try {
      await api.patch(`/api/projects/${id}/progress`, { progress: Number(manualProgress) });
      toast.success('Manual progress saved');
      await project.reload();
    } catch (err) {
      toast.error('Could not save progress', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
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
        project_image: p.project_image,
        technologies: p.technologies ?? [],
        notes: p.notes,
      });
      toast.success('Project duplicated', 'Tasks and milestones are not copied.');
      window.location.replace(`/projects/${copy.id}`);
    } catch (err) {
      toast.error('Could not duplicate project', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  const catVis = getCategoryVisual(p?.category ?? 'General');
  const statusStyle = p ? getStatusPillStyle(p.status) : getStatusPillStyle('Planning');
  const priorityStyle = p ? getPriorityPillStyle(p.priority) : getPriorityPillStyle('Medium');
  const progressPct = Math.min(100, Math.max(0, Math.round(Number(p?.progress) || 0)));
  const health = p ? computeProjectHealth(p, completedTasksCount, tasks.items.length) : null;
  const durationLabel = p ? computeEstimatedDuration(p.start_date, p.deadline) : 'Not set';

  return (
    <AppShell
      title={p?.name ?? 'Project'}
      subtitle={p?.category}
      breadcrumbs={['Projects', p?.name ?? id]}
      hideHeader
    >
      {/* Top Breadcrumb + Action Pills */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <nav aria-label="Breadcrumb" className="proj-detail-breadcrumb">
          <a href="/dashboard">Home</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.68rem' }} />
          <a href="/projects">Projects</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.68rem' }} />
          <span className="crumb-current">{p?.name ?? 'Project'}</span>
        </nav>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <a
            href={`/tracker?addProject=${id}`}
            className="proj-action-pill text-decoration-none"
            title="Track daily work on this project"
          >
            <i className="bi bi-calendar2-check-fill text-success" />
            <span>Track Daily</span>
          </a>
          <button
            type="button"
            className="proj-action-pill"
            disabled={!p}
            onClick={() => setEditOpen(true)}
          >
            <i className="bi bi-pencil-fill" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            className="proj-action-pill"
            title="Duplicate project"
            disabled={busy || !p}
            onClick={() => void duplicateProject()}
          >
            <i className="bi bi-files" />
            <span>Duplicate</span>
          </button>
          <ConfirmDialog
            title="Move project to Recycle Bin?"
            message="This project and its milestones will be moved to your Recycle Bin, where you can restore them anytime."
            danger
            confirmLabel="Move to Recycle Bin"
            onConfirm={async () => {
              await api.del(`/api/projects/${id}`);
              window.location.replace('/projects');
            }}
            trigger={(open) => (
              <button type="button" className="proj-action-pill proj-action-pill-danger" disabled={!p} onClick={open}>
                <i className="bi bi-trash-fill" />
                <span>Delete</span>
              </button>
            )}
          />
        </div>
      </div>

      {project.loading ? (
        <LoadingSkeleton rows={8} />
      ) : project.error || !p ? (
        <ErrorBanner error={project.error ?? 'Project not found'} onRetry={() => void project.reload()} />
      ) : (
        <>
          {/* Hero Header Row */}
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
            <div className="d-flex align-items-start gap-3 flex-grow-1" style={{ minWidth: 0 }}>
              <div className="proj-detail-logo-wrap">
                <input
                  ref={logoFileRef}
                  type="file"
                  accept={PROJECT_IMAGE_ACCEPT}
                  className="d-none"
                  onChange={(e) => void handleLogoUpload(e)}
                />
                <button
                  type="button"
                  className={`proj-detail-logo proj-detail-logo-btn ${uploadingLogo ? 'is-uploading' : ''}`}
                  disabled={uploadingLogo}
                  onClick={() => logoFileRef.current?.click()}
                  title="Click to upload or change project profile image"
                  aria-label="Upload or change project profile image"
                >
                  {logoUrl ? <img src={logoUrl} alt={`${p.name} logo`} /> : <i className={`bi ${catVis.icon}`} />}
                  <span className="proj-detail-logo-overlay">
                    <i className={`bi ${uploadingLogo ? 'bi-arrow-repeat' : 'bi-camera-fill'}`} style={{ fontSize: '1.1rem' }} />
                    <span>{uploadingLogo ? 'Saving…' : logoUrl ? 'Change' : 'Set Photo'}</span>
                  </span>
                </button>
                <span className="proj-detail-logo-badge" aria-hidden="true">
                  <i className="bi bi-camera-fill" />
                </span>
              </div>

              <div style={{ minWidth: 0 }}>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h1 className="mb-0 fw-bold" style={{ fontSize: 'clamp(1.35rem, 2.4vw, 1.85rem)', letterSpacing: '-0.02em' }}>
                    {p.name}
                  </h1>
                  <i
                    className="bi bi-check-circle-fill"
                    style={{ color: '#84cc16', fontSize: '1.2rem' }}
                    title="Active project"
                    aria-hidden="true"
                  />
                </div>

                <div className="text-muted-ayuob fw-medium" style={{ fontSize: '0.92rem' }}>
                  {p.category}
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                  <span
                    className="proj-meta-pill"
                    style={{ background: statusStyle.bg, color: statusStyle.color }}
                  >
                    <i className={`bi ${statusStyle.icon}`} />
                    {p.status}
                  </span>
                  <span
                    className="proj-meta-pill"
                    style={{ background: priorityStyle.bg, color: priorityStyle.color }}
                  >
                    <i className={`bi ${priorityStyle.icon}`} />
                    {p.priority}
                  </span>
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2 mt-2 small text-muted-ayuob">
                  <span className="d-inline-flex align-items-center gap-1">
                    <i className="bi bi-calendar3" />
                    {p.start_date ? formatShortDate(p.start_date) : 'No start date'}
                  </span>
                  <span style={{ opacity: 0.4 }}>|</span>
                  <span className="d-inline-flex align-items-center gap-1">
                    <i className="bi bi-flag-fill" />
                    {p.deadline ? formatShortDate(p.deadline) : 'No deadline'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Project Progress Card */}
            <div className="proj-detail-progress-box">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="fw-bold" style={{ fontSize: '0.9rem' }}>Project Progress</span>
                <span className="fw-bold" style={{ fontSize: '0.95rem' }}>{progressPct}%</span>
              </div>
              <div
                className="proj-detail-progress-track"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Project progress"
              >
                <div className="proj-detail-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div className="d-flex justify-content-between align-items-center mt-2" style={{ fontSize: '0.73rem' }}>
                <span className="text-muted-ayuob text-capitalize">
                  Mode: {p.progress_mode.replace('_', ' ')}
                </span>
                <button
                  type="button"
                  className="btn btn-link p-0 text-decoration-none fw-semibold"
                  style={{ fontSize: '0.73rem', color: '#4d7c0f' }}
                  onClick={() => setTab('progress')}
                >
                  Adjust →
                </button>
              </div>
            </div>
          </div>

          {/* 5-Card Horizontal KPI Strip */}
          <div className="proj-detail-kpi-grid mb-3">
            <div className="proj-detail-kpi">
              <span className="proj-detail-kpi-ico" style={{ background: '#dbeafe', color: '#2563eb' }}>
                <i className="bi bi-clock" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="proj-detail-kpi-val">{formatDurationMinutes(totalLoggedMinutes)}</div>
                <div className="proj-detail-kpi-label">Total Logged Time</div>
              </div>
            </div>

            <button
              type="button"
              className="proj-detail-kpi"
              onClick={() => {
                setTab('overview');
                setBudgetEditorOpen(true);
              }}
              title="Click to update estimated budget"
            >
              <span className="proj-detail-kpi-ico" style={{ background: '#dcfce7', color: '#16a34a' }}>
                <i className="bi bi-currency-dollar" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="proj-detail-kpi-val">${estimatedBudget.toLocaleString()}</div>
                <div className="proj-detail-kpi-label">Estimated Budget</div>
              </div>
            </button>

            <button type="button" className="proj-detail-kpi" onClick={() => setTab('tasks')}>
              <span className="proj-detail-kpi-ico" style={{ background: '#ede9fe', color: '#7c3aed' }}>
                <i className="bi bi-check-circle-fill" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="proj-detail-kpi-val">{tasks.items.length}</div>
                <div className="proj-detail-kpi-label">Tasks</div>
              </div>
            </button>

            <button type="button" className="proj-detail-kpi" onClick={() => setTab('milestones')}>
              <span className="proj-detail-kpi-ico" style={{ background: '#ffedd5', color: '#ea580c' }}>
                <i className="bi bi-flag-fill" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="proj-detail-kpi-val">{milestones.items.length}</div>
                <div className="proj-detail-kpi-label">Milestones</div>
              </div>
            </button>

            <button
              type="button"
              className="proj-detail-kpi"
              onClick={() => {
                setTab('overview');
                setMemberEditorOpen(true);
              }}
            >
              <span className="proj-detail-kpi-ico" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                <i className="bi bi-people-fill" />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="proj-detail-kpi-val">{teamMembers.length}</div>
                <div className="proj-detail-kpi-label">Team Members</div>
              </div>
            </button>
          </div>

          {/* Sleek Underline Tab Bar */}
          <div className="proj-detail-tabs mb-4" role="tablist" aria-label="Project sections">
            {tabItems.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`proj-detail-tab ${tab === t.key ? 'active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <i className={`bi ${t.icon}`} />
                <span>{t.label}</span>
                {typeof t.count === 'number' && t.count > 0 && (
                  <span className="proj-detail-tab-count">{t.count}</span>
                )}
              </button>
            ))}
          </div>

          {/* ================================================================
              TAB 1: OVERVIEW (2-Column Mockup Layout)
             ================================================================ */}
          {tab === 'overview' && (
            <div className="row g-3 align-items-start">
              {/* Left Main Column */}
              <div className="col-12 col-xl-8">
                <div className="dash-card">
                  {/* Project Description */}
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-3"
                      style={{ width: 32, height: 32, background: '#dcfce7', color: '#16a34a' }}
                    >
                      <i className="bi bi-file-earmark-text-fill" />
                    </span>
                    <h5 className="mb-0 fw-bold">Project Description</h5>
                  </div>

                  <div className="fw-bold small mb-2">About this project</div>
                  <p className="mb-0 text-body" style={{ lineHeight: 1.7, fontSize: '0.94rem', whiteSpace: 'pre-wrap' }}>
                    {p.description || 'No description yet. Click Edit to add your project overview, goals, and key deliverables.'}
                  </p>

                  <hr className="my-4" style={{ opacity: 0.12 }} />

                  {/* Key Details */}
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-3"
                      style={{ width: 32, height: 32, background: '#dcfce7', color: '#16a34a' }}
                    >
                      <i className="bi bi-card-checklist" />
                    </span>
                    <h5 className="mb-0 fw-bold">Key Details</h5>
                  </div>

                  <div className="row g-3">
                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Project Type</div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: '#eff6ff', color: '#1e3a8a' }}
                      >
                        <i className={`bi ${catVis.icon}`} />
                        {catVis.typeLabel}
                      </span>
                    </div>

                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Category</div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: '#ecfccb', color: '#3f6212' }}
                      >
                        <i className="bi bi-book-fill" />
                        {p.category}
                      </span>
                    </div>

                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Priority</div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: priorityStyle.bg, color: priorityStyle.color }}
                      >
                        <i className={`bi ${priorityStyle.icon}`} />
                        {p.priority}
                      </span>
                    </div>

                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Estimated Duration</div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-text)' }}
                      >
                        <i className="bi bi-clock" />
                        {durationLabel}
                      </span>
                    </div>

                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Status</div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: statusStyle.bg, color: statusStyle.color }}
                      >
                        <i className={`bi ${statusStyle.icon}`} />
                        {p.status}
                      </span>
                    </div>

                    <div className="col-12 col-sm-6">
                      <div className="small text-muted-ayuob fw-semibold mb-1">Budget (Optional)</div>
                      {budgetEditorOpen ? (
                        <form className="d-flex align-items-center gap-2" onSubmit={saveBudget}>
                          <div className="input-group input-group-sm" style={{ maxWidth: 160 }}>
                            <span className="input-group-text">$</span>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              className="form-control"
                              value={budgetInput}
                              onChange={(e) => setBudgetInput(e.target.value)}
                              placeholder="0"
                              autoFocus
                            />
                          </div>
                          <button type="submit" className="btn btn-sm btn-accent" disabled={busy}>Save</button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setBudgetEditorOpen(false)}>Cancel</button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          className="proj-meta-pill border-0"
                          style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-text)', cursor: 'pointer' }}
                          onClick={() => setBudgetEditorOpen(true)}
                          title="Click to edit budget"
                        >
                          <i className="bi bi-currency-dollar" />
                          <span>${estimatedBudget.toLocaleString()}</span>
                          <i className="bi bi-pencil ms-1 text-muted-ayuob" style={{ fontSize: '0.68rem' }} />
                        </button>
                      )}
                    </div>
                  </div>

                  <hr className="my-4" style={{ opacity: 0.12 }} />

                  {/* Tags Footer */}
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <div className="d-flex align-items-center gap-2 fw-bold small">
                      <i className="bi bi-tag-fill" />
                      <span>Tags</span>
                    </div>
                    <button
                      type="button"
                      className="proj-soft-lime-btn"
                      onClick={() => setTagEditorOpen((v) => !v)}
                    >
                      <i className="bi bi-plus-lg" />
                      <span>{tagEditorOpen ? 'Done' : 'Add Tags'}</span>
                    </button>
                  </div>

                  {tagEditorOpen && (
                    <form className="d-flex gap-2 mb-3 mt-2" onSubmit={addTags}>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Add tags (comma separated, e.g. React, SaaS, Mobile)…"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        autoFocus
                      />
                      <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>Add</button>
                    </form>
                  )}

                  {p.technologies?.length ? (
                    <div className="d-flex flex-wrap gap-2 mt-2">
                      {p.technologies.map((tag) => (
                        <span
                          key={tag}
                          className="proj-meta-pill"
                          style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-text)', border: '1px solid var(--ayuob-border)' }}
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            className="btn-close"
                            style={{ width: 8, height: 8, fontSize: '0.55rem' }}
                            aria-label={`Remove ${tag}`}
                            onClick={() => void removeTag(tag)}
                          />
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="small text-muted-ayuob">No tags added yet.</div>
                  )}
                </div>
              </div>

              {/* Right Sidebar Column (4 Stacked Cards) */}
              <div className="col-12 col-xl-4 d-flex flex-column gap-3">
                {/* 1. Project Health */}
                {health && (
                  <div className="dash-card">
                    <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                      <div className="d-flex align-items-center gap-2 fw-bold">
                        <i className="bi bi-heart-pulse-fill" style={{ color: '#16a34a', fontSize: '1.05rem' }} />
                        <span>Project Health</span>
                      </div>
                      <span
                        className="proj-meta-pill"
                        style={{ background: health.badgeBg, color: health.badgeColor }}
                      >
                        <i className={`bi ${health.icon}`} />
                        {health.label}
                      </span>
                    </div>

                    <div className={`proj-health-banner health-${health.variant}`}>
                      <i className={`bi ${health.icon}`} style={{ fontSize: '1rem', flexShrink: 0 }} />
                      <span>{health.message}</span>
                    </div>
                  </div>
                )}

                {/* 1.5 Connected Project Videos Quick Card */}
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <div className="d-flex align-items-center gap-2 fw-bold">
                      <i className="bi bi-youtube text-danger" style={{ fontSize: '1.05rem' }} />
                      <span>Project Videos</span>
                      {projectVideos.items.length > 0 && (
                        <span className="badge rounded-pill bg-danger-subtle text-danger" style={{ fontSize: '0.68rem' }}>
                          {projectVideos.items.length}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none fw-bold small"
                      style={{ color: '#4d7c0f' }}
                      onClick={() => setTab('videos')}
                    >
                      {projectVideos.items.length > 0 ? 'Watch All →' : 'Connect →'}
                    </button>
                  </div>

                  {projectVideos.items.length > 0 ? (
                    <div className="d-flex flex-column gap-2">
                      {projectVideos.items.slice(0, 2).map((vid) => (
                        <button
                          key={vid.id}
                          type="button"
                          className="yt-playlist-item text-start w-100"
                          onClick={() => setTab('videos')}
                        >
                          <div className="yt-thumb-box">
                            {vid.youtube_id ? (
                              <img src={youtubeThumbUrl(vid.youtube_id)} alt={vid.title} />
                            ) : (
                              <i className="bi bi-play-btn-fill text-danger" />
                            )}
                          </div>
                          <div className="min-w-0 flex-grow-1">
                            <div className="fw-bold small text-truncate text-body">{vid.title}</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                              {vid.progress}% watched · {vid.auto_track_daily !== false ? 'Daily Auto-Track' : vid.status}
                            </div>
                          </div>
                        </button>
                      ))}
                      <button
                        type="button"
                        className="proj-soft-lime-btn w-100 justify-content-center"
                        onClick={() => setTab('videos')}
                      >
                        <i className="bi bi-play-circle-fill" />
                        <span>Open Video Player &amp; Sections</span>
                      </button>
                    </div>
                  ) : (
                    <div className="proj-empty-panel py-3">
                      <div className="mb-1 text-danger" style={{ fontSize: '1.65rem', lineHeight: 1 }}>
                        <i className="bi bi-play-btn-fill" />
                      </div>
                      <div className="fw-bold small mb-1">No project video linked</div>
                      <div className="text-muted-ayuob mb-2" style={{ fontSize: '0.74rem' }}>
                        Connect a YouTube video synced to Video Studio &amp; Daily Tracker.
                      </div>
                      <button type="button" className="proj-lime-btn" onClick={() => setTab('videos')}>
                        <i className="bi bi-plus-lg" />
                        <span>Connect Video</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Timeline */}
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <div className="d-flex align-items-center gap-2 fw-bold">
                      <i className="bi bi-calendar2-week-fill" style={{ color: '#2563eb', fontSize: '1rem' }} />
                      <span>Timeline</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none fw-bold small"
                      style={{ color: '#4d7c0f' }}
                      onClick={() => setTab('milestones')}
                    >
                      View Timeline →
                    </button>
                  </div>

                  {timelineEditorOpen ? (
                    <form onSubmit={saveTimeline} className="d-flex flex-column gap-2">
                      <div>
                        <label className="form-label small fw-semibold mb-1" htmlFor="tl-start">Start Date</label>
                        <input
                          id="tl-start"
                          type="date"
                          className="form-control form-control-sm"
                          value={startDateInput}
                          onChange={(e) => setStartDateInput(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label small fw-semibold mb-1" htmlFor="tl-deadline">Deadline</label>
                        <input
                          id="tl-deadline"
                          type="date"
                          className="form-control form-control-sm"
                          value={deadlineInput}
                          onChange={(e) => setDeadlineInput(e.target.value)}
                        />
                      </div>
                      <div className="d-flex justify-content-end gap-2 mt-1">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary rounded-pill"
                          onClick={() => setTimelineEditorOpen(false)}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>
                          Save Timeline
                        </button>
                      </div>
                    </form>
                  ) : p.start_date || p.deadline ? (
                    <div className="p-3 rounded-3" style={{ background: 'var(--ayuob-soft)' }}>
                      <div className="d-flex justify-content-between align-items-center small mb-2">
                        <span className="text-muted-ayuob">Start</span>
                        <span className="fw-semibold">{p.start_date ? formatShortDate(p.start_date) : 'Not set'}</span>
                      </div>
                      <div className="d-flex justify-content-between align-items-center small mb-2">
                        <span className="text-muted-ayuob">Deadline</span>
                        <span className="fw-semibold">{p.deadline ? formatShortDate(p.deadline) : 'Not set'}</span>
                      </div>
                      <div className="d-flex justify-content-between align-items-center small mb-3">
                        <span className="text-muted-ayuob">Duration</span>
                        <span className="fw-semibold">{durationLabel}</span>
                      </div>
                      <button
                        type="button"
                        className="proj-soft-lime-btn w-100 justify-content-center"
                        onClick={() => setTimelineEditorOpen(true)}
                      >
                        <i className="bi bi-calendar-event" />
                        <span>Update Timeline</span>
                      </button>
                    </div>
                  ) : (
                    <div className="proj-empty-panel">
                      <div className="mb-2" style={{ color: '#2563eb', fontSize: '1.85rem', lineHeight: 1 }}>
                        <i className="bi bi-calendar3" />
                      </div>
                      <div className="fw-bold small mb-1">No timeline set yet</div>
                      <div className="text-muted-ayuob mb-3" style={{ fontSize: '0.76rem' }}>
                        Add a start date and deadline to track your progress.
                      </div>
                      <button
                        type="button"
                        className="proj-lime-btn"
                        onClick={() => setTimelineEditorOpen(true)}
                      >
                        <i className="bi bi-plus-lg" />
                        <span>Set Timeline</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 3. Task Summary */}
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <div className="d-flex align-items-center gap-2 fw-bold">
                      <i className="bi bi-clipboard2-check-fill" style={{ color: '#2563eb', fontSize: '1rem' }} />
                      <span>Task Summary</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none fw-bold small"
                      style={{ color: '#4d7c0f' }}
                      onClick={() => setTab('tasks')}
                    >
                      View All →
                    </button>
                  </div>

                  {quickTaskOpen && (
                    <form
                      className="d-flex gap-2 mb-3"
                      onSubmit={(e) =>
                        void addTask(e, quickTaskTitle, () => {
                          setQuickTaskTitle('');
                          setQuickTaskOpen(false);
                        })
                      }
                    >
                      <input
                        className="form-control form-control-sm"
                        placeholder="Quick task title…"
                        value={quickTaskTitle}
                        onChange={(e) => setQuickTaskTitle(e.target.value)}
                        autoFocus
                      />
                      <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>Add</button>
                    </form>
                  )}

                  {tasks.items.length > 0 ? (
                    <div>
                      <div className="d-flex justify-content-between align-items-center small mb-2">
                        <span className="text-muted-ayuob">Completed</span>
                        <span className="fw-bold">{completedTasksCount} / {tasks.items.length}</span>
                      </div>
                      <div className="proj-detail-progress-track mb-3" style={{ height: 7 }}>
                        <div
                          className="proj-detail-progress-fill"
                          style={{
                            width: `${tasks.items.length ? Math.round((completedTasksCount / tasks.items.length) * 100) : 0}%`,
                          }}
                        />
                      </div>
                      <div className="d-flex flex-column gap-2 mb-3">
                        {tasks.items.slice(0, 3).map((t) => (
                          <a
                            key={t.id}
                            href={`/tasks/${t.id}`}
                            className="d-flex align-items-center justify-content-between gap-2 text-decoration-none p-2 rounded-3"
                            style={{ background: 'var(--ayuob-soft)', color: 'var(--ayuob-text)' }}
                          >
                            <span className="d-flex align-items-center gap-2 text-truncate small fw-medium">
                              <i
                                className={`bi ${t.status === 'Completed' ? 'bi-check-circle-fill text-success' : 'bi-circle text-muted-ayuob'}`}
                              />
                              <span className={t.status === 'Completed' ? 'text-decoration-line-through text-muted-ayuob text-truncate' : 'text-truncate'}>
                                {t.title}
                              </span>
                            </span>
                            <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                              {t.priority}
                            </span>
                          </a>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="proj-lime-btn w-100"
                        onClick={() => setQuickTaskOpen((v) => !v)}
                      >
                        <i className="bi bi-plus-lg" />
                        <span>Add Task</span>
                      </button>
                    </div>
                  ) : (
                    <div className="proj-empty-panel">
                      <div className="mb-2" style={{ color: '#2563eb', fontSize: '1.85rem', lineHeight: 1 }}>
                        <i className="bi bi-clipboard-check" />
                      </div>
                      <div className="fw-bold small mb-1">No tasks yet</div>
                      <div className="text-muted-ayuob mb-3" style={{ fontSize: '0.76rem' }}>
                        Create tasks to get things done.
                      </div>
                      <button
                        type="button"
                        className="proj-lime-btn"
                        onClick={() => setQuickTaskOpen(true)}
                      >
                        <i className="bi bi-plus-lg" />
                        <span>Add Task</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 4. Team Members */}
                <div className="dash-card">
                  <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                    <div className="d-flex align-items-center gap-2 fw-bold">
                      <i className="bi bi-people-fill" style={{ color: '#2563eb', fontSize: '1rem' }} />
                      <span>Team Members</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-link p-0 text-decoration-none fw-bold small"
                      style={{ color: '#4d7c0f' }}
                      onClick={() => setMemberEditorOpen((v) => !v)}
                    >
                      {memberEditorOpen ? 'Done' : 'Manage →'}
                    </button>
                  </div>

                  {memberEditorOpen && (
                    <form className="d-flex gap-2 mb-3" onSubmit={addTeamMember}>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Collaborator name…"
                        value={memberInput}
                        onChange={(e) => setMemberInput(e.target.value)}
                        autoFocus
                      />
                      <button type="submit" className="proj-lime-btn py-1 px-3" disabled={busy}>Add</button>
                    </form>
                  )}

                  {teamMembers.length > 0 ? (
                    <div>
                      <div className="d-flex flex-column gap-2 mb-3">
                        {teamMembers.map((m, idx) => (
                          <div
                            key={`${m.name}-${idx}`}
                            className="d-flex align-items-center justify-content-between gap-2 p-2 rounded-3"
                            style={{ background: 'var(--ayuob-soft)' }}
                          >
                            <div className="d-flex align-items-center gap-2 text-truncate">
                              <span className="new-proj-member-avatar new-proj-member-initials">
                                {getInitials(m.name || m.email || '?')}
                              </span>
                              <div className="text-truncate">
                                <div className="small fw-semibold text-truncate">{m.name || m.email}</div>
                                {m.email && m.name && (
                                  <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>
                                    {m.email}
                                  </div>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-sm btn-link text-danger p-1"
                              aria-label={`Remove ${m.name}`}
                              onClick={() => void removeTeamMember(m.name)}
                            >
                              <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }} />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="proj-lime-btn w-100"
                        onClick={() => setMemberEditorOpen(true)}
                      >
                        <i className="bi bi-plus-lg" />
                        <span>Add Member</span>
                      </button>
                    </div>
                  ) : (
                    <div className="proj-empty-panel d-flex flex-wrap align-items-center justify-content-between gap-3 text-start">
                      <div>
                        <div className="fw-bold small mb-0">No team members yet</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.74rem' }}>
                          Invite collaborators to work together.
                        </div>
                      </div>
                      <button
                        type="button"
                        className="proj-lime-btn"
                        onClick={() => setMemberEditorOpen(true)}
                      >
                        <i className="bi bi-plus-lg" />
                        <span>Add Member</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 2: TASKS
             ================================================================ */}
          {tab === 'tasks' && (
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <div className="d-flex align-items-center gap-2">
                  <h5 className="mb-0 fw-bold">Project Tasks</h5>
                  <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob">
                    {completedTasksCount} / {tasks.items.length} done
                  </span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <a className="btn btn-sm btn-outline-secondary rounded-pill" href="/tasks/new">
                    <i className="bi bi-plus-lg me-1" />Detailed Task
                  </a>
                  <a className="small fw-semibold text-decoration-none" style={{ color: '#4d7c0f' }} href={`/tasks?project=${id}`}>
                    Open in Tasks →
                  </a>
                </div>
              </div>

              <form className="d-flex flex-wrap gap-2 mb-3" onSubmit={(e) => void addTask(e)}>
                <input
                  className="form-control flex-grow-1"
                  style={{ minWidth: 220 }}
                  placeholder="Add a quick task to this project…"
                  aria-label="New task title"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
                <button className="proj-lime-btn" disabled={busy}>
                  <i className="bi bi-plus-lg" />
                  <span>Add Task</span>
                </button>
              </form>

              {tasks.loading ? (
                <LoadingSkeleton rows={4} />
              ) : tasks.items.length === 0 ? (
                <EmptyState
                  icon="bi-check2-square"
                  title="No tasks yet"
                  message="Add tasks above to break this project into actionable steps."
                />
              ) : (
                <>
                  <BulkSelectBar
                    totalVisible={tasks.items.length}
                    selection={taskSelection}
                    itemLabel="tasks"
                    busy={bulkDeletingTasks}
                    onDeleteSelected={deleteSelectedProjectTasks}
                    className="mb-3"
                  />
                  <div className="d-flex flex-column gap-2">
                    {tasks.items.map((t) => (
                      <TaskCard
                        key={t.id}
                        task={t}
                        selectable
                        selected={taskSelection.isSelected(t.id)}
                        onToggleSelect={taskSelection.toggle}
                        onChanged={() => {
                          void tasks.reload();
                          void project.reload();
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================================================================
              TAB 3: MILESTONES
             ================================================================ */}
          {tab === 'milestones' && (
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <div className="d-flex align-items-center gap-2">
                  <h5 className="mb-0 fw-bold">Milestones & Timeline</h5>
                  <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob">
                    {completedMilestonesCount} / {milestones.items.length} reached
                  </span>
                </div>
              </div>

              <form className="row g-2 mb-3" onSubmit={addMilestone}>
                <div className="col-12 col-md-7">
                  <input
                    className="form-control"
                    placeholder="Milestone title (e.g. Phase 1 Prototype Complete)…"
                    aria-label="New milestone title"
                    value={milestoneTitle}
                    onChange={(e) => setMilestoneTitle(e.target.value)}
                  />
                </div>
                <div className="col-12 col-md-3">
                  <input
                    type="date"
                    className="form-control"
                    aria-label="Milestone due date"
                    value={milestoneDue}
                    onChange={(e) => setMilestoneDue(e.target.value)}
                  />
                </div>
                <div className="col-12 col-md-2 d-grid">
                  <button className="proj-lime-btn" disabled={busy}>
                    <i className="bi bi-plus-lg" />
                    <span>Add</span>
                  </button>
                </div>
              </form>

              {milestones.loading ? (
                <LoadingSkeleton rows={3} />
              ) : milestones.items.length === 0 ? (
                <EmptyState
                  icon="bi-flag"
                  title="No milestones yet"
                  message="Break this project into measurable milestones with target dates."
                />
              ) : (
                <div className="d-flex flex-column gap-2">
                  {milestones.items.map((m) => (
                    <div
                      key={m.id}
                      className="d-flex align-items-center gap-3 p-3 rounded-3"
                      style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}
                    >
                      <input
                        className="form-check-input m-0"
                        type="checkbox"
                        checked={m.completed}
                        aria-label={`Toggle ${m.title}`}
                        onChange={() => void toggleMilestone(m)}
                      />
                      <div className="flex-grow-1">
                        <div className={`fw-semibold small ${m.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>
                          {m.title}
                        </div>
                        {m.due_date && (
                          <div className="text-muted-ayuob" style={{ fontSize: '0.74rem' }}>
                            <i className="bi bi-calendar3 me-1" />
                            Due {formatShortDate(m.due_date)}
                          </div>
                        )}
                      </div>
                      <ConfirmDialog
                        title="Delete milestone?"
                        message={`Remove “${m.title}”?`}
                        danger
                        onConfirm={async () => {
                          await api.del(`/api/milestones/${m.id}`);
                          await milestones.reload();
                          await project.reload();
                        }}
                        trigger={(open) => (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger border-0"
                            onClick={open}
                            aria-label="Delete milestone"
                          >
                            <i className="bi bi-trash" />
                          </button>
                        )}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              TAB 4: PROGRESS
             ================================================================ */}
          {tab === 'progress' && (
            <div className="row g-3">
              <div className="col-lg-7">
                <div className="dash-card">
                  <h5 className="fw-bold mb-3">Progress Tracking</h5>
                  <ProgressBar value={progressPct} label={p.name} />
                  <div className="small text-muted-ayuob mt-3 p-3 rounded-3" style={{ background: 'var(--ayuob-soft)' }}>
                    <strong>Calculation method:</strong>{' '}
                    {p.progress_mode === 'auto_tasks'
                      ? 'Completed tasks ÷ (all tasks except cancelled) × 100, recalculated automatically when tasks change.'
                      : p.progress_mode === 'auto_milestones'
                        ? 'Completed milestones ÷ all milestones × 100, recalculated automatically when milestones change.'
                        : 'Manual — only the owner-set percentage is used; automatic recalculation is disabled.'}
                  </div>
                </div>
              </div>
              <div className="col-lg-5">
                <div className="dash-card">
                  <h5 className="fw-bold mb-3">Set Manual Progress</h5>
                  <form onSubmit={saveProgress}>
                    <label className="form-label small fw-semibold" htmlFor="manual-progress">
                      Progress percentage (0–100)
                    </label>
                    <div className="input-group">
                      <input
                        id="manual-progress"
                        type="number"
                        min={0}
                        max={100}
                        className="form-control"
                        value={manualProgress}
                        onChange={(e) => setManualProgress(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder={String(progressPct)}
                      />
                      <button className="btn btn-primary-ayuob" type="submit" disabled={busy}>
                        Save
                      </button>
                    </div>
                    <div className="form-text mt-2">
                      Saving switches the project to manual mode so automatic triggers won&apos;t overwrite your value.
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 5: ACTIVITY
             ================================================================ */}
          {tab === 'activity' && (
            <div className="dash-card">
              <h5 className="fw-bold mb-3">Activity Timeline</h5>
              {activity.loading ? (
                <LoadingSkeleton rows={5} />
              ) : (() => {
                const relevant = activity.items.filter((a) => a.entity_id === id || a.metadata?.project_id === id);
                return relevant.length === 0 ? (
                  <EmptyState icon="bi-lightning-charge" title="No activity recorded" message="Project updates, tasks, and milestones will appear here." />
                ) : (
                  <div className="timeline">
                    {relevant.map((a) => (
                      <div className="timeline-item small" key={a.id}>
                        <span className="text-capitalize fw-semibold">
                          {a.action} {a.entity_type}
                        </span>
                        <div className="text-muted-ayuob">{new Date(a.created_at).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* ================================================================
              TAB 6: LINKS & GITHUB / RESOURCES
             ================================================================ */}
          {tab === 'resources' && (
            <div className="row g-3">
              <div className={isTech ? 'col-lg-6' : 'col-12'}>
                <div className="dash-card">
                  <div className="dash-card-head mb-3">
                    <h5 className="mb-0 fw-bold">Resources &amp; Links</h5>
                    <button type="button" className="proj-soft-lime-btn" onClick={() => setEditOpen(true)}>
                      <i className="bi bi-pencil" />
                      <span>Edit Links</span>
                    </button>
                  </div>
                  {[
                    [isTech ? 'Repository' : 'Primary Link / Archive', p.repository_url, 'bi-git'],
                    [isTech ? 'Live Deployment' : 'Published Output / Portal', p.deployment_url, 'bi-globe2'],
                    ['Documentation / Protocol', p.documentation_url, 'bi-file-earmark-richtext'],
                  ].map(([label, url, icon]) => (
                    <div
                      key={String(label)}
                      className="d-flex align-items-center justify-content-between gap-2 p-3 rounded-3 mb-2"
                      style={{ background: 'var(--ayuob-soft)' }}
                    >
                      <div className="d-flex align-items-center gap-3 text-truncate">
                        <i className={`bi ${icon} text-primary`} style={{ fontSize: '1.1rem' }} />
                        <div className="text-truncate">
                          <div className="small text-muted-ayuob fw-semibold">{label}</div>
                          <div className="small text-truncate">
                            {url ? (
                              <a href={String(url)} target="_blank" rel="noreferrer noopener" className="fw-semibold">
                                {String(url)}
                              </a>
                            ) : (
                              <span className="text-muted-ayuob">Not set</span>
                            )}
                          </div>
                        </div>
                      </div>
                      {url && (
                        <a
                          href={String(url)}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="btn btn-sm btn-outline-secondary rounded-pill"
                        >
                          Open
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {isTech && (
                <div className="col-lg-6">
                  <div className="dash-card">
                    <h5 className="fw-bold mb-3">
                      GitHub Activity <span className="small fw-normal text-muted-ayuob">· optional</span>
                    </h5>
                    {!repoMatch ? (
                      <EmptyState
                        icon="bi-github"
                        title="No linked repository"
                        message="Add a GitHub repository URL in Edit or Settings to see live repo stats."
                      />
                    ) : github ? (
                      <>
                        <h6 className="fw-bold">
                          <a href={String(github.html_url)} target="_blank" rel="noreferrer noopener">
                            {String(github.full_name)}
                          </a>
                        </h6>
                        <p className="small text-muted-ayuob">{String(github.description ?? '')}</p>
                        <div className="small fw-medium">
                          Language: {String(github.language ?? '—')} · ★ {String(github.stars ?? 0)}
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary rounded-pill mt-3"
                          onClick={() =>
                            void api
                              .get<{ message: string; date: string; author: string; html_url: string }[]>(
                                `/api/github/repo/${repoMatch[1]}/${repoMatch[2].replace(/\.git$/, '')}/commits`,
                              )
                              .then((commits) => toast.info(`Latest commit: ${commits[0]?.message ?? 'none'}`))
                              .catch((e) => toast.error('GitHub unavailable', e instanceof Error ? e.message : undefined))
                          }
                        >
                          Load latest commits
                        </button>
                      </>
                    ) : (
                      <EmptyState
                        icon="bi-github"
                        title="GitHub integration unavailable"
                        message="Configure GITHUB_TOKEN on the server to display repository data. Your links still work."
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              TAB: CONNECTED PROJECT VIDEOS (Embedded YouTube + Auto-Tracker)
             ================================================================ */}
          {tab === 'videos' && (
            <LinkedVideosWidget
              entityType="project"
              entityId={p.id}
              entityTitle={p.name}
              courseName={p.category}
              defaultSections={milestones.items.map((m) => m.title)}
              onProgressSynced={() => {
                void project.reload();
                void projectVideos.reload();
              }}
            />
          )}

          {/* ================================================================
              TAB 7: TECHNOLOGIES / TOOLS & METHODS
             ================================================================ */}
          {tab === 'technologies' && (
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <h5 className="mb-0 fw-bold">{isTech ? 'Technologies & Tags' : 'Tools, Methods & Tags'}</h5>
              </div>
              <form className="d-flex flex-wrap gap-2 mb-3" onSubmit={addTags}>
                <input
                  className="form-control flex-grow-1"
                  style={{ minWidth: 220 }}
                  placeholder={isTech ? 'Add technologies (e.g. TypeScript, Next.js, Postgres)…' : 'Add tools or methods (e.g. SPSS, Clinical Audit, Soil Testing)…'}
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                />
                <button type="submit" className="proj-lime-btn" disabled={busy}>
                  <i className="bi bi-plus-lg" />
                  <span>Add</span>
                </button>
              </form>
              {p.technologies?.length ? (
                <div className="d-flex flex-wrap gap-2">
                  {p.technologies.map((tech) => (
                    <span
                      key={tech}
                      className="proj-meta-pill"
                      style={{ background: '#eff6ff', color: '#1e3a8a', border: '1px solid #bfdbfe' }}
                    >
                      <span>{tech}</span>
                      <button
                        type="button"
                        className="btn-close"
                        style={{ width: 8, height: 8, fontSize: '0.55rem' }}
                        aria-label={`Remove ${tech}`}
                        onClick={() => void removeTag(tech)}
                      />
                    </span>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={isTech ? 'bi-cpu' : 'bi-tools'}
                  title={isTech ? 'No technologies listed' : 'No tools or methods listed'}
                  message="Add tags above to document the stack or methods used in this project."
                />
              )}
            </div>
          )}

          {/* ================================================================
              TAB 8: NOTES
             ================================================================ */}
          {tab === 'notes' && (
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <h5 className="mb-0 fw-bold">Project Notes</h5>
                {notesDirty && <span className="badge bg-warning-subtle text-warning-emphasis">Unsaved changes</span>}
              </div>
              <form onSubmit={saveNotes}>
                <textarea
                  rows={8}
                  className="form-control mb-3"
                  placeholder="Write meeting notes, key decisions, observations, or implementation details…"
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesDirty(true);
                  }}
                />
                <div className="d-flex justify-content-end">
                  <button type="submit" className="proj-lime-btn" disabled={busy || !notesDirty}>
                    <i className="bi bi-check2" />
                    <span>{busy ? 'Saving…' : 'Save Notes'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ================================================================
              TAB 9: SETTINGS
             ================================================================ */}
          {tab === 'settings' && (
            <div className="row g-3">
              <div className="col-lg-8">
                <div className="dash-card">
                  <h5 className="fw-bold mb-3">Project Settings</h5>
                  <ProjectForm initial={p} busy={busy} error={formError} onSubmit={saveEdit} />
                </div>
              </div>
              <div className="col-lg-4">
                <div className="dash-card">
                  <h5 className="fw-bold text-danger mb-2">Danger Zone</h5>
                  <p className="small text-muted-ayuob mb-3">
                    Deleting a project permanently removes its milestones. Linked tasks remain in your account as unassigned.
                  </p>
                  <ConfirmDialog
                    title="Move project to Recycle Bin?"
                    message="This project and its milestones will be moved to your Recycle Bin so you can restore them later if needed."
                    danger
                    confirmLabel="Move to Recycle Bin"
                    onConfirm={async () => {
                      await api.del(`/api/projects/${id}`);
                      window.location.replace('/projects');
                    }}
                    trigger={(open) => (
                      <button type="button" className="btn btn-danger btn-sm rounded-pill px-3" onClick={open}>
                        <i className="bi bi-trash me-1" />Delete Project
                      </button>
                    )}
                  />
                </div>
              </div>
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
