import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import StatCard from '../../components/ui/StatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import { BarChart, DoughnutChart, LineChart } from '../../components/charts';

interface Summary {
  period: { from: string; to: string };
  stats: Record<string, number>;
  productivity: { daily: Record<string, number>; weekly: Record<string, number>; by_weekday: Record<string, number> };
  project_status: Record<string, number>;
  task_status: Record<string, number>;
  time_per_project: Record<string, number>;
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<'7' | '30' | '90' | 'custom'>('30');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      let params: Record<string, string> = {};
      if (range === 'custom') {
        if (from) params.from = new Date(from).toISOString();
        if (to) params.to = new Date(to).toISOString();
      } else {
        const days = Number(range);
        params = { from: new Date(Date.now() - days * 864e5).toISOString(), to: new Date().toISOString() };
      }
      setData(await api.get<Summary>('/api/analytics/summary', params));
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load analytics'); }
    finally { setLoading(false); }
  }, [range, from, to]);

  useEffect(() => { void load(); }, [load]);

  const stats = data?.stats ?? {};
  const daily = data?.productivity?.daily ?? {};
  const dailyKeys = Object.keys(daily).slice(-60);

  return (
    <ProtectedRoute>
      <AppShell title="Analytics" subtitle="Every number comes from your own records" breadcrumbs={['Analytics']}
        actions={<a className="btn btn-outline-secondary btn-sm" href="/reports"><i className="bi bi-file-earmark-arrow-down me-1" />Reports & exports</a>}>
        <div className="card-ayuob p-3 mb-3 d-flex flex-wrap align-items-end gap-3">
          <div className="btn-group btn-group-sm" role="group" aria-label="Date range">
            {([['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['custom', 'Custom']] as const).map(([key, label]) => (
              <button key={key} className={`btn ${range === key ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setRange(key)}>{label}</button>
            ))}
          </div>
          {range === 'custom' && <>
            <div><label className="form-label small mb-1" htmlFor="analytics-from">From</label><input id="analytics-from" type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div><label className="form-label small mb-1" htmlFor="analytics-to">To</label><input id="analytics-to" type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            <button className="btn btn-accent btn-sm" onClick={() => void load()}>Apply</button>
          </>}
          {data && <div className="small text-muted-ayuob ms-auto">Period: {new Date(data.period.from).toLocaleDateString()} — {new Date(data.period.to).toLocaleDateString()}</div>}
        </div>

        <ErrorBanner error={error} onRetry={() => void load()} />
        {loading ? <LoadingSkeleton cards={8} /> : !data ? <EmptyState icon="bi-bar-chart" title="Analytics unavailable" /> : (
          <>
            <div className="row g-3 mb-4">
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Projects" value={stats.total_projects} icon="bi-kanban" /></div>
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Active projects" value={stats.active_projects} icon="bi-activity" /></div>
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Tasks completed" value={stats.completed_tasks} icon="bi-check2-square" /></div>
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Task completion" value={`${stats.task_completion_rate}%`} icon="bi-percent" /></div>
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Focus hours" value={(Math.round((stats.focus_minutes ?? 0) / 6) / 10).toFixed(1)} icon="bi-stopwatch" /></div>
              <div className="col-6 col-md-4 col-xl-2"><StatCard label="Goal completion" value={`${stats.goal_completion_rate}%`} icon="bi-bullseye" /></div>
            </div>
            <div className="row g-3">
              <div className="col-lg-8"><div className="card-ayuob"><div className="card-header">Productivity trend <span className="small fw-normal text-muted-ayuob">· tasks completed per day</span></div><div className="card-body">
                {dailyKeys.length ? <LineChart labels={dailyKeys} values={dailyKeys.map((k) => daily[k])} height={260} /> : <EmptyState icon="bi-graph-up" title="No data in this range" message="Complete tasks to build a trend." />}
              </div></div></div>
              <div className="col-lg-4"><div className="card-ayuob"><div className="card-header">Project status</div><div className="card-body">
                {Object.keys(data.project_status).length ? <DoughnutChart labels={Object.keys(data.project_status)} values={Object.values(data.project_status)} height={260} /> : <EmptyState icon="bi-pie-chart" title="No projects" />}
              </div></div></div>
              <div className="col-lg-6"><div className="card-ayuob"><div className="card-header">Task completion by weekday</div><div className="card-body"><BarChart labels={Object.keys(data.productivity.by_weekday)} values={Object.values(data.productivity.by_weekday)} label="Completed tasks" height={240} color="#1A2853" /></div></div></div>
              <div className="col-lg-6"><div className="card-ayuob"><div className="card-header">Task status distribution</div><div className="card-body">
                {Object.keys(data.task_status).length ? <DoughnutChart labels={Object.keys(data.task_status)} values={Object.values(data.task_status)} height={240} /> : <EmptyState icon="bi-pie-chart" title="No tasks" />}
              </div></div></div>
              <div className="col-12"><div className="card-ayuob"><div className="card-header">Time distribution by project <span className="small fw-normal text-muted-ayuob">· focus minutes</span></div><div className="card-body">
                {Object.keys(data.time_per_project).length ? <BarChart labels={Object.keys(data.time_per_project)} values={Object.values(data.time_per_project)} label="Minutes" height={240} color="#97F827" /> : <EmptyState icon="bi-clock" title="No focus time recorded" message="Complete focus sessions linked to projects to see this chart." />}
              </div></div></div>
              <div className="col-md-6"><div className="card-ayuob"><div className="card-body"><StatCard label="Learning hours" value={(Math.round((stats.learning_minutes ?? 0) / 6) / 10).toFixed(1)} icon="bi-mortarboard" /></div></div></div>
              <div className="col-md-6"><div className="card-ayuob"><div className="card-body"><StatCard label="Average project progress" value={`${stats.average_project_progress ?? 0}%`} icon="bi-bar-chart" /></div></div></div>
            </div>
          </>
        )}
      </AppShell>
    </ProtectedRoute>
  );
}
