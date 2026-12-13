import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { Goal, GoalCategory, GoalMilestone } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { DoughnutChart, LineChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';
import { z } from 'zod';

const categories: GoalCategory[] = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annual', 'Five-Year Vision'];
const categoryTabs: { key: string; label: string }[] = [
  { key: 'All', label: 'All' },
  { key: 'Daily', label: 'Daily' },
  { key: 'Weekly', label: 'Weekly' },
  { key: 'Monthly', label: 'Monthly' },
  { key: 'Quarterly', label: 'Quarterly' },
  { key: 'Annual', label: 'Annual' },
  { key: 'Five-Year Vision', label: 'Long-Term' },
];

const schema = z.object({
  title: z.string().trim().min(1),
  description: z.string().nullable().optional(),
  category: z.enum(categories as [GoalCategory, ...GoalCategory[]]),
  target_date: z.string().nullable().optional(),
  status: z.enum(['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled']),
  progress: z.number().min(0).max(100),
  success_criteria: z.string().nullable().optional(),
  measurable: z.boolean(),
  target_value: z.number().nullable().optional(),
  current_value: z.number(),
  unit: z.string().nullable().optional(),
});

type FormState = {
  id?: string;
  title: string;
  description: string;
  category: GoalCategory;
  target_date: string;
  status: Goal['status'];
  progress: number;
  success_criteria: string;
  measurable: boolean;
  target_value: string;
  current_value: number;
  unit: string;
};

const empty: FormState = {
  title: '',
  description: '',
  category: 'Weekly',
  target_date: '',
  status: 'Not Started',
  progress: 0,
  success_criteria: '',
  measurable: false,
  target_value: '',
  current_value: 0,
  unit: '',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function goalVisual(g: Goal): {
  border: string;
  icon: string;
  iconColor: string;
  statusBg: string;
  statusColor: string;
  barColor: string;
  catBg: string;
  catColor: string;
} {
  const status = g.status;
  if (status === 'Completed') {
    return {
      border: '#22c55e',
      icon: 'bi-globe2',
      iconColor: '#2563eb',
      statusBg: 'rgba(34, 197, 94, 0.14)',
      statusColor: '#15803d',
      barColor: '#22c55e',
      catBg: 'rgba(124, 58, 237, 0.12)',
      catColor: '#6d28d9',
    };
  }
  if (status === 'In Progress') {
    const onTrack = Number(g.progress) >= 50;
    return {
      border: onTrack ? '#22c55e' : '#7c3aed',
      icon: onTrack ? 'bi-mortarboard-fill' : 'bi-lightbulb-fill',
      iconColor: onTrack ? '#2563eb' : '#7c3aed',
      statusBg: onTrack ? 'rgba(34, 197, 94, 0.14)' : 'rgba(59, 130, 246, 0.14)',
      statusColor: onTrack ? '#15803d' : '#1d4ed8',
      barColor: onTrack ? '#22c55e' : '#3b82f6',
      catBg: onTrack ? 'rgba(37, 99, 235, 0.12)' : 'rgba(124, 58, 237, 0.12)',
      catColor: onTrack ? '#1d4ed8' : '#6d28d9',
    };
  }
  if (status === 'Paused') {
    return {
      border: '#f59e0b',
      icon: 'bi-pause-circle-fill',
      iconColor: '#f59e0b',
      statusBg: 'rgba(245, 158, 11, 0.16)',
      statusColor: '#b45309',
      barColor: '#f59e0b',
      catBg: 'rgba(245, 158, 11, 0.14)',
      catColor: '#b45309',
    };
  }
  return {
    border: '#a855f7',
    icon: 'bi-book-fill',
    iconColor: '#f59e0b',
    statusBg: 'rgba(168, 85, 247, 0.13)',
    statusColor: '#7e22ce',
    barColor: '#f97316',
    catBg: 'rgba(236, 72, 153, 0.12)',
    catColor: '#be185d',
  };
}

export default function GoalsPage() {
  return (
    <ProtectedRoute>
      <GoalsPageContent />
    </ProtectedRoute>
  );
}

function GoalsPageContent() {
  const goals = useApiList<Goal>('/api/goals', { page_size: 200, sort: 'created_at', dir: 'desc' });
  const allMilestones = useApiList<GoalMilestone>('/api/milestones/goals', { page_size: 100, sort: 'due_date', dir: 'asc' });

  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [view, setView] = useState<'grid' | 'list' | 'timeline'>('grid');
  const [chartScope, setChartScope] = useState<'year' | '6m'>('year');
  const [form, setForm] = useState<FormState | null>(null);
  const [activeGoal, setActiveGoal] = useState<Goal | null>(null);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setForm({ ...empty });
  }, []);

  async function loadMilestones(goal: Goal) {
    setActiveGoal(goal);
    try {
      setMilestones(await api.get<GoalMilestone[]>('/api/milestones/goals', { goal_id: goal.id, page_size: 100 }));
    } catch {
      setMilestones([]);
    }
  }

  function openEdit(g: Goal) {
    setForm({
      id: g.id,
      title: g.title,
      description: g.description ?? '',
      category: g.category,
      target_date: g.target_date ?? '',
      status: g.status,
      progress: Number(g.progress),
      success_criteria: g.success_criteria ?? '',
      measurable: g.measurable,
      target_value: g.target_value != null ? String(g.target_value) : '',
      current_value: Number(g.current_value ?? 0),
      unit: g.unit ?? '',
    });
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form) return;
    const parsed = schema.safeParse({
      ...form,
      target_date: form.target_date || null,
      description: form.description || null,
      success_criteria: form.success_criteria || null,
      target_value: form.target_value ? Number(form.target_value) : null,
      unit: form.unit || null,
    });
    if (!parsed.success) { setError('Please check the form fields.'); return; }
    try {
      setBusy(true);
      if (form.id) await api.patch(`/api/goals/${form.id}`, parsed.data);
      else await api.post('/api/goals', parsed.data);
      toast.success(form.id ? 'Goal updated' : 'Goal created');
      setForm(null);
      await goals.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save goal');
    } finally {
      setBusy(false);
    }
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGoal || !milestoneTitle.trim()) return;
    try {
      await api.post('/api/milestones/goals', {
        goal_id: activeGoal.id,
        title: milestoneTitle.trim(),
        due_date: milestoneDue || null,
      });
      setMilestoneTitle('');
      setMilestoneDue('');
      await Promise.all([loadMilestones(activeGoal), goals.reload(), allMilestones.reload()]);
      toast.success('Milestone added');
    } catch (err) {
      toast.error('Could not add milestone', err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleInlineMilestone(m: GoalMilestone) {
    try {
      await api.patch(`/api/milestones/goals/${m.id}`, { completed: !m.completed });
      await Promise.all([allMilestones.reload(), goals.reload()]);
      if (activeGoal && activeGoal.id === m.goal_id) await loadMilestones(activeGoal);
      toast.success(m.completed ? 'Milestone reopened' : 'Milestone completed');
    } catch (err) {
      toast.error('Could not update milestone', err instanceof Error ? err.message : undefined);
    }
  }

  const metrics = useMemo(() => {
    const total = goals.items.length;
    const completed = goals.items.filter((g) => g.status === 'Completed').length;
    const inProgress = goals.items.filter((g) => g.status === 'In Progress').length;
    const pending = goals.items.filter((g) => ['Not Started', 'Paused'].includes(g.status)).length;
    const overallProgress = total
      ? Math.round(goals.items.reduce((sum, g) => sum + Number(g.progress || 0), 0) / total)
      : 0;
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const addedMonth = goals.items.filter((g) => g.created_at?.slice(0, 7) === monthPrefix).length;
    const completedMonth = goals.items.filter((g) => g.completed_at?.slice(0, 7) === monthPrefix).length;
    return { total, completed, inProgress, pending, overallProgress, addedMonth, completedMonth };
  }, [goals.items]);

  const topGoal = useMemo(() => {
    const vision = goals.items.filter((g) => ['Five-Year Vision', 'Annual'].includes(g.category) && g.status !== 'Cancelled');
    const pool = vision.length ? vision : goals.items.filter((g) => g.status !== 'Cancelled');
    if (!pool.length) return null;
    return [...pool].sort((a, b) => Number(b.progress) - Number(a.progress))[0];
  }, [goals.items]);

  const filtered = useMemo(() => {
    if (categoryFilter === 'All') return goals.items;
    return goals.items.filter((g) => g.category === categoryFilter);
  }, [goals.items, categoryFilter]);

  const filteredIds = useMemo(() => filtered.map((g) => g.id), [filtered]);
  const selection = useMultiSelect(filteredIds);
  const [bulkBusy, setBulkBusy] = useState(false);

  async function deleteSelectedGoals() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('goals', selection.selectedIds);
      if (activeGoal && selection.selectedSet.has(activeGoal.id)) setActiveGoal(null);
      selection.clear();
      toast.success(
        `Moved ${res.deleted} goal${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await Promise.all([goals.reload(), allMilestones.reload()]);
    } catch (err) {
      toast.error('Could not delete selected goals', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const progressTrend = useMemo(() => {
    const now = new Date();
    const count = chartScope === 'year' ? 12 : 6;
    const months = Array.from({ length: count }, (_, idx) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - idx), 1));
      return { key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()] };
    });

    const values = months.map((m) => {
      const createdByThen = goals.items.filter((g) => g.created_at.slice(0, 7) <= m.key);
      if (!createdByThen.length) return 0;
      const avg = createdByThen.reduce((sum, g) => {
        if (g.status === 'Completed' && g.completed_at && g.completed_at.slice(0, 7) <= m.key) return sum + 100;
        if (m.key === now.toISOString().slice(0, 7)) return sum + Number(g.progress || 0);
        return sum + Math.round(Number(g.progress || 0) * 0.7);
      }, 0) / createdByThen.length;
      return Math.round(avg);
    });
    return { labels: months.map((m) => m.label), values };
  }, [goals.items, chartScope]);

  const upcomingMilestones = useMemo(() => {
    const pendingMs = allMilestones.items.filter((m) => !m.completed);
    return pendingMs.slice(0, 5);
  }, [allMilestones.items]);

  const goalById = useMemo(
    () => Object.fromEntries(goals.items.map((g) => [g.id, g])),
    [goals.items],
  );

  return (
    <AppShell title="My Goals" subtitle="Set goals, track progress, and achieve your dreams." breadcrumbs={['Goals']} hideHeader>
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="subpage-crumb">
          <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <span className="fw-semibold text-reset">Goals</span>
        </nav>

        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-red rounded-circle" aria-hidden="true">
              <i className="bi bi-bullseye" />
            </span>
            <div>
              <h1 className="page-title fw-bold">My Goals</h1>
              <p className="page-subtitle mb-0">Set goals, track progress, and achieve your dreams.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="view-switcher flex-wrap" role="group" aria-label="Filter goals by timeframe">
              {categoryTabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`view-switcher-btn ${categoryFilter === t.key ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <ImportButton entity="goals" label="Import" onImported={() => void goals.reload()} />
            <a
              href="/goals/new"
              className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none"
            >
              <i className="bi bi-plus-lg" />
              <span>New Goal</span>
            </a>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon="bi-bullseye"
              value={goals.loading ? '…' : metrics.total}
              label="Total Goals"
              badge={`↑ +${metrics.addedMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-check-lg"
              value={goals.loading ? '…' : metrics.completed}
              label="Completed"
              badge={`↑ +${metrics.completedMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-clock-fill"
              value={goals.loading ? '…' : metrics.inProgress}
              label="In Progress"
              badge={`${metrics.total ? Math.round((metrics.inProgress / metrics.total) * 100) : 0}%`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-pause-fill"
              value={goals.loading ? '…' : metrics.pending}
              label="Pending"
              badge={metrics.pending > 0 ? 'Queued' : 'All active'}
            />
          </div>
        </div>

        <ErrorBanner error={goals.error} onRetry={() => void goals.reload()} />

        {/* Row 2: Goals Overview + Top Goal */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-xl-8">
            <div className="dash-card">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-bar-chart-fill text-primary" />
                  Goals Overview
                </h3>
                <select
                  className="form-select form-select-sm w-auto rounded-pill px-3"
                  aria-label="Overview timeframe"
                  value={chartScope}
                  onChange={(e) => setChartScope(e.target.value as 'year' | '6m')}
                >
                  <option value="year">This Year</option>
                  <option value="6m">Last 6 Months</option>
                </select>
              </div>
              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-5">
                  <div className="d-flex align-items-center gap-3">
                    <div style={{ width: 132, flexShrink: 0 }}>
                      <DoughnutChart
                        labels={['Progress', 'Remaining']}
                        values={[metrics.overallProgress, Math.max(0, 100 - metrics.overallProgress)]}
                        colors={['#22c55e', 'rgba(100,116,139,0.14)']}
                        showLegend={false}
                        cutout="76%"
                        borderRadius={8}
                        centerLabel={`${metrics.overallProgress}%`}
                        centerSub="Overall"
                        height={132}
                      />
                    </div>
                    <div className="flex-grow-1 small" style={{ fontSize: '0.78rem' }}>
                      <div className="d-flex justify-content-between py-1">
                        <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#22c55e' }} />Completed</span>
                        <strong>{metrics.completed}</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1">
                        <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#7c3aed' }} />In Progress</span>
                        <strong>{metrics.inProgress}</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1">
                        <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#f59e0b' }} />Pending</span>
                        <strong>{metrics.pending}</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1">
                        <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#2563eb' }} />Total</span>
                        <strong>{metrics.total}</strong>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="col-12 col-md-7">
                  <LineChart labels={progressTrend.labels} values={progressTrend.values} label="Average progress %" height={170} />
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4">
            <div className="dash-card d-flex flex-column">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-trophy-fill text-warning" />
                  Top Goal
                </h3>
                {topGoal && (
                  <span className="badge rounded-pill fw-semibold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.7rem' }}>
                    <i className="bi bi-star-fill me-1" />{topGoal.status === 'In Progress' ? 'On Track' : topGoal.status}
                  </span>
                )}
              </div>

              {goals.loading ? (
                <LoadingSkeleton rows={4} />
              ) : !topGoal ? (
                <EmptyState
                  icon="bi-trophy"
                  title="No top goal yet"
                  message="Add an annual or five-year vision goal to pin it here."
                  action={<button type="button" className="btn btn-accent btn-sm" onClick={() => setForm({ ...empty, category: 'Five-Year Vision' })}>Set Vision Goal</button>}
                />
              ) : (
                <div className="d-flex flex-column flex-grow-1">
                  <div className="d-flex align-items-start gap-3 mb-3">
                    <span
                      className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: 56, height: 56, background: 'rgba(34, 197, 94, 0.14)', color: '#14532d', fontSize: '1.5rem' }}
                    >
                      <i className="bi bi-cpu-fill" />
                    </span>
                    <div className="min-w-0">
                      <button
                        type="button"
                        className="btn btn-link p-0 text-start fw-bold text-decoration-none text-reset"
                        style={{ fontSize: '0.98rem', lineHeight: 1.3 }}
                        onClick={() => openEdit(topGoal)}
                      >
                        {topGoal.title}
                      </button>
                      <p className="small text-muted-ayuob mt-1 mb-0" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {topGoal.description || topGoal.success_criteria || 'Track milestones and progress toward this flagship goal.'}
                      </p>
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2 mt-auto mb-3">
                    <div className="progress flex-grow-1" style={{ height: 7 }}>
                      <div className="progress-bar" style={{ width: `${Number(topGoal.progress) || 0}%`, backgroundColor: '#22c55e' }} />
                    </div>
                    <strong className="small">{Math.round(Number(topGoal.progress) || 0)}%</strong>
                  </div>

                  <div className="d-flex align-items-center justify-content-between pt-2 border-top border-ayuob small text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                    <span>
                      <i className="bi bi-calendar3 me-1" />
                      Target: {topGoal.target_date ? new Date(`${topGoal.target_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Open'}
                    </span>
                    <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold text-success" onClick={() => void loadMilestones(topGoal)}>
                      <i className="bi bi-flag me-1" />Milestones
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 3: My Goals Collection + Upcoming Milestones Sidebar */}
        <div className="row g-3 align-items-start">
          {/* Left Collection */}
          <div className="col-12 col-xl-9">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h3 className="dash-card-title">
                <i className="bi bi-flag-fill text-danger" />
                My Goals
                <span className="small fw-normal text-muted-ayuob">({filtered.length})</span>
              </h3>
              <div className="view-switcher" role="group" aria-label="Goals view">
                {(['grid', 'list', 'timeline'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`view-switcher-btn text-capitalize ${view === v ? 'active' : ''}`}
                    onClick={() => setView(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {!goals.loading && filtered.length > 0 && (
              <BulkSelectBar
                totalVisible={filtered.length}
                selection={selection}
                itemLabel="goals"
                busy={bulkBusy}
                onDeleteSelected={deleteSelectedGoals}
                className="mb-3"
              />
            )}

            {goals.loading ? (
              <LoadingSkeleton cards={6} />
            ) : filtered.length === 0 ? (
              <div className="dash-card">
                <EmptyState
                  icon="bi-bullseye"
                  title={goals.items.length === 0 ? 'No goals yet' : 'No goals in this timeframe'}
                  message="Set a measurable goal and break it into milestones."
                  action={<a href="/goals/new" className="btn btn-accent text-decoration-none">Create goal</a>}
                />
              </div>
            ) : view === 'grid' ? (
              <div className="row g-3">
                {filtered.map((g) => {
                  const vis = goalVisual(g);
                  const pct = Math.round(Number(g.progress) || 0);
                  const isChecked = selection.isSelected(g.id);
                  return (
                    <div className="col-12 col-md-6 col-xl-4" key={g.id}>
                      <div className={`goal-card-v2 ${isChecked ? 'selectable-card-selected' : ''}`} style={{ borderLeftColor: vis.border }}>
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                          <div className="d-flex align-items-center gap-2">
                            <input
                              type="checkbox"
                              className="form-check-input m-0 flex-shrink-0"
                              checked={isChecked}
                              aria-label={`Select ${g.title}`}
                              onChange={() => selection.toggle(g.id)}
                            />
                            <i className={`bi ${vis.icon}`} style={{ color: vis.iconColor, fontSize: '1.1rem' }} />
                            <span
                              className="badge rounded-pill fw-semibold"
                              style={{ background: vis.statusBg, color: vis.statusColor, fontSize: '0.68rem' }}
                            >
                              {g.status === 'Completed' && <i className="bi bi-check-circle-fill me-1" />}
                              {g.status === 'In Progress' && pct >= 50 ? 'On Track' : g.status}
                            </span>
                          </div>
                          <div className="d-flex align-items-center gap-1">
                            <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" title="Milestones" aria-label="Goal milestones" onClick={() => void loadMilestones(g)}>
                              <i className="bi bi-flag" style={{ fontSize: '0.8rem' }} />
                            </button>
                            <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" title="Edit goal" aria-label="Edit goal" onClick={() => openEdit(g)}>
                              <i className="bi bi-pencil" style={{ fontSize: '0.8rem' }} />
                            </button>
                            <ConfirmDialog
                              title="Delete goal?"
                              message={`Remove “${g.title}”?`}
                              danger
                              onConfirm={async () => {
                                await api.del(`/api/goals/${g.id}`);
                                await Promise.all([goals.reload(), allMilestones.reload()]);
                                if (activeGoal?.id === g.id) setActiveGoal(null);
                              }}
                              trigger={(open) => (
                                <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" title="Delete goal" aria-label="Delete goal" onClick={open}>
                                  <i className="bi bi-trash3" style={{ fontSize: '0.8rem' }} />
                                </button>
                              )}
                            />
                          </div>
                        </div>

                        <div className="fw-bold mb-1" style={{ fontSize: '0.92rem' }}>{g.title}</div>
                        <p className="text-muted-ayuob mb-3" style={{ fontSize: '0.76rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 34 }}>
                          {g.description || g.success_criteria || 'No description added yet.'}
                        </p>

                        <div className="mt-auto">
                          {g.measurable && g.target_value != null && (
                            <div className="text-muted-ayuob mb-1" style={{ fontSize: '0.7rem' }}>
                              {g.current_value ?? 0} / {g.target_value} {g.unit ?? ''}
                            </div>
                          )}
                          <div className="d-flex align-items-center gap-2 mb-3">
                            <div className="progress flex-grow-1" style={{ height: 6 }}>
                              <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: vis.barColor }} />
                            </div>
                            <strong style={{ fontSize: '0.76rem' }}>{pct}%</strong>
                          </div>

                          <div className="d-flex align-items-center justify-content-between pt-2 border-top border-ayuob" style={{ fontSize: '0.72rem' }}>
                            <span className="text-muted-ayuob">
                              <i className="bi bi-calendar3 me-1" />
                              {g.target_date ? new Date(`${g.target_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No target'}
                            </span>
                            <span className="badge rounded-pill fw-semibold" style={{ background: vis.catBg, color: vis.catColor, fontSize: '0.66rem' }}>
                              {g.category === 'Five-Year Vision' ? 'Long-Term' : g.category}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : view === 'list' ? (
              <div className="dash-card">
                <div className="d-flex flex-column gap-2">
                  {filtered.map((g) => {
                    const vis = goalVisual(g);
                    const pct = Math.round(Number(g.progress) || 0);
                    return (
                      <div key={g.id} className={`border border-ayuob rounded-3 p-3 d-flex flex-wrap align-items-center gap-3 ${selection.isSelected(g.id) ? 'selectable-card-selected' : ''}`} style={{ borderLeft: `4px solid ${vis.border}` }}>
                        <input
                          type="checkbox"
                          className="form-check-input m-0 flex-shrink-0"
                          checked={selection.isSelected(g.id)}
                          aria-label={`Select ${g.title}`}
                          onChange={() => selection.toggle(g.id)}
                        />
                        <div className="flex-grow-1 min-w-0">
                          <div className="d-flex align-items-center gap-2">
                            <strong className="small text-truncate">{g.title}</strong>
                            <span className="badge rounded-pill" style={{ background: vis.statusBg, color: vis.statusColor, fontSize: '0.65rem' }}>{g.status}</span>
                            <span className="badge rounded-pill" style={{ background: vis.catBg, color: vis.catColor, fontSize: '0.65rem' }}>{g.category}</span>
                          </div>
                          {g.description && <div className="small text-muted-ayuob text-truncate mt-1">{g.description}</div>}
                        </div>
                        <div style={{ width: 140 }}>
                          <div className="d-flex align-items-center gap-2">
                            <div className="progress flex-grow-1" style={{ height: 6 }}>
                              <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: vis.barColor }} />
                            </div>
                            <span className="small fw-semibold">{pct}%</span>
                          </div>
                        </div>
                        <div className="d-flex gap-1">
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void loadMilestones(g)}>Milestones</button>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEdit(g)}>Edit</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="dash-card">
                <div className="timeline">
                  {[...filtered].sort((a, b) => (a.target_date ?? '9999').localeCompare(b.target_date ?? '9999')).map((g) => (
                    <div className="timeline-item d-flex align-items-start gap-2" key={g.id}>
                      <input
                        type="checkbox"
                        className="form-check-input mt-1 flex-shrink-0"
                        checked={selection.isSelected(g.id)}
                        aria-label={`Select ${g.title}`}
                        onChange={() => selection.toggle(g.id)}
                      />
                      <div className="flex-grow-1 min-w-0">
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <strong className="small">{g.title}</strong>
                          <span className="small fw-semibold">{Math.round(Number(g.progress) || 0)}%</span>
                        </div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                          {g.category} · {g.status} · {g.target_date ? `Target ${new Date(`${g.target_date}T00:00:00`).toLocaleDateString()}` : 'No target date'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar: Upcoming Milestones + Promo Card */}
          <div className="col-12 col-xl-3">
            <div className="dash-card mb-3">
              <div className="dash-card-head mb-3">
                <h3 className="dash-card-title">
                  <i className="bi bi-flag-fill text-danger" />
                  Upcoming Milestones
                </h3>
                {goals.items[0] && (
                  <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => void loadMilestones(goals.items[0])}>
                    Manage →
                  </button>
                )}
              </div>

              {allMilestones.loading ? (
                <LoadingSkeleton rows={4} />
              ) : upcomingMilestones.length === 0 ? (
                <div className="small text-muted-ayuob py-2">
                  No upcoming milestones yet. Click the flag icon on any goal to add milestones.
                </div>
              ) : (
                <div className="goal-milestone-rail">
                  {upcomingMilestones.map((m, idx) => {
                    const dotColor = idx === 0 ? '#2563eb' : idx === 1 ? '#22c55e' : '#94a3b8';
                    const parent = goalById[m.goal_id];
                    return (
                      <div className="goal-milestone-item" key={m.id}>
                        <span className="goal-milestone-dot" style={{ background: dotColor }} />
                        <div className="d-flex align-items-start justify-content-between gap-2">
                          <div className="min-w-0">
                            <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                              {m.due_date ? new Date(`${m.due_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Upcoming'}
                            </div>
                            <div className="small fw-semibold text-truncate">{m.title}</div>
                            {parent && <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.68rem' }}>{parent.title}</div>}
                          </div>
                          <input
                            type="checkbox"
                            className="form-check-input mt-1 flex-shrink-0"
                            checked={m.completed}
                            aria-label={`Complete ${m.title}`}
                            onChange={() => void toggleInlineMilestone(m)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Dream Big CTA Card */}
            <div className="promo-dark-card">
              <svg className="promo-art" viewBox="0 0 110 100" aria-hidden="true">
                <circle cx="24" cy="22" r="2" fill="#97f827" opacity="0.85" />
                <circle cx="88" cy="18" r="1.5" fill="#fff" opacity="0.8" />
                <path d="M58 14 C74 22, 82 44, 64 68 L44 48 C50 32, 54 22, 58 14 Z" fill="#38bdf8" opacity="0.4" />
                <path d="M68 10 C80 24, 80 46, 62 66 L50 54 C56 38, 62 22, 68 10 Z" fill="#97f827" opacity="0.55" />
              </svg>
              <div className="position-relative" style={{ zIndex: 1 }}>
                <h4 className="fw-bold mb-1" style={{ fontSize: '1.08rem', color: '#fff', lineHeight: 1.25 }}>
                  Dream Big,<br />Achieve More!
                </h4>
                <p className="promo-sub mb-3">“Your goals are the roadmap to a greater future.”</p>
                <a
                  href="/goals/new"
                  className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold text-decoration-none"
                >
                  Keep Going →
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Create / Edit Goal Modal */}
        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit goal' : 'New goal'} size="lg">
          {form && (
            <form onSubmit={save} noValidate>
              {error && <div className="alert alert-danger small">{error}</div>}
              <div className="row g-3">
                <div className="col-md-8">
                  <label className="form-label small fw-semibold">Title</label>
                  <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Category</label>
                  <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as GoalCategory })}>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Description</label>
                  <textarea className="form-control" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Success criteria</label>
                  <textarea className="form-control" rows={2} value={form.success_criteria} onChange={(e) => setForm({ ...form, success_criteria: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Target date</label>
                  <input type="date" className="form-control" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Status</label>
                  <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Goal['status'] })}>
                    {['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Progress %</label>
                  <input type="number" min={0} max={100} className="form-control" value={form.progress} onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })} />
                </div>
                <div className="col-12 form-check ms-2">
                  <input className="form-check-input" type="checkbox" id="measurable" checked={form.measurable} onChange={(e) => setForm({ ...form, measurable: e.target.checked })} />
                  <label className="form-check-label small" htmlFor="measurable">Measurable goal</label>
                </div>
                {form.measurable && (
                  <>
                    <div className="col-md-4">
                      <label className="form-label small">Target value</label>
                      <input type="number" className="form-control" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small">Current value</label>
                      <input type="number" className="form-control" value={form.current_value} onChange={(e) => setForm({ ...form, current_value: Number(e.target.value) })} />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small">Unit</label>
                      <input className="form-control" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
                    </div>
                  </>
                )}
              </div>
              <div className="d-flex justify-content-end gap-2 mt-4">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button>
              </div>
            </form>
          )}
        </Modal>

        {/* Goal Milestones Modal */}
        <Modal open={activeGoal !== null} onClose={() => setActiveGoal(null)} title={`Milestones · ${activeGoal?.title ?? ''}`}>
          <form className="row g-2 mb-3" onSubmit={addMilestone}>
            <div className="col-sm-7">
              <input className="form-control form-control-sm" placeholder="Milestone title…" value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} />
            </div>
            <div className="col-sm-3">
              <input type="date" className="form-control form-control-sm" aria-label="Milestone due date" value={milestoneDue} onChange={(e) => setMilestoneDue(e.target.value)} />
            </div>
            <div className="col-sm-2 d-grid">
              <button className="btn btn-accent btn-sm">Add</button>
            </div>
          </form>
          {milestones.length === 0 ? (
            <EmptyState icon="bi-flag" title="No milestones" />
          ) : (
            milestones.map((m) => (
              <div className="d-flex align-items-center gap-2 mb-2" key={m.id}>
                <input
                  type="checkbox"
                  className="form-check-input"
                  checked={m.completed}
                  onChange={async () => {
                    await api.patch(`/api/milestones/goals/${m.id}`, { completed: !m.completed });
                    if (activeGoal) await loadMilestones(activeGoal);
                    await Promise.all([goals.reload(), allMilestones.reload()]);
                  }}
                />
                <span className={`small flex-grow-1 ${m.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>
                  {m.title}
                  {m.due_date && <span className="text-muted-ayuob ms-2" style={{ fontSize: '0.7rem' }}>({new Date(`${m.due_date}T00:00:00`).toLocaleDateString()})</span>}
                </span>
                <ConfirmDialog
                  title="Delete milestone?"
                  message={`Remove “${m.title}”?`}
                  danger
                  onConfirm={async () => {
                    await api.del(`/api/milestones/goals/${m.id}`);
                    if (activeGoal) await loadMilestones(activeGoal);
                    await Promise.all([goals.reload(), allMilestones.reload()]);
                  }}
                  trigger={(open) => (
                    <button className="btn btn-sm btn-outline-danger border-0" onClick={open}>
                      <i className="bi bi-trash" />
                    </button>
                  )}
                />
              </div>
            ))
          )}
        </Modal>
    </AppShell>
  );
}
