import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import type { Course, LearningPath, Project } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import ImportButton from '../../components/import/ImportButton';
import RestDaysModal from '../../components/tasks/RestDaysModal';
import {
  computeStreakWithRestProtection,
  formatWeeklyRestSummary,
  getRestDayReason,
  isRestDay,
  normalizeRestDaysConfig,
} from '../../services/restDays';
import { useToast } from '../../components/ui/Toast';

type TrackerItemType = 'project' | 'lesson' | 'habit';

interface HabitTracker {
  id: string;
  title: string;
  item_type: TrackerItemType;
  project_id: string | null;
  course_id: string | null;
  learning_path_id: string | null;
  color: string;
  assigned_days: number[];
  monthly_target: number;
  excluded_months?: string[];
  only_month?: string | null;
  active: boolean;
}

interface HabitTrackerLog {
  id: string;
  tracker_id: string;
  log_date: string;
  completed: boolean;
}

interface TrackerResponse {
  trackers: HabitTracker[];
  hidden_trackers?: HabitTracker[];
  logs: HabitTrackerLog[];
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const COLOR_PALETTE = ['#22c55e', '#2563eb', '#7c3aed', '#f59e0b', '#0ea5e9', '#ec4899'];

function localIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getDaysInMonth(year: number, monthIndex: number): Array<{ date: string; dayNum: number; dow: number }> {
  const count = new Date(year, monthIndex + 1, 0).getDate();
  return Array.from({ length: count }, (_, idx) => {
    const dt = new Date(year, monthIndex, idx + 1);
    return {
      date: localIsoDate(dt),
      dayNum: idx + 1,
      dow: dt.getDay(),
    };
  });
}

function formatAssignedSummary(days: number[]): string {
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return days.map((d) => DAY_LABELS[d]).join(', ');
}

export default function TrackerPage() {
  return (
    <ProtectedRoute>
      <TrackerPageContent />
    </ProtectedRoute>
  );
}

function TrackerPageContent() {
  const { settings } = useAuth();
  const toast = useToast();
  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );
  const [restModalOpen, setRestModalOpen] = useState(false);
  const todayIso = useMemo(() => localIsoDate(new Date()), []);
  const todayIsRest = useMemo(() => isRestDay(todayIso, restConfig), [todayIso, restConfig]);
  const todayRestReason = useMemo(() => getRestDayReason(todayIso, restConfig), [todayIso, restConfig]);
  const restSummaryText = useMemo(() => formatWeeklyRestSummary(restConfig), [restConfig]);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const monthKey = useMemo(() => getMonthKey(cursor), [cursor]);
  const monthDays = useMemo(() => getDaysInMonth(cursor.getFullYear(), cursor.getMonth()), [cursor]);

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [mobileDisplay, setMobileDisplay] = useState<'cards' | 'sheet'>('cards');
  const [mobileWeekIdx, setMobileWeekIdx] = useState(0);
  const [expandedMonthIds, setExpandedMonthIds] = useState<Record<string, boolean>>({});
  const [typeFilter, setTypeFilter] = useState<'all' | TrackerItemType>('all');
  const [search, setSearch] = useState('');

  const [trackers, setTrackers] = useState<HabitTracker[]>([]);
  const [hiddenTrackers, setHiddenTrackers] = useState<HabitTracker[]>([]);
  const [showHiddenDrawer, setShowHiddenDrawer] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HabitTracker | null>(null);
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const courses = useApiList<Course>('/api/learning/courses', { page_size: 200 });
  const paths = useApiList<LearningPath>('/api/learning/paths', { page_size: 200 });

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<TrackerItemType>('project');
  const [formTitle, setFormTitle] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formCourseId, setFormCourseId] = useState('');
  const [formPathId, setFormPathId] = useState('');
  const [formDays, setFormDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [formTarget, setFormTarget] = useState<number>(20);
  const [formColor, setFormColor] = useState<string>(COLOR_PALETTE[0]);
  const [formOnlyThisMonth, setFormOnlyThisMonth] = useState<boolean>(false);

  const loadMonth = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.get<TrackerResponse>('/api/tracker', { month: monthKey });
      setTrackers(data.trackers ?? []);
      setHiddenTrackers(data.hidden_trackers ?? []);
      const nextSet = new Set<string>();
      for (const log of data.logs ?? []) {
        if (log.completed) nextSet.add(`${log.tracker_id}:${log.log_date}`);
      }
      setCheckedKeys(nextSet);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load habit tracker');
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => {
    void loadMonth();
  }, [loadMonth]);

  // Support deep link /tracker?addProject=<id>
  useEffect(() => {
    if (typeof window === 'undefined' || !projects.items.length) return;
    const params = new URLSearchParams(window.location.search);
    const addProjectId = params.get('addProject');
    if (addProjectId) {
      const match = projects.items.find((p) => p.id === addProjectId);
      if (match) {
        setEditingId(null);
        setFormType('project');
        setFormProjectId(match.id);
        setFormTitle(match.name);
        setFormDays([1, 2, 3, 4, 5]);
        setFormTarget(20);
        setFormColor('#22c55e');
        setModalOpen(true);
        window.history.replaceState({}, '', '/tracker');
      }
    }
  }, [projects.items]);

  const monthWeeks = useMemo(() => {
    const chunks: Array<Array<{ date: string; dayNum: number; dow: number }>> = [];
    for (let i = 0; i < monthDays.length; i += 7) {
      chunks.push(monthDays.slice(i, i + 7));
    }
    return chunks;
  }, [monthDays]);

  // Auto-select the week containing today whenever the user switches months
  useEffect(() => {
    const todayIdx = monthDays.findIndex((d) => d.date === todayIso);
    setMobileWeekIdx(todayIdx >= 0 ? Math.floor(todayIdx / 7) : 0);
  }, [monthKey, monthDays, todayIso]);

  const activeMobileWeek = monthWeeks[Math.min(mobileWeekIdx, Math.max(0, monthWeeks.length - 1))] ?? monthDays.slice(0, 7);
  const isCurrentMonth = monthKey === getMonthKey(new Date());

  const visibleDays = useMemo(() => {
    if (viewMode === 'month') return monthDays;
    // Current 7-day week centered around today (if viewing current month) or first 7 days of viewed month
    const todayIdx = monthDays.findIndex((d) => d.date === todayIso);
    if (todayIdx >= 0) {
      const dow = monthDays[todayIdx].dow;
      const start = Math.max(0, todayIdx - dow);
      return monthDays.slice(start, Math.min(monthDays.length, start + 7));
    }
    return monthDays.slice(0, 7);
  }, [viewMode, monthDays, todayIso]);

  const visibleTrackers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trackers.filter((t) => {
      if (typeFilter !== 'all' && t.item_type !== typeFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [trackers, typeFilter, search]);

  const selection = useMultiSelect(useMemo(() => visibleTrackers.map((t) => t.id), [visibleTrackers]));

  const summary = useMemo(() => {
    const todayDow = new Date().getDay();
    let scheduledToday = 0;
    let doneToday = 0;
    let totalChecks = 0;
    let totalTarget = 0;
    let bestStreak = 0;

    for (const t of trackers) {
      totalTarget += t.monthly_target;
      if (!todayIsRest && t.assigned_days.includes(todayDow)) {
        scheduledToday += 1;
        if (checkedKeys.has(`${t.id}:${todayIso}`)) doneToday += 1;
      } else if (checkedKeys.has(`${t.id}:${todayIso}`)) {
        doneToday += 1;
      }
      for (const day of monthDays) {
        if (checkedKeys.has(`${t.id}:${day.date}`)) totalChecks += 1;
      }
      const st = computeStreakWithRestProtection(t.id, checkedKeys, todayIso, restConfig);
      if (st > bestStreak) bestStreak = st;
    }

    const monthlyPct = totalTarget > 0 ? Math.min(100, Math.round((totalChecks / totalTarget) * 100)) : 0;
    return { scheduledToday, doneToday, totalChecks, totalTarget, monthlyPct, bestStreak };
  }, [trackers, checkedKeys, monthDays, todayIso, todayIsRest, restConfig]);

  function openNewModal(defaultType: TrackerItemType = 'project') {
    setEditingId(null);
    setFormType(defaultType);
    setFormTitle('');
    setFormProjectId('');
    setFormCourseId('');
    setFormPathId('');
    setFormDays([0, 1, 2, 3, 4, 5, 6]);
    setFormTarget(Math.min(monthDays.length, 20));
    setFormColor(defaultType === 'lesson' ? '#2563eb' : defaultType === 'habit' ? '#7c3aed' : '#22c55e');
    setFormOnlyThisMonth(false);
    setModalOpen(true);
  }

  function openEditModal(t: HabitTracker) {
    setEditingId(t.id);
    setFormType(t.item_type);
    setFormTitle(t.title);
    setFormProjectId(t.project_id ?? '');
    setFormCourseId(t.course_id ?? '');
    setFormPathId(t.learning_path_id ?? '');
    setFormDays(t.assigned_days);
    setFormTarget(t.monthly_target);
    setFormColor(t.color);
    setFormOnlyThisMonth(Boolean(t.only_month));
    setModalOpen(true);
  }

  function toggleWeekday(day: number) {
    setFormDays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b);
      const safe = next.length ? next : [day];
      const scheduledInMonth = monthDays.filter((md) => safe.includes(md.dow)).length;
      setFormTarget(Math.max(1, scheduledInMonth));
      return safe;
    });
  }

  function applyDayPreset(days: number[]) {
    setFormDays(days);
    const scheduledInMonth = monthDays.filter((md) => days.includes(md.dow)).length;
    setFormTarget(Math.max(1, scheduledInMonth));
  }

  async function saveTracker(e: React.FormEvent) {
    e.preventDefault();
    const cleanedTitle = formTitle.trim();
    if (!cleanedTitle) {
      toast.error('Title is required');
      return;
    }
    try {
      setBusy(true);
      const payload = {
        title: cleanedTitle,
        item_type: formType,
        project_id: formType === 'project' && formProjectId ? formProjectId : null,
        course_id: formType === 'lesson' && formCourseId ? formCourseId : null,
        learning_path_id: formType === 'lesson' && formPathId ? formPathId : null,
        color: formColor,
        assigned_days: formDays,
        monthly_target: Math.min(31, Math.max(1, Number(formTarget) || 20)),
        only_month: formOnlyThisMonth ? monthKey : null,
      };
      if (editingId) {
        await api.patch(`/api/tracker/${editingId}`, payload);
        toast.success('Tracker updated', cleanedTitle);
      } else {
        await api.post('/api/tracker', payload);
        toast.success('Tracker added', cleanedTitle);
      }
      setModalOpen(false);
      await loadMonth();
    } catch (err) {
      toast.error('Could not save tracker', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function quickAddActiveProjects() {
    const existingProjectIds = new Set(
      [...trackers, ...hiddenTrackers].map((t) => t.project_id).filter(Boolean),
    );
    const candidates = projects.items.filter(
      (p) => !existingProjectIds.has(p.id) && !['Completed', 'Archived'].includes(p.status),
    );
    if (!candidates.length) {
      toast.info('All active projects are already in your tracker!');
      return;
    }
    try {
      setBusy(true);
      const weekdays = [1, 2, 3, 4, 5];
      const target = Math.max(1, monthDays.filter((d) => weekdays.includes(d.dow)).length);
      for (let i = 0; i < candidates.length; i += 1) {
        const p = candidates[i];
        await api.post('/api/tracker', {
          title: p.name,
          item_type: 'project',
          project_id: p.id,
          color: COLOR_PALETTE[i % COLOR_PALETTE.length],
          assigned_days: weekdays,
          monthly_target: target,
        });
      }
      toast.success(`Added ${candidates.length} active project${candidates.length === 1 ? '' : 's'} to tracker`);
      await loadMonth();
    } catch (err) {
      toast.error('Could not import projects', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCell(trackerId: string, logDate: string) {
    const key = `${trackerId}:${logDate}`;
    const nextCompleted = !checkedKeys.has(key);

    // Optimistic instant update like Google Sheets
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (nextCompleted) next.add(key);
      else next.delete(key);
      return next;
    });

    try {
      await api.post(`/api/tracker/${trackerId}/toggle`, { log_date: logDate, completed: nextCompleted });
    } catch (err) {
      // Revert on failure
      setCheckedKeys((prev) => {
        const next = new Set(prev);
        if (nextCompleted) next.delete(key);
        else next.add(key);
        return next;
      });
      toast.error('Could not save check-in', err instanceof Error ? err.message : undefined);
    }
  }

  async function confirmRemoveSingle(scope: 'month' | 'all') {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      setBusy(true);
      const url = scope === 'month' ? `/api/tracker/${target.id}?month=${monthKey}` : `/api/tracker/${target.id}`;
      await api.del(url);
      setDeleteTarget(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
      await loadMonth();
      toast.success(
        scope === 'month' ? `Moved to Recycle Bin (${monthLabel})` : 'Moved to Recycle Bin (All months)',
        scope === 'month'
          ? `"${target.title}" was removed from ${monthLabel} only. Other months stay untouched, and you can restore it from Recycle Bin.`
          : `"${target.title}" was moved to Recycle Bin across all months.`,
      );
    } catch (err) {
      toast.error('Could not remove tracker', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function restoreHiddenTracker(t: HabitTracker) {
    try {
      setBusy(true);
      await api.post(`/api/tracker/${t.id}/restore-month`, { month: monthKey });
      toast.success(`Restored to ${monthLabel}`, t.title);
      await loadMonth();
    } catch (err) {
      toast.error('Could not restore tracker', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelectedTrackers() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await api.post<{ deleted: number }>('/api/tracker/bulk-delete', {
        ids: selection.selectedIds,
        month: monthKey,
      });
      selection.clear();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
      toast.success(
        `Moved ${res.deleted} tracker${res.deleted === 1 ? '' : 's'} from ${monthLabel} to Recycle Bin`,
        'Other months were kept untouched. Restore anytime from Recycle Bin.',
      );
      await loadMonth();
    } catch (err) {
      toast.error('Could not delete selected trackers', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  function shiftMonth(delta: number) {
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const untrackedActiveProjectsCount = useMemo(() => {
    const trackedIds = new Set([...trackers, ...hiddenTrackers].map((t) => t.project_id).filter(Boolean));
    return projects.items.filter((p) => !trackedIds.has(p.id) && !['Completed', 'Archived'].includes(p.status)).length;
  }, [projects.items, trackers, hiddenTrackers]);

  return (
    <AppShell
      title="Project & Lesson Tracker"
      subtitle="Google Sheets–style daily checkbox tracker for projects, lessons, and habits."
      breadcrumbs={['Work Tracker']}
      hideHeader
    >
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="subpage-crumb">
        <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
        <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
        <span className="fw-semibold text-reset">Project &amp; Lesson Tracker</span>
      </nav>

      {/* Top Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span className="subpage-icon subpage-icon-green" aria-hidden="true">
            <i className="bi bi-calendar2-check-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">Project &amp; Lesson Tracker</h1>
            <p className="page-subtitle mb-0">
              Assign weekdays or monthly goals and check off every day you work — just like a habit spreadsheet.
            </p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {/* Desktop switcher */}
          <div className="view-switcher d-none d-md-inline-flex" role="group" aria-label="Tracker view">
            <button
              type="button"
              className={`view-switcher-btn ${viewMode === 'month' ? 'active' : ''}`}
              onClick={() => setViewMode('month')}
            >
              <i className="bi bi-grid-3x3-gap-fill" />
              <span>Month Sheet</span>
            </button>
            <button
              type="button"
              className={`view-switcher-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              <i className="bi bi-calendar-week" />
              <span>Week</span>
            </button>
          </div>

          {/* Mobile switcher: Native Cards (default) vs Full Sheet */}
          <div className="view-switcher d-inline-flex d-md-none" role="group" aria-label="Mobile tracker layout">
            <button
              type="button"
              className={`view-switcher-btn ${mobileDisplay === 'cards' ? 'active' : ''}`}
              onClick={() => setMobileDisplay('cards')}
            >
              <i className="bi bi-view-stacked" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              className={`view-switcher-btn ${mobileDisplay === 'sheet' ? 'active' : ''}`}
              onClick={() => setMobileDisplay('sheet')}
            >
              <i className="bi bi-table" />
              <span>Sheet</span>
            </button>
          </div>

          <button
            type="button"
            className={`proj-action-pill ${todayIsRest ? 'is-rest-pill-active' : ''}`}
            onClick={() => setRestModalOpen(true)}
            title="Configure weekly & custom Rest Days (streaks protected)"
          >
            <i className="bi bi-moon-stars-fill" style={{ color: '#6366f1' }} />
            <span>{todayIsRest ? 'Rest Day Today' : restConfig.weekly_days.length || restConfig.custom_dates.length ? `Rest: ${restSummaryText}` : 'Rest Days'}</span>
          </button>

          <ImportButton
            entity="tracker"
            size="sm"
            label="Import / Template"
            onImported={() => void loadMonth()}
          />

          {untrackedActiveProjectsCount > 0 && (
            <button
              type="button"
              className="proj-action-pill"
              disabled={busy}
              onClick={() => void quickAddActiveProjects()}
            >
              <i className="bi bi-folder-plus text-primary" />
              <span>Sync Projects ({untrackedActiveProjectsCount})</span>
            </button>
          )}

          <button type="button" className="proj-lime-btn" onClick={() => openNewModal('project')}>
            <i className="bi bi-plus-lg" />
            <span>Add Tracker</span>
          </button>
        </div>
      </div>

      {/* 4 Pastel KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="blue"
            icon="bi-table"
            value={loading ? '…' : trackers.length}
            label="Tracked Items"
            badge={`${trackers.filter((t) => t.item_type === 'project').length} proj · ${trackers.filter((t) => t.item_type === 'lesson').length} lessons`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="green"
            icon={todayIsRest ? 'bi-moon-stars-fill' : 'bi-check2-square'}
            value={loading ? '…' : todayIsRest ? (summary.doneToday > 0 ? `+${summary.doneToday}` : 'Rest') : `${summary.doneToday}/${summary.scheduledToday}`}
            label={todayIsRest ? 'Rest & Recharge Day' : "Today's Check-ins"}
            badge={todayIsRest ? 'Streak Protected' : summary.scheduledToday > 0 && summary.doneToday >= summary.scheduledToday ? 'All done!' : 'Today'}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="purple"
            icon="bi-graph-up-arrow"
            value={loading ? '…' : `${summary.monthlyPct}%`}
            label="Monthly Goal Rate"
            badge={`${summary.totalChecks} checks`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="amber"
            icon="bi-fire"
            value={loading ? '…' : `${summary.bestStreak}d`}
            label="Best Active Streak"
            badge="Consistency"
          />
        </div>
      </div>

      <ErrorBanner error={error} onRetry={() => void loadMonth()} />

      {todayIsRest && (
        <div className="rest-day-banner mb-3">
          <div className="d-flex align-items-center gap-3 min-w-0">
            <span className="rest-day-banner-ico" aria-hidden="true">
              <i className="bi bi-moon-stars-fill" />
            </span>
            <div className="min-w-0">
              <div className="fw-bold small">Rest &amp; Recharge Mode Active — {todayRestReason}</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                Your streaks are 100% protected today. Feel free to recharge — or check off any optional habit for a bonus win!
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold flex-shrink-0"
            onClick={() => setRestModalOpen(true)}
          >
            Manage Rest Days
          </button>
        </div>
      )}

      {/* Toolbar: Month Switcher + Type Filters + Search */}
      <div className="dash-card mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
          <div className="d-flex align-items-center gap-2">
            <button type="button" className="btn btn-sm btn-outline-secondary rounded-3" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <i className="bi bi-chevron-left" />
            </button>
            <strong className="px-2" style={{ minWidth: 145, textAlign: 'center' }}>{monthLabel}</strong>
            <button type="button" className="btn btn-sm btn-outline-secondary rounded-3" onClick={() => shiftMonth(1)} aria-label="Next month">
              <i className="bi bi-chevron-right" />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-pill px-3 ms-1"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
            >
              This Month
            </button>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            {([
              { key: 'all', label: 'All' },
              { key: 'project', label: 'Projects' },
              { key: 'lesson', label: 'Lessons' },
              { key: 'habit', label: 'Habits' },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`filter-chip ${typeFilter === tab.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(tab.key)}
              >
                {tab.label}
              </button>
            ))}

            <div className="input-group input-group-sm" style={{ width: 200 }}>
              <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob">
                <i className="bi bi-search" />
              </span>
              <input
                type="search"
                className="form-control border-start-0"
                placeholder="Search rows…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {!loading && visibleTrackers.length > 0 && (
          <BulkSelectBar
            totalVisible={visibleTrackers.length}
            selection={selection}
            itemLabel={`trackers in ${monthLabel}`}
            busy={bulkBusy}
            archivesToRecycleBin
            onDeleteSelected={deleteSelectedTrackers}
            className="mb-3"
          />
        )}

        {!loading && hiddenTrackers.length > 0 && (
          <div className="mb-3 p-2 px-3 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2 small" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
            <span className="text-muted-ayuob">
              <i className="bi bi-eye-slash me-2" />
              <strong>{hiddenTrackers.length}</strong> tracker{hiddenTrackers.length === 1 ? ' is' : 's are'} removed from <strong>{monthLabel}</strong> (still active in other months).
            </span>
            <button
              type="button"
              className="btn btn-sm btn-link p-0 text-decoration-none fw-bold"
              style={{ color: '#4d7c0f' }}
              onClick={() => setShowHiddenDrawer((v) => !v)}
            >
              {showHiddenDrawer ? 'Hide list' : 'Restore to this month →'}
            </button>
            {showHiddenDrawer && (
              <div className="w-100 d-flex flex-wrap gap-2 pt-2 border-top border-ayuob mt-1">
                {hiddenTrackers.map((ht) => (
                  <button
                    key={ht.id}
                    type="button"
                    className="proj-soft-lime-btn py-1"
                    disabled={busy}
                    onClick={() => void restoreHiddenTracker(ht)}
                  >
                    <i className="bi bi-arrow-counterclockwise" />
                    <span>Restore “{ht.title}”</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : visibleTrackers.length === 0 ? (
          <div className="proj-empty-panel py-5">
            <div className="mb-2" style={{ color: '#16a34a', fontSize: '2.2rem' }}>
              <i className="bi bi-calendar2-check" />
            </div>
            <h5 className="fw-bold mb-1">
              {trackers.length === 0 ? 'Start tracking your daily projects & lessons' : 'No matching trackers'}
            </h5>
            <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 460 }}>
              Add your active projects, university courses, or daily study lessons, assign target days of the week or monthly goals, and check off every day you work.
            </p>
            <div className="d-flex flex-wrap justify-content-center gap-2">
              <ImportButton
                entity="tracker"
                size="sm"
                label="Import / Template"
                onImported={() => void loadMonth()}
              />
              {untrackedActiveProjectsCount > 0 && (
                <button type="button" className="proj-action-pill" disabled={busy} onClick={() => void quickAddActiveProjects()}>
                  <i className="bi bi-folder-plus text-primary" />
                  <span>Import Active Projects ({untrackedActiveProjectsCount})</span>
                </button>
              )}
              <button type="button" className="proj-lime-btn" onClick={() => openNewModal('project')}>
                <i className="bi bi-plus-lg" />
                <span>Add Project Tracker</span>
              </button>
              <button type="button" className="proj-soft-lime-btn" onClick={() => openNewModal('lesson')}>
                <i className="bi bi-book" />
                <span>Add Lesson Tracker</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* MOBILE NATIVE CARDS VIEW (< 768px when Cards mode is active) */}
            {mobileDisplay === 'cards' && (
              <div className="d-md-none">
                {/* Week navigator strip for quick thumb paging across Days 1–31 */}
                <div
                  className="d-flex align-items-center justify-content-between gap-2 px-3 py-2 rounded-3 mb-3"
                  style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}
                >
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary rounded-3 py-1 px-2"
                    disabled={mobileWeekIdx <= 0}
                    onClick={() => setMobileWeekIdx((i) => Math.max(0, i - 1))}
                    aria-label="Previous days"
                  >
                    <i className="bi bi-chevron-left" />
                  </button>
                  <div className="small fw-bold text-center">
                    Days {activeMobileWeek[0]?.dayNum ?? 1}–{activeMobileWeek[activeMobileWeek.length - 1]?.dayNum ?? 7} · {monthLabel.split(' ')[0]}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary rounded-3 py-1 px-2"
                    disabled={mobileWeekIdx >= monthWeeks.length - 1}
                    onClick={() => setMobileWeekIdx((i) => Math.min(monthWeeks.length - 1, i + 1))}
                    aria-label="Next days"
                  >
                    <i className="bi bi-chevron-right" />
                  </button>
                </div>

                <div className="d-flex flex-column gap-3">
                  {visibleTrackers.map((t) => {
                    const doneCount = monthDays.reduce((acc, d) => acc + (checkedKeys.has(`${t.id}:${d.date}`) ? 1 : 0), 0);
                    const pct = Math.min(100, Math.round((doneCount / Math.max(1, t.monthly_target)) * 100));
                    const streak = computeStreakWithRestProtection(t.id, checkedKeys, todayIso, restConfig);
                    const doneToday = checkedKeys.has(`${t.id}:${todayIso}`);
                    const isExpanded = Boolean(expandedMonthIds[t.id]);
                    const href = t.project_id ? `/projects/${t.project_id}` : t.item_type === 'lesson' ? '/learning' : null;
                    const typeBadge =
                      t.item_type === 'project'
                        ? { label: 'Project', bg: '#dbeafe', color: '#1d4ed8' }
                        : t.item_type === 'lesson'
                          ? { label: 'Lesson', bg: '#ede9fe', color: '#6d28d9' }
                          : { label: 'Habit', bg: '#dcfce7', color: '#15803d' };
                    const leadingBlanks = monthDays[0]?.dow ?? 0;

                    return (
                      <div key={t.id} className={`habit-mobile-card ${selection.isSelected(t.id) ? 'is-selected' : ''}`}>
                        {/* Top Header Row */}
                        <div className="d-flex align-items-start gap-2 mb-2">
                          <input
                            type="checkbox"
                            className="form-check-input mt-1 flex-shrink-0"
                            checked={selection.isSelected(t.id)}
                            onChange={() => selection.toggle(t.id)}
                            aria-label={`Select ${t.title}`}
                          />
                          <span className="habit-color-dot mt-2" style={{ background: t.color }} />
                          <div className="flex-grow-1 min-w-0">
                            {href ? (
                              <a href={href} className="fw-bold text-decoration-none text-reset d-block" style={{ fontSize: '0.92rem', lineHeight: 1.25 }}>
                                {t.title}
                              </a>
                            ) : (
                              <div className="fw-bold" style={{ fontSize: '0.92rem', lineHeight: 1.25 }}>{t.title}</div>
                            )}
                            <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                              <span
                                className="badge rounded-pill"
                                style={{ background: typeBadge.bg, color: typeBadge.color, fontSize: '0.62rem', padding: '2px 7px' }}
                              >
                                {typeBadge.label}
                              </span>
                              <span className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                                {formatAssignedSummary(t.assigned_days)}
                                {t.only_month ? ` · Only ${monthLabel.split(' ')[0]}` : ''}
                              </span>
                            </div>
                          </div>
                          <div className="d-inline-flex align-items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 text-muted-ayuob"
                              aria-label={`Edit ${t.title}`}
                              onClick={() => openEditModal(t)}
                            >
                              <i className="bi bi-pencil" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 text-danger"
                              aria-label={`Remove ${t.title}`}
                              onClick={() => setDeleteTarget(t)}
                            >
                              <i className="bi bi-trash3" />
                            </button>
                          </div>
                        </div>

                        {/* Quick Today CTA + Monthly Progress Summary */}
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                          <div className="d-flex align-items-center gap-2 small">
                            <span className="fw-bold">{doneCount}/{t.monthly_target} days</span>
                            <span className="text-muted-ayuob fw-semibold">({pct}%)</span>
                            {streak > 0 && (
                              <span style={{ color: '#ea580c', fontWeight: 700 }}>
                                <i className="bi bi-fire" />{streak}d
                              </span>
                            )}
                          </div>
                          {isCurrentMonth && (
                            <button
                              type="button"
                              className={`habit-today-pill-btn ${doneToday ? 'is-done' : ''}`}
                              style={doneToday ? { background: t.color } : undefined}
                              onClick={() => void toggleCell(t.id, todayIso)}
                            >
                              <i className={`bi ${doneToday ? 'bi-check-lg' : 'bi-plus-lg'}`} />
                              <span>{doneToday ? 'Done Today' : 'Check Today'}</span>
                            </button>
                          )}
                        </div>

                        <div className="progress mb-3" style={{ height: 6 }}>
                          <div className="progress-bar" style={{ width: `${pct}%`, background: t.color }} />
                        </div>

                        {/* 7-Day Tap Grid (Fits 100% phone width!) */}
                        {!isExpanded ? (
                          <div className="habit-mobile-7grid">
                            {activeMobileWeek.map((d) => {
                              const checked = checkedKeys.has(`${t.id}:${d.date}`);
                              const rest = isRestDay(d.date, restConfig);
                              const isScheduled = !rest && t.assigned_days.includes(d.dow);
                              const isToday = d.date === todayIso;
                              return (
                                <div key={d.date} className={`habit-mobile-day-tile ${isToday ? 'is-today' : ''} ${rest ? 'is-rest-day' : ''}`}>
                                  <span className="habit-mobile-day-dow">{rest ? '🌙' : DAY_SHORT[d.dow]}</span>
                                  <span className="habit-mobile-day-num">{d.dayNum}</span>
                                  <button
                                    type="button"
                                    className={`habit-mobile-check ${checked ? 'is-checked' : rest ? 'is-rest-cell' : isScheduled ? 'is-scheduled' : 'is-optional'}`}
                                    style={checked ? { background: t.color, borderColor: t.color } : undefined}
                                    aria-pressed={checked}
                                    aria-label={`${t.title} on ${d.date}${rest ? ' (Rest Day)' : ''}`}
                                    title={rest ? `Rest Day (${getRestDayReason(d.date, restConfig)}) — click for optional bonus` : `${t.title} · ${d.date}`}
                                    onClick={() => void toggleCell(t.id, d.date)}
                                  >
                                    {checked ? <i className="bi bi-check-lg" /> : rest ? <i className="bi bi-moon-stars-fill" style={{ fontSize: '0.68rem' }} /> : null}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          /* Full 1–31 Calendar Checkbox Grid inside the card (zero horizontal scroll!) */
                          <div className="habit-mobile-month-grid">
                            {DAY_SHORT.map((lbl, idx) => (
                              <div key={idx} className="text-center text-muted-ayuob fw-bold" style={{ fontSize: '0.62rem' }}>
                                {lbl}
                              </div>
                            ))}
                            {Array.from({ length: leadingBlanks }).map((_, i) => (
                              <div key={`blank-${i}`} />
                            ))}
                            {monthDays.map((d) => {
                              const checked = checkedKeys.has(`${t.id}:${d.date}`);
                              const rest = isRestDay(d.date, restConfig);
                              const isScheduled = !rest && t.assigned_days.includes(d.dow);
                              const isToday = d.date === todayIso;
                              return (
                                <button
                                  key={d.date}
                                  type="button"
                                  className={`habit-mobile-month-cell ${checked ? 'is-checked' : rest ? 'is-rest-cell' : isScheduled ? '' : 'is-optional'} ${isToday ? 'is-today' : ''}`}
                                  style={checked ? { background: t.color, borderColor: t.color } : undefined}
                                  aria-pressed={checked}
                                  title={rest ? `Rest Day · ${d.date}` : d.date}
                                  onClick={() => void toggleCell(t.id, d.date)}
                                >
                                  <span>{d.dayNum}</span>
                                  {checked ? <i className="bi bi-check-lg" style={{ fontSize: '0.65rem', lineHeight: 1 }} /> : rest ? <i className="bi bi-moon-fill" style={{ fontSize: '0.52rem', lineHeight: 1 }} /> : null}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="text-center mt-2 pt-2 border-top border-ayuob">
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                            style={{ fontSize: '0.74rem', color: '#4d7c0f' }}
                            onClick={() => setExpandedMonthIds((prev) => ({ ...prev, [t.id]: !prev[t.id] }))}
                          >
                            <i className={`bi ${isExpanded ? 'bi-chevron-up' : 'bi-calendar3'} me-1`} />
                            {isExpanded ? 'Show 7-day strip' : `Show all ${monthDays.length} days of ${monthLabel.split(' ')[0]}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DESKTOP & TABLET FULL SPREADSHEET (also accessible on mobile if user clicks "Sheet") */}
            <div className={`habit-sheet-wrap ${mobileDisplay === 'cards' ? 'd-none d-md-block' : ''}`}>
              <table className="habit-sheet-table">
              <thead>
                <tr>
                  <th className="habit-sticky-left">
                    <div className="d-flex align-items-center gap-2">
                      <input
                        type="checkbox"
                        className="form-check-input m-0"
                        checked={selection.allSelected}
                        onChange={selection.toggleAll}
                        aria-label="Select all trackers"
                      />
                      <span>Project / Lesson</span>
                    </div>
                  </th>
                  {visibleDays.map((d) => {
                    const isToday = d.date === todayIso;
                    const rest = isRestDay(d.date, restConfig);
                    return (
                      <th
                        key={d.date}
                        className={`habit-day-th ${isToday ? 'is-today' : ''} ${rest ? 'is-rest-day' : ''}`}
                        title={rest ? getRestDayReason(d.date, restConfig) || 'Rest Day' : d.date}
                      >
                        <div className="habit-dow">{rest ? '🌙' : DAY_SHORT[d.dow]}</div>
                        <div className="habit-dnum">{d.dayNum}</div>
                      </th>
                    );
                  })}
                  <th className="habit-sticky-right text-center">Progress</th>
                </tr>
              </thead>
              <tbody>
                {visibleTrackers.map((t) => {
                  const doneCount = monthDays.reduce((acc, d) => acc + (checkedKeys.has(`${t.id}:${d.date}`) ? 1 : 0), 0);
                  const pct = Math.min(100, Math.round((doneCount / Math.max(1, t.monthly_target)) * 100));
                  const streak = computeStreakWithRestProtection(t.id, checkedKeys, todayIso, restConfig);
                  const href = t.project_id ? `/projects/${t.project_id}` : t.item_type === 'lesson' ? '/learning' : null;
                  const typeBadge =
                    t.item_type === 'project'
                      ? { label: 'Project', bg: '#dbeafe', color: '#1d4ed8' }
                      : t.item_type === 'lesson'
                        ? { label: 'Lesson', bg: '#ede9fe', color: '#6d28d9' }
                        : { label: 'Habit', bg: '#dcfce7', color: '#15803d' };

                  return (
                    <tr key={t.id} className={selection.isSelected(t.id) ? 'is-row-selected' : undefined}>
                      <td className="habit-sticky-left">
                        <div className="d-flex align-items-center gap-2">
                          <input
                            type="checkbox"
                            className="form-check-input m-0 flex-shrink-0"
                            checked={selection.isSelected(t.id)}
                            onChange={() => selection.toggle(t.id)}
                            aria-label={`Select ${t.title}`}
                          />
                          <span className="habit-color-dot" style={{ background: t.color }} />
                          <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-center gap-1">
                              {href ? (
                                <a href={href} className="fw-bold small text-decoration-none text-reset text-truncate">
                                  {t.title}
                                </a>
                              ) : (
                                <span className="fw-bold small text-truncate">{t.title}</span>
                              )}
                            </div>
                            <div className="d-flex align-items-center gap-1 mt-1">
                              <span
                                className="badge rounded-pill"
                                style={{ background: typeBadge.bg, color: typeBadge.color, fontSize: '0.6rem', padding: '2px 6px' }}
                              >
                                {typeBadge.label}
                              </span>
                              <span className="text-muted-ayuob text-truncate" style={{ fontSize: '0.65rem' }}>
                                {formatAssignedSummary(t.assigned_days)}
                                {t.only_month ? ` · Only ${monthLabel.split(' ')[0]}` : ''}
                              </span>
                            </div>
                          </div>
                          <div className="d-inline-flex align-items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 text-muted-ayuob"
                              title="Edit tracker schedule"
                              aria-label={`Edit ${t.title}`}
                              onClick={() => openEditModal(t)}
                            >
                              <i className="bi bi-pencil" style={{ fontSize: '0.74rem' }} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 text-danger"
                              title={`Remove from ${monthLabel} (or all months)`}
                              aria-label={`Remove ${t.title}`}
                              onClick={() => setDeleteTarget(t)}
                            >
                              <i className="bi bi-trash3" style={{ fontSize: '0.74rem' }} />
                            </button>
                          </div>
                        </div>
                      </td>

                      {visibleDays.map((d) => {
                        const checked = checkedKeys.has(`${t.id}:${d.date}`);
                        const rest = isRestDay(d.date, restConfig);
                        const isScheduled = !rest && t.assigned_days.includes(d.dow);
                        const isToday = d.date === todayIso;
                        return (
                          <td key={d.date} className={`habit-day-td ${isToday ? 'is-today' : ''} ${rest ? 'is-rest-day' : ''}`}>
                            <button
                              type="button"
                              className={`habit-cell-btn ${checked ? 'is-checked' : rest ? 'is-rest-cell' : isScheduled ? 'is-scheduled' : 'is-optional'}`}
                              style={checked ? { background: t.color, borderColor: t.color } : undefined}
                              aria-pressed={checked}
                              aria-label={`${t.title} on ${d.date}${rest ? ' (Rest Day)' : ''}: ${checked ? 'completed' : 'not completed'}`}
                              title={`${t.title} · ${d.date}${rest ? ' (Rest Day — Streak Protected · Click for bonus win)' : isScheduled ? '' : ' (Bonus day)'}`}
                              onClick={() => void toggleCell(t.id, d.date)}
                            >
                              {checked ? <i className="bi bi-check-lg" /> : rest ? <i className="bi bi-moon-stars-fill" style={{ fontSize: '0.62rem' }} /> : null}
                            </button>
                          </td>
                        );
                      })}

                      <td className="habit-sticky-right">
                        <div className="d-flex align-items-center justify-content-between gap-2 small mb-1" style={{ fontSize: '0.72rem' }}>
                          <span className="fw-bold">{doneCount}/{t.monthly_target}</span>
                          <span className="text-muted-ayuob fw-semibold">{pct}%</span>
                          {streak > 0 && (
                            <span style={{ color: '#ea580c', fontWeight: 700 }} title={`${streak}-day streak`}>
                              <i className="bi bi-fire" />{streak}
                            </span>
                          )}
                        </div>
                        <div className="progress" style={{ height: 6 }}>
                          <div className="progress-bar" style={{ width: `${pct}%`, background: t.color }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="habit-summary-row">
                  <td className="habit-sticky-left fw-bold small">
                    <i className="bi bi-bar-chart-fill text-success me-2" />
                    Daily Total
                  </td>
                  {visibleDays.map((d) => {
                    const count = visibleTrackers.reduce((acc, t) => acc + (checkedKeys.has(`${t.id}:${d.date}`) ? 1 : 0), 0);
                    const pct = visibleTrackers.length ? Math.round((count / visibleTrackers.length) * 100) : 0;
                    return (
                      <td key={d.date} className={`habit-day-td ${d.date === todayIso ? 'is-today' : ''}`}>
                        <div className="habit-day-bar-wrap" title={`${count}/${visibleTrackers.length} (${pct}%)`}>
                          <div className="habit-day-bar-fill" style={{ height: `${pct}%` }} />
                        </div>
                        <div style={{ fontSize: '0.64rem', fontWeight: 700 }}>{count}</div>
                      </td>
                    );
                  })}
                  <td className="habit-sticky-right text-center fw-bold small" style={{ color: '#16a34a' }}>
                    {summary.monthlyPct}% goal
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Add / Edit Tracker Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Tracker Schedule' : 'Add Project / Lesson Tracker'}
        size="lg"
      >
        <form onSubmit={saveTracker}>
          <div className="mb-3">
            <label className="form-label small fw-bold">What do you want to track daily?</label>
            <div className="d-flex flex-wrap gap-2">
              {([
                { key: 'project', label: 'Project', icon: 'bi-folder-fill' },
                { key: 'lesson', label: 'Lesson / Course', icon: 'bi-mortarboard-fill' },
                { key: 'habit', label: 'Custom Habit', icon: 'bi-stars' },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`filter-chip ${formType === opt.key ? 'active' : ''}`}
                  onClick={() => setFormType(opt.key)}
                >
                  <i className={`bi ${opt.icon} me-1`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {formType === 'project' && projects.items.length > 0 && (
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="tr-proj">Link to an Existing Project (optional)</label>
              <select
                id="tr-proj"
                className="form-select"
                value={formProjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFormProjectId(id);
                  const found = projects.items.find((p) => p.id === id);
                  if (found) setFormTitle(found.name);
                }}
              >
                <option value="">— Pick a project or type custom name below —</option>
                {projects.items.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                ))}
              </select>
            </div>
          )}

          {formType === 'lesson' && (courses.items.length > 0 || paths.items.length > 0) && (
            <div className="row g-2 mb-3">
              {courses.items.length > 0 && (
                <div className="col-md-6">
                  <label className="form-label small fw-semibold" htmlFor="tr-course">Link to Course (optional)</label>
                  <select
                    id="tr-course"
                    className="form-select"
                    value={formCourseId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setFormCourseId(id);
                      const found = courses.items.find((c) => c.id === id);
                      if (found) setFormTitle(found.title);
                    }}
                  >
                    <option value="">— Select course —</option>
                    {courses.items.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </div>
              )}
              {paths.items.length > 0 && (
                <div className="col-md-6">
                  <label className="form-label small fw-semibold" htmlFor="tr-path">Or Learning Path (optional)</label>
                  <select
                    id="tr-path"
                    className="form-select"
                    value={formPathId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setFormPathId(id);
                      const found = paths.items.find((lp) => lp.id === id);
                      if (found && !formTitle) setFormTitle(found.title);
                    }}
                  >
                    <option value="">— Select learning path —</option>
                    {paths.items.map((lp) => (
                      <option key={lp.id} value={lp.id}>{lp.title}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="mb-3">
            <label className="form-label small fw-semibold" htmlFor="tr-title">Tracker Name *</label>
            <input
              id="tr-title"
              className="form-control"
              placeholder={formType === 'project' ? 'e.g. Build E-MADAARIS Backend' : formType === 'lesson' ? 'e.g. Machine Learning Lecture & Lab' : 'e.g. 1 Hour Deep Coding'}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              required
            />
          </div>

          <div className="mb-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <label className="form-label small fw-semibold mb-0">Assigned Days of the Week</label>
              <div className="d-flex gap-1">
                <button type="button" className="btn btn-sm btn-outline-secondary py-0 px-2" style={{ fontSize: '0.7rem' }} onClick={() => applyDayPreset([0, 1, 2, 3, 4, 5, 6])}>Every day</button>
                <button type="button" className="btn btn-sm btn-outline-secondary py-0 px-2" style={{ fontSize: '0.7rem' }} onClick={() => applyDayPreset([1, 2, 3, 4, 5])}>Weekdays</button>
                <button type="button" className="btn btn-sm btn-outline-secondary py-0 px-2" style={{ fontSize: '0.7rem' }} onClick={() => applyDayPreset([1, 3, 5])}>Mon/Wed/Fri</button>
              </div>
            </div>
            <div className="d-flex flex-wrap gap-2">
              {DAY_LABELS.map((label, idx) => {
                const active = formDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    className={`filter-chip ${active ? 'active' : ''}`}
                    style={{ minWidth: 54 }}
                    onClick={() => toggleWeekday(idx)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-6">
              <label className="form-label small fw-semibold" htmlFor="tr-target">Monthly Goal (days / month)</label>
              <input
                id="tr-target"
                type="number"
                min={1}
                max={31}
                className="form-control"
                value={formTarget}
                onChange={(e) => setFormTarget(Number(e.target.value))}
              />
              <div className="form-text">How many days this month you aim to check off.</div>
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Checkbox Color</label>
              <div className="d-flex align-items-center gap-2 mt-1">
                {COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    onClick={() => setFormColor(hex)}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: hex,
                      border: formColor === hex ? '3px solid var(--ayuob-text)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label small fw-semibold">Which months should this tracker appear in?</label>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className={`filter-chip ${!formOnlyThisMonth ? 'active' : ''}`}
                onClick={() => setFormOnlyThisMonth(false)}
              >
                <i className="bi bi-calendar3 me-1" />
                Every month (can still remove any month separately)
              </button>
              <button
                type="button"
                className={`filter-chip ${formOnlyThisMonth ? 'active' : ''}`}
                onClick={() => setFormOnlyThisMonth(true)}
              >
                <i className="bi bi-calendar-event me-1" />
                Only {monthLabel}
              </button>
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary rounded-pill px-3" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="proj-lime-btn" disabled={busy}>
              <i className="bi bi-check-lg" />
              <span>{busy ? 'Saving…' : editingId ? 'Save Changes' : 'Create Tracker'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Per-Month vs All-Months Remove Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove “${deleteTarget?.title ?? ''}”`}
      >
        {deleteTarget && (
          <div>
            <p className="small text-muted-ayuob mb-3">
              Choose whether to remove this tracker <strong>only from {monthLabel}</strong> (so other months like December stay intact), or move it to <strong>Recycle Bin for all months</strong>. Both options save a backup in your <strong>Recycle Bin</strong> so you can restore anytime, and your original project/course is never deleted.
            </p>
            <div className="d-flex flex-column gap-2">
              <button
                type="button"
                className="proj-lime-btn w-100 py-2"
                disabled={busy}
                onClick={() => void confirmRemoveSingle('month')}
              >
                <i className="bi bi-calendar-minus" />
                <span>Remove from {monthLabel} only (Keep all other months)</span>
              </button>
              <button
                type="button"
                className="proj-action-pill proj-action-pill-danger w-100 justify-content-center py-2"
                disabled={busy}
                onClick={() => void confirmRemoveSingle('all')}
              >
                <i className="bi bi-trash3-fill" />
                <span>Move ALL months to Recycle Bin</span>
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary rounded-pill btn-sm mt-1"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>

      <RestDaysModal open={restModalOpen} onClose={() => setRestModalOpen(false)} />
    </AppShell>
  );
}
