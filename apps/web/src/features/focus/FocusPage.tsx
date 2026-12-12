import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { FocusSession, Project, Task } from '../../types';
import StatCard from '../../components/ui/StatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import { BarChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';

type Mode = 'focus' | 'short_break' | 'long_break' | 'custom';
const durations: Record<Mode, number> = { focus: 25, short_break: 5, long_break: 15, custom: 10 };
const labels: Record<Mode, string> = { focus: 'Focus', short_break: 'Short break', long_break: 'Long break', custom: 'Custom' };

interface FocusStats { total_minutes: number; session_count: number; break_minutes: number; by_day: Record<string, number>; by_week: Record<string, number> }

function fmt(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function FocusPage() {
  const [mode, setMode] = useState<Mode>('focus');
  const [customMinutes, setCustomMinutes] = useState(10);
  const [remaining, setRemaining] = useState(durations.focus * 60);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 300 });
  const stats = useApiData<FocusStats>('/api/focus/stats');
  const sessions = useApiList<FocusSession>('/api/focus', { page_size: 20, sort: 'started_at', dir: 'desc' });
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const totalSeconds = (mode === 'custom' ? customMinutes : durations[mode]) * 60;

  useEffect(() => { if (!running) return; const id = window.setInterval(() => setRemaining((r) => r - 1), 1000); return () => window.clearInterval(id); }, [running]);

  useEffect(() => {
    if (remaining > 0 || !running) return;
    setRunning(false);
    const activeMode = modeRef.current;
    void (async () => {
      try {
        setSaving(true);
        await api.post('/api/focus', {
          session_type: activeMode,
          duration_minutes: Math.round(totalSeconds / 60),
          started_at: startedAt ?? new Date(Date.now() - totalSeconds * 1000).toISOString(),
          ended_at: new Date().toISOString(),
          completed: true,
          project_id: projectId || null,
          task_id: taskId || null,
        });
        toast.success(`${labels[activeMode]} session saved`, `${Math.round(totalSeconds / 60)} minutes recorded`);
        await stats.reload(); await sessions.reload();
      } catch (err) { toast.error('Could not save session', err instanceof Error ? err.message : undefined); }
      finally { setSaving(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, running]);

  function selectMode(next: Mode) {
    setMode(next); setRunning(false); setStartedAt(null);
    setRemaining((next === 'custom' ? customMinutes : durations[next]) * 60);
  }
  function toggle() {
    if (running) { setRunning(false); return; }
    if (remaining <= 0 || remaining === totalSeconds) setStartedAt(new Date().toISOString());
    setRunning(true);
  }
  function reset() { setRunning(false); setStartedAt(null); setRemaining(totalSeconds); }

  const byDay = useMemo(() => stats.data?.by_day ?? {}, [stats.data]);
  const chartDays = Object.keys(byDay).sort().slice(-14);
  const todayMinutes = useMemo(() => byDay[new Date().toISOString().slice(0, 10)] ?? 0, [byDay]);

  return (
    <ProtectedRoute>
      <AppShell title="Focus" subtitle="Pomodoro timer and time tracking" breadcrumbs={['Focus']}>
        <div className="row g-3">
          <div className="col-lg-7">
            <div className="card-ayuob p-4 text-center">
              <ul className="nav nav-pills justify-content-center mb-4">
                {(['focus', 'short_break', 'long_break', 'custom'] as Mode[]).map((m) => (
                  <li className="nav-item" key={m}><button className={`nav-link ${mode === m ? 'active' : ''}`} onClick={() => selectMode(m)}>{labels[m]}{m !== 'custom' && <span className="small ms-1 opacity-75">{durations[m]}m</span>}</button></li>
                ))}
              </ul>
              <div className="pomodoro-display" role="timer" aria-live="off">{fmt(Math.max(0, remaining))}</div>
              <div className="text-muted-ayuob small mt-2 text-capitalize">{labels[mode]} session · {Math.round(totalSeconds / 60)} minutes</div>
              {mode === 'custom' && !running && <div className="mx-auto mt-3" style={{ maxWidth: 220 }}><label className="form-label small" htmlFor="custom-minutes">Custom minutes</label><input id="custom-minutes" type="number" min={1} max={480} className="form-control form-control-sm" value={customMinutes} onChange={(e) => { const v = Math.max(1, Math.min(480, Number(e.target.value) || 1)); setCustomMinutes(v); setRemaining(v * 60); }} /></div>}
              <div className="d-flex justify-content-center gap-2 mt-4">
                <button className="btn btn-accent px-4" onClick={toggle} disabled={saving}>{running ? 'Pause' : remaining < totalSeconds ? 'Resume' : 'Start'}</button>
                <button className="btn btn-outline-secondary px-4" onClick={reset}>Reset</button>
              </div>
              <div className="row g-3 mt-4 text-start">
                <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="focus-project">Link project</label><select id="focus-project" className="form-select form-select-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">No project</option>{projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="focus-task">Link task</label><select id="focus-task" className="form-select form-select-sm" value={taskId} onChange={(e) => setTaskId(e.target.value)}><option value="">No task</option>{tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
              </div>
              {saving && <div className="small text-muted-ayuob mt-3">Saving session…</div>}
            </div>
          </div>
          <div className="col-lg-5">
            <div className="row g-3 mb-3">
              <div className="col-6"><StatCard label="Today's focus" value={`${Math.round(todayMinutes / 60 * 10) / 10}h`} icon="bi-clock" /></div>
              <div className="col-6"><StatCard label="Sessions (30d)" value={stats.data?.session_count ?? 0} icon="bi-stopwatch" /></div>
              <div className="col-6"><StatCard label="Total focus (30d)" value={`${Math.round((stats.data?.total_minutes ?? 0) / 60 * 10) / 10}h`} icon="bi-graph-up" /></div>
              <div className="col-6"><StatCard label="Breaks (30d)" value={`${Math.round((stats.data?.break_minutes ?? 0) / 60 * 10) / 10}h`} icon="bi-cup-hot" /></div>
            </div>
            <div className="card-ayuob"><div className="card-header">Daily focus minutes</div><div className="card-body">
              {stats.loading ? <LoadingSkeleton rows={4} /> : chartDays.length === 0 ? <EmptyState icon="bi-bar-chart" title="No sessions yet" message="Complete a focus session to see your trend." /> : <BarChart labels={chartDays} values={chartDays.map((d) => byDay[d])} label="Minutes" height={200} color="#002244" />}
            </div></div>
          </div>
          <div className="col-12"><div className="card-ayuob"><div className="card-header">Saved sessions</div><div className="card-body">
            {sessions.loading ? <LoadingSkeleton rows={4} /> : sessions.items.length === 0 ? <EmptyState icon="bi-stopwatch" title="No sessions recorded" message="Completed focus sessions are saved here." /> : (
              <div className="table-responsive"><table className="table table-ayuob table-hover mb-0"><thead><tr><th>Type</th><th>Duration</th><th>Started</th><th>Project</th><th>Status</th></tr></thead><tbody>
                {sessions.items.map((s) => <tr key={s.id}><td className="text-capitalize">{s.session_type.replace('_', ' ')}</td><td>{s.duration_minutes} min</td><td>{new Date(s.started_at).toLocaleString()}</td><td>{projects.items.find((p) => p.id === s.project_id)?.name ?? '—'}</td><td>{s.completed ? <span className="badge bg-success-subtle text-success-emphasis">Completed</span> : '—'}</td></tr>)}
              </tbody></table></div>
            )}
          </div></div></div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
