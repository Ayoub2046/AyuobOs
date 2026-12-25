import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import { useApiData, useApiList } from '../../hooks/useApi';
import PastelStatCard from '../../components/ui/PastelStatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import { DoughnutChart, MultiLineChart } from '../../components/charts';
import type { ActivityLog, Goal, Task } from '../../types';

interface Summary {
  period: { from: string; to: string };
  stats: Record<string, number>;
  productivity: { daily: Record<string, number>; weekly: Record<string, number>; by_weekday: Record<string, number> };
  project_status: Record<string, number>;
  task_status: Record<string, number>;
  time_per_project: Record<string, number>;
}

interface FocusStats {
  total_minutes: number;
  by_day: Record<string, number>;
}

type RangeKey = '7' | '30' | '90' | '365' | 'custom';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1d ago' : `${days}d ago`;
}

function activityMeta(a: ActivityLog): { icon: string; bg: string; color: string; text: string } {
  const t = (a.entity_type || 'item').toLowerCase();
  const act = a.action ? `${a.action.charAt(0).toUpperCase()}${a.action.slice(1)}` : 'Updated';
  const title = typeof a.metadata?.title === 'string' && a.metadata.title.trim()
    ? a.metadata.title.trim()
    : typeof a.metadata?.name === 'string' && a.metadata.name.trim()
      ? a.metadata.name.trim()
      : null;
  const text = title ? `${act} ${t}: ${title}` : `${act} ${t}`;
  if (a.action === 'complete' || t.includes('task')) return { icon: 'bi-check-circle-fill', bg: 'rgba(34,197,94,0.14)', color: '#16a34a', text };
  if (t.includes('goal')) return { icon: 'bi-trophy-fill', bg: 'rgba(245,158,11,0.16)', color: '#d97706', text };
  if (t.includes('note')) return { icon: 'bi-file-earmark-text-fill', bg: 'rgba(37,99,235,0.12)', color: '#2563eb', text };
  return { icon: 'bi-folder-fill', bg: 'rgba(124,58,237,0.12)', color: '#7c3aed', text };
}

const cat3DPalette = [
  { front: 'linear-gradient(180deg, #b8ff54 0%, #65c915 100%)', side: 'linear-gradient(180deg, #57ad10 0%, #2e6405 100%)', top: 'linear-gradient(135deg, #ffffff 0%, #97f827 100%)', glow: 'rgba(151, 248, 39, 0.45)', accent: '#84e61f' },
  { front: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 100%)', side: 'linear-gradient(180deg, #1d4ed8 0%, #1e3a8a 100%)', top: 'linear-gradient(135deg, #ffffff 0%, #60a5fa 100%)', glow: 'rgba(56, 189, 248, 0.45)', accent: '#38bdf8' },
  { front: 'linear-gradient(180deg, #c084fc 0%, #7c3aed 100%)', side: 'linear-gradient(180deg, #6d28d9 0%, #4c1d95 100%)', top: 'linear-gradient(135deg, #ffffff 0%, #c084fc 100%)', glow: 'rgba(192, 132, 252, 0.45)', accent: '#c084fc' },
  { front: 'linear-gradient(180deg, #fcd34d 0%, #f59e0b 100%)', side: 'linear-gradient(180deg, #d97706 0%, #92400e 100%)', top: 'linear-gradient(135deg, #ffffff 0%, #fde047 100%)', glow: 'rgba(251, 191, 36, 0.45)', accent: '#fbbf24' },
  { front: 'linear-gradient(180deg, #38bdf8 0%, #0284c7 100%)', side: 'linear-gradient(180deg, #0369a1 0%, #0c4a6e 100%)', top: 'linear-gradient(135deg, #ffffff 0%, #7dd3fc 100%)', glow: 'rgba(14, 165, 233, 0.45)', accent: '#38bdf8' },
];

const donutPalette = ['#84e61f', '#2563eb', '#7c3aed', '#f59e0b', '#0ea5e9'];

export default function AnalyticsPage() {
  return (
    <ProtectedRoute>
      <AnalyticsPageContent />
    </ProtectedRoute>
  );
}

function AnalyticsPageContent() {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  const [range, setRange] = useState<RangeKey>('30');
  const [showCustom, setShowCustom] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const tasks = useApiList<Task>('/api/tasks', { page_size: 300 });
  const goals = useApiList<Goal>('/api/goals', { page_size: 200 });
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 6 });
  const focus = useApiData<FocusStats>('/api/focus/stats');

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      let params: Record<string, string> = {};
      if (range === 'custom') {
        if (from) params.from = new Date(from).toISOString();
        if (to) params.to = new Date(to).toISOString();
      } else {
        const days = Number(range);
        params = { from: new Date(Date.now() - days * 864e5).toISOString(), to: new Date().toISOString() };
      }
      setData(await api.get<Summary>('/api/analytics/summary', params));
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : 'Could not load analytics');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    return subscribeRealtimeSync({
      userId,
      topics: ['tasks', 'study', 'focus', 'goals', 'projects', 'all'],
      tables: ['tasks', 'learning_sessions', 'focus_sessions', 'goals', 'projects'],
      onEvent: () => {
        void load(true);
        void tasks.silentReload();
        void goals.silentReload();
        void focus.silentReload();
        void activity.silentReload();
      },
      debounceMs: 250,
      pollIntervalMs: 25_000,
    });
  }, [userId, load, tasks.silentReload, goals.silentReload, focus.silentReload, activity.silentReload]);

  const stats = data?.stats ?? {};
  const focusHours = Math.round(((stats.focus_minutes ?? 0) / 60) * 10) / 10;
  const learningHours = Math.round(((stats.learning_minutes ?? 0) / 60) * 10) / 10;
  const totalGoals = goals.items.length;
  const completedGoals = goals.items.filter((g) => g.status === 'Completed').length;

  const weekdaySeries = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const byWd = data?.productivity?.by_weekday ?? {};
    const taskVals = days.map((d) => byWd[d] ?? 0);

    // Aggregate focus hours by weekday from focus.by_day
    const focusWd: Record<string, number> = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
    const wdMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (const [isoDay, mins] of Object.entries(focus.data?.by_day ?? {})) {
      const wd = wdMap[new Date(`${isoDay}T00:00:00Z`).getUTCDay()];
      focusWd[wd] = (focusWd[wd] ?? 0) + mins / 60;
    }
    const focusVals = days.map((d) => Math.round((focusWd[d] ?? 0) * 10) / 10);
    return { labels: days, taskVals, focusVals };
  }, [data, focus.data]);

  const timeDist = useMemo(() => {
    const raw = data?.time_per_project ?? {};
    const entries = Object.entries(raw).sort((a, b) => b[1] - a[1]);
    if (entries.length > 0) {
      const totalMins = entries.reduce((s, [, m]) => s + m, 0) || 1;
      const top = entries.slice(0, 3);
      const rest = entries.slice(3).reduce((s, [, m]) => s + m, 0);
      if (rest > 0) top.push(['Others', rest]);
      return {
        totalLabel: `${Math.round((totalMins / 60) * 10) / 10}h`,
        totalSub: 'Total Time',
        items: top.map(([name, mins]) => ({
          name,
          value: mins,
          detail: `${Math.round((mins / 60) * 10) / 10}h`,
          pct: Math.round((mins / totalMins) * 100),
        })),
      };
    }
    const projSt = Object.entries(data?.project_status ?? {});
    const totalP = projSt.reduce((s, [, v]) => s + v, 0) || 1;
    return {
      totalLabel: String(stats.total_projects ?? 0),
      totalSub: 'Projects',
      items: projSt.slice(0, 4).map(([name, count]) => ({
        name,
        value: count,
        detail: `${count}`,
        pct: Math.round((count / totalP) * 100),
      })),
    };
  }, [data, stats.total_projects]);

  const categoryBars = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tasks.items) {
      const cat = t.category || 'General';
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    const total = tasks.items.length || 1;
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 4);
    const others = sorted.slice(4).reduce((s, [, c]) => s + c, 0);
    if (others > 0) top.push(['Others', others]);
    return top.map(([name, count]) => ({
      name,
      count,
      pct: Math.round((count / total) * 100),
    }));
  }, [tasks.items]);

  const activeDays = useMemo(() => {
    const daily = data?.productivity?.daily ?? {};
    return Object.values(daily).filter((v) => v > 0).length;
  }, [data]);

  const overallProductivity = useMemo(() => {
    const scores = [
      Number(stats.task_completion_rate ?? 0),
      Number(stats.goal_completion_rate ?? 0),
      Number(stats.average_project_progress ?? 0),
    ].filter((n) => !Number.isNaN(n));
    return scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  }, [stats]);

  const rangeDaysNum = range === 'custom' ? 30 : Number(range);
  const avgDailyFocus = (Math.round((focusHours / Math.max(1, rangeDaysNum)) * 10) / 10).toFixed(1);

  return (
    <AppShell title="Analytics" subtitle="Track your productivity, analyze your performance, and discover insights." breadcrumbs={['Analytics']} hideHeader>
        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-lime" aria-hidden="true">
              <i className="bi bi-graph-up-arrow" />
            </span>
            <div>
              <h1 className="page-title fw-bold">Analytics</h1>
              <p className="page-subtitle mb-0">Track your productivity, analyze your performance, and discover insights.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary rounded-3 px-3 py-2 fw-semibold"
              onClick={() => setShowCustom((s) => !s)}
            >
              <i className="bi bi-calendar3 me-2" />
              {data
                ? `${new Date(data.period.from).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date(data.period.to).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                : 'Select range'}
            </button>

            <div className="view-switcher" role="group" aria-label="Date range">
              {([['7', '7D'], ['30', '30D'], ['90', '3M'], ['365', '1Y']] as [RangeKey, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`view-switcher-btn ${range === key ? 'active' : ''}`}
                  style={range === key ? { background: '#97f827', color: '#08172b' } : undefined}
                  onClick={() => { setRange(key); setShowCustom(false); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {showCustom && (
          <div className="dash-card p-3 mb-3 d-flex flex-wrap align-items-end gap-3">
            <div>
              <label className="form-label small mb-1" htmlFor="analytics-from">From</label>
              <input id="analytics-from" type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="form-label small mb-1" htmlFor="analytics-to">To</label>
              <input id="analytics-to" type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <button type="button" className="btn btn-accent btn-sm rounded-3" onClick={() => { setRange('custom'); void load(); }}>
              Apply Custom Range
            </button>
          </div>
        )}

        <ErrorBanner error={error} onRetry={() => void load()} />

        {loading ? (
          <LoadingSkeleton cards={8} />
        ) : !data ? (
          <EmptyState icon="bi-bar-chart" title="Analytics unavailable" />
        ) : (
          <>
            {/* 4 Pastel KPI Cards */}
            <div className="row g-3 mb-4">
              <div className="col-6 col-xl-3">
                <PastelStatCard
                  variant="blue"
                  icon="bi-check-circle-fill"
                  value={stats.total_tasks ?? 0}
                  label="Total Tasks"
                  badge={`${stats.completed_tasks ?? 0} done`}
                />
              </div>
              <div className="col-6 col-xl-3">
                <PastelStatCard
                  variant="green"
                  icon="bi-clock-fill"
                  value={`${focusHours}h`}
                  label="Focus Hours"
                  badge={`${stats.focus_sessions ?? 0} sessions`}
                />
              </div>
              <div className="col-6 col-xl-3">
                <PastelStatCard
                  variant="purple"
                  icon="bi-trophy-fill"
                  value={`${completedGoals} / ${totalGoals}`}
                  label="Completed Goals"
                  badge={`${stats.goal_completion_rate ?? 0}%`}
                />
              </div>
              <div className="col-6 col-xl-3">
                <PastelStatCard
                  variant="amber"
                  icon="bi-mortarboard-fill"
                  value={`${learningHours}h`}
                  label="Learning Hours"
                  badge={`${stats.average_project_progress ?? 0}% proj`}
                />
              </div>
            </div>

            {/* Row 3: Productivity Overview + Time Distribution + Dark Insights Card */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-6">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-bar-chart-fill text-primary" />
                      Productivity Overview
                    </h3>
                    <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                      By Weekday
                    </span>
                  </div>
                  <MultiLineChart
                    labels={weekdaySeries.labels}
                    series={[
                      { label: 'Tasks Completed', values: weekdaySeries.taskVals, color: '#84e61f', fill: true },
                      { label: 'Focus Hours', values: weekdaySeries.focusVals, color: '#2563eb', fill: true },
                    ]}
                    height={230}
                  />
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-pie-chart-fill text-primary" />
                      Time Distribution
                    </h3>
                  </div>
                  <div className="d-flex flex-column align-items-center my-auto gap-3">
                    <div style={{ width: 136 }}>
                      <DoughnutChart
                        labels={timeDist.items.length ? timeDist.items.map((i) => i.name) : ['No data']}
                        values={timeDist.items.length ? timeDist.items.map((i) => i.value) : [1]}
                        colors={donutPalette}
                        showLegend={false}
                        cutout="72%"
                        borderRadius={5}
                        centerLabel={timeDist.totalLabel}
                        centerSub={timeDist.totalSub}
                        height={136}
                      />
                    </div>
                    <div className="w-100 small" style={{ fontSize: '0.75rem' }}>
                      {timeDist.items.map((item, idx) => (
                        <div key={item.name} className="d-flex justify-content-between py-1">
                          <span className="d-inline-flex align-items-center gap-2 text-truncate">
                            <span className="status-dot" style={{ background: donutPalette[idx % donutPalette.length] }} />
                            <span className="text-truncate">{item.name}</span>
                          </span>
                          <span className="text-nowrap ms-2">
                            <span className="text-muted-ayuob me-1">{item.detail}</span>
                            <strong>{item.pct}%</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="promo-dark-card h-100 d-flex flex-column justify-content-between">
                  <div>
                    <h3 className="fw-bold mb-3 d-flex align-items-center gap-2" style={{ fontSize: '1rem', color: '#fff' }}>
                      <i className="bi bi-lightbulb-fill" style={{ color: '#97f827' }} />
                      Insights
                    </h3>
                    <div className="d-flex flex-column gap-3 small" style={{ color: 'rgba(255,255,255,0.88)', fontSize: '0.8rem' }}>
                      <div className="d-flex align-items-start gap-2">
                        <i className="bi bi-graph-up-arrow flex-shrink-0 mt-1" style={{ color: '#97f827' }} />
                        <span>Task completion rate is <strong>{stats.task_completion_rate ?? 0}%</strong> across {stats.total_tasks ?? 0} tracked tasks.</span>
                      </div>
                      <div className="d-flex align-items-start gap-2">
                        <i className="bi bi-trophy-fill flex-shrink-0 mt-1" style={{ color: '#97f827' }} />
                        <span>You completed <strong>{completedGoals}</strong> goal(s) and <strong>{stats.completed_projects ?? 0}</strong> project(s).</span>
                      </div>
                      <div className="d-flex align-items-start gap-2">
                        <i className="bi bi-clock-fill flex-shrink-0 mt-1" style={{ color: '#97f827' }} />
                        <span>Logged <strong>{focusHours}h</strong> focus time (~{avgDailyFocus}h/day) and <strong>{learningHours}h</strong> study time.</span>
                      </div>
                    </div>
                  </div>

                  <a href="/reports" className="btn btn-accent btn-sm rounded-pill w-100 fw-semibold mt-4">
                    View Detailed Report →
                  </a>
                </div>
              </div>
            </div>

            {/* Row 4: Productivity by Category + Recent Activity + Performance Summary */}
            <div className="row g-3 align-items-stretch">
              <div className="col-12 col-lg-4">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-pie-chart-fill text-primary" />
                      Productivity by Category
                    </h3>
                    <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                      Tasks
                    </span>
                  </div>
                  {categoryBars.length === 0 ? (
                    <EmptyState icon="bi-bar-chart" title="No categorized tasks" message="Add tasks with categories to compare output." />
                  ) : (
                    <div className="cat-3d-stage mt-auto">
                      {categoryBars.map((bar, idx) => {
                        const pal = cat3DPalette[idx % cat3DPalette.length];
                        const hPct = Math.min(100, Math.max(18, Math.round(bar.pct * 1.45)));
                        return (
                          <div
                            className="cat-3d-col"
                            key={bar.name}
                            style={{ '--pillar-delay': `${idx * 90}ms` } as React.CSSProperties}
                            title={`${bar.name}: ${bar.count} tasks (${bar.pct}%)`}
                          >
                            <div className="cat-3d-badge" style={{ color: pal.accent }}>
                              {bar.pct}%
                            </div>
                            <div className="cat-3d-pillar-slot">
                              <div className="cat-3d-floor-shadow" style={{ background: pal.glow }} />
                              <div className="cat-3d-prism" style={{ height: `${hPct}%` }}>
                                <span className="cat-3d-face-front" style={{ background: pal.front }} />
                                <span className="cat-3d-face-side" style={{ background: pal.side }} />
                                <span className="cat-3d-face-top" style={{ background: pal.top }} />
                              </div>
                            </div>
                            <div className="cat-3d-label text-truncate w-100 text-center">
                              {bar.name}
                            </div>
                            <div className="cat-3d-count">{bar.count} tasks</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-lg-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-lightning-charge-fill text-primary" />
                      Recent Activity
                    </h3>
                    <a className="dash-link" href="/reports">View All →</a>
                  </div>
                  {activity.loading ? (
                    <LoadingSkeleton rows={4} />
                  ) : activity.items.length === 0 ? (
                    <EmptyState icon="bi-clock-history" title="No activity yet" message="Completed tasks, notes, and milestones appear here." />
                  ) : (
                    activity.items.slice(0, 5).map((a) => {
                      const meta = activityMeta(a);
                      return (
                        <div className="activity-row align-items-center" key={a.id}>
                          <span className="notif-ico" style={{ background: meta.bg, color: meta.color, width: 28, height: 28, fontSize: '0.8rem' }}>
                            <i className={`bi ${meta.icon}`} />
                          </span>
                          <div className="flex-grow-1 min-w-0 small fw-medium text-truncate">{meta.text}</div>
                          <span className="notif-time">{timeAgo(a.created_at)}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="col-12 col-lg-4">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-star-fill text-success" />
                      Performance Summary
                    </h3>
                  </div>

                  <div className="d-flex align-items-center gap-3 mb-3">
                    <div style={{ width: 120, flexShrink: 0 }}>
                      <DoughnutChart
                        labels={['Score', 'Remaining']}
                        values={[overallProductivity, Math.max(0, 100 - overallProductivity)]}
                        colors={['#84e61f', 'rgba(100,116,139,0.14)']}
                        showLegend={false}
                        cutout="74%"
                        borderRadius={8}
                        centerLabel={`${overallProductivity}%`}
                        centerSub="Overall"
                        height={120}
                      />
                    </div>
                    <div className="flex-grow-1 small d-flex flex-column gap-2" style={{ fontSize: '0.76rem' }}>
                      <div className="d-flex align-items-center gap-2">
                        <i className="bi bi-graph-up-arrow text-success" />
                        <span><strong>{stats.task_completion_rate ?? 0}%</strong> task completion</span>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <i className="bi bi-calendar-check text-primary" />
                        <span><strong>{activeDays}</strong> active days</span>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <i className="bi bi-clock-fill text-success" />
                        <span><strong>{focusHours}h</strong> focus logged</span>
                      </div>
                      <div className="d-flex align-items-center gap-2">
                        <i className="bi bi-star-fill text-warning" />
                        <span><strong>{completedGoals}</strong> goals completed</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="mt-auto rounded-3 px-3 py-2 d-flex align-items-center gap-2 small fw-medium"
                    style={{ background: 'rgba(132, 230, 31, 0.16)', color: '#14532d' }}
                  >
                    <i className="bi bi-trophy-fill text-success fs-5 flex-shrink-0" />
                    <span>
                      {overallProductivity >= 70
                        ? "Excellent! You're on track to achieve your annual goals."
                        : 'Steady progress! Keep closing tasks and focus blocks.'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
    </AppShell>
  );
}
