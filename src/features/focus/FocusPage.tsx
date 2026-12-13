import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { FocusSession, Project, Task, UserSettings } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { DoughnutChart, LineChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';

type Mode = 'focus' | 'short_break' | 'long_break' | 'custom';
type PresetKey = 'pomodoro' | 'deep_work' | 'short_break' | 'long_break' | 'custom';

interface FocusStats {
  total_minutes: number;
  session_count: number;
  break_minutes: number;
  by_day: Record<string, number>;
  by_week: Record<string, number>;
}

const presetMeta: Record<PresetKey, { label: string; mode: Mode; minutes: number; caption: string; emoji: string }> = {
  pomodoro: { label: 'Pomodoro Mode', mode: 'focus', minutes: 25, caption: 'Focus Time', emoji: '🍅' },
  deep_work: { label: 'Deep Work (50m)', mode: 'custom', minutes: 50, caption: 'Deep Work', emoji: '⚡' },
  short_break: { label: 'Short Break (5m)', mode: 'short_break', minutes: 5, caption: 'Short Break', emoji: '☕' },
  long_break: { label: 'Long Break (15m)', mode: 'long_break', minutes: 15, caption: 'Long Break', emoji: '🌿' },
  custom: { label: 'Custom Timer', mode: 'custom', minutes: 30, caption: 'Custom Focus', emoji: '⏱️' },
};

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function fmtHoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function computeStreak(byDay: Record<string, number>): number {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = d.toISOString().slice(0, 10);
    if ((byDay[key] ?? 0) > 0) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

const sessionDotColors = ['#2563eb', '#0ea5e9', '#22c55e', '#84cc16', '#f59e0b'];

export default function FocusPage() {
  return (
    <ProtectedRoute>
      <FocusPageContent />
    </ProtectedRoute>
  );
}

function FocusPageContent() {
  const [preset, setPreset] = useState<PresetKey>('pomodoro');
  const [customMinutes, setCustomMinutes] = useState(30);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [saving, setSaving] = useState(false);
  const [chartDaysCount, setChartDaysCount] = useState<7 | 14 | 30>(7);
  const [configOpen, setConfigOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalMinutesInput, setGoalMinutesInput] = useState(100);

  const toast = useToast();
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 300 });
  const stats = useApiData<FocusStats>('/api/focus/stats');
  const sessions = useApiList<FocusSession>('/api/focus', { page_size: 50, sort: 'started_at', dir: 'desc' });
  const settings = useApiData<UserSettings>('/api/profile/settings');

  const activePreset = presetMeta[preset];
  const mode: Mode = activePreset.mode;
  const totalMinutes = preset === 'custom' ? customMinutes : activePreset.minutes;
  const totalSeconds = Math.max(60, totalMinutes * 60);

  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (settings.data?.daily_goal_minutes) {
      setGoalMinutesInput(settings.data.daily_goal_minutes);
    }
  }, [settings.data?.daily_goal_minutes]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setRemaining((r) => r - 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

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
        toast.success(`${activePreset.label} saved`, `${Math.round(totalSeconds / 60)} minutes recorded`);
        await Promise.all([stats.reload(), sessions.reload()]);
      } catch (err) {
        toast.error('Could not save session', err instanceof Error ? err.message : undefined);
      } finally {
        setSaving(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, running]);

  function selectPreset(next: PresetKey, autoStart = false) {
    setPreset(next);
    const mins = next === 'custom' ? customMinutes : presetMeta[next].minutes;
    setRemaining(mins * 60);
    if (autoStart) {
      setStartedAt(new Date().toISOString());
      setRunning(true);
    } else {
      setRunning(false);
      setStartedAt(null);
    }
  }

  function toggle() {
    if (running) {
      setRunning(false);
      return;
    }
    if (remaining <= 0 || remaining === totalSeconds) {
      setRemaining(totalSeconds);
      setStartedAt(new Date().toISOString());
    }
    setRunning(true);
  }

  function reset() {
    setRunning(false);
    setStartedAt(null);
    setRemaining(totalSeconds);
  }

  async function saveDailyGoal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.patch('/api/profile/settings', { daily_goal_minutes: Math.max(15, Number(goalMinutesInput) || 100) });
      await settings.reload();
      setGoalModalOpen(false);
      toast.success('Daily focus goal updated');
    } catch (err) {
      toast.error('Could not update goal', err instanceof Error ? err.message : undefined);
    }
  }

  const byDay = useMemo(() => stats.data?.by_day ?? {}, [stats.data]);
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayMinutes = byDay[todayKey] ?? 0;

  const dailyGoalMinutes = settings.data?.daily_goal_minutes || 100;
  const targetSessions = Math.max(1, Math.round(dailyGoalMinutes / 25));
  const todaySessions = useMemo(
    () => sessions.items.filter((s) => s.completed && s.session_type !== 'short_break' && s.session_type !== 'long_break' && s.started_at.slice(0, 10) === todayKey).length,
    [sessions.items, todayKey],
  );
  const sessionIds = useMemo(() => sessions.items.map((s) => s.id), [sessions.items]);
  const sessionSelection = useMultiSelect(sessionIds);
  const [bulkBusy, setBulkBusy] = useState(false);

  async function deleteSelectedSessions() {
    if (sessionSelection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('focus_sessions', sessionSelection.selectedIds);
      sessionSelection.clear();
      toast.success(`Moved ${res.deleted} focus session${res.deleted === 1 ? '' : 's'} to Recycle Bin`);
      await Promise.all([sessions.reload(), stats.reload()]);
    } catch (err) {
      toast.error('Could not delete selected sessions', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }
  const todayGoalPct = Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100));

  const focusMetrics = useMemo(() => {
    const totalMins = stats.data?.total_minutes ?? 0;
    const count = stats.data?.session_count ?? 0;
    const completedRate = sessions.items.length
      ? Math.round((sessions.items.filter((s) => s.completed).length / sessions.items.length) * 100)
      : 100;
    const streak = computeStreak(byDay);
    return { totalMins, count, completedRate, streak };
  }, [stats.data, sessions.items, byDay]);

  const chartSeries = useMemo(() => {
    const keys = Array.from({ length: chartDaysCount }, (_, i) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - (chartDaysCount - 1 - i));
      return d.toISOString().slice(0, 10);
    });
    const labels = keys.map((k) =>
      new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, {
        weekday: chartDaysCount === 7 ? 'short' : undefined,
        month: chartDaysCount > 7 ? 'short' : undefined,
        day: chartDaysCount > 7 ? 'numeric' : undefined,
        timeZone: 'UTC',
      }),
    );
    const values = keys.map((k) => Math.round(((byDay[k] ?? 0) / 60) * 10) / 10);
    return { labels, values };
  }, [byDay, chartDaysCount]);

  // SVG Ring Geometry
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.max(0, Math.min(1, remaining / totalSeconds));
  const strokeOffset = circumference * (1 - ratio);

  const projectNames = useMemo(() => Object.fromEntries(projects.items.map((p) => [p.id, p.name])), [projects.items]);
  const taskNames = useMemo(() => Object.fromEntries(tasks.items.map((t) => [t.id, t.title])), [tasks.items]);

  return (
    <AppShell title="Focus Timer" subtitle="Stay focused, manage your time, and achieve your goals." breadcrumbs={['Focus Timer']} hideHeader>
        {/* Top Hero Row */}
        <div className="row g-3 align-items-stretch mb-4">
          <div className="col-12 col-xl-7">
            <div className="d-flex flex-column justify-content-center h-100 py-1">
              <div>
                <span
                  className="badge rounded-pill fw-semibold mb-2 d-inline-flex align-items-center gap-1 px-3 py-2"
                  style={{ background: '#97f827', color: '#08172b', fontSize: '0.74rem' }}
                >
                  <i className="bi bi-bullseye" /> Focus Timer
                </span>
              </div>
              <h1 className="fw-bold mb-1" style={{ fontSize: '1.85rem', letterSpacing: '-0.02em' }}>
                Focus. Be Productive.
              </h1>
              <p className="text-muted-ayuob mb-0" style={{ fontSize: '0.92rem' }}>
                Stay focused, manage your time, and achieve your goals.
              </p>
            </div>
          </div>

          <div className="col-12 col-xl-5">
            <div className="focus-quote-card h-100">
              <svg className="position-absolute end-0 bottom-0 h-100" viewBox="0 0 180 120" aria-hidden="true" style={{ opacity: 0.25 }}>
                <circle cx="136" cy="34" r="34" fill="#97f827" />
                <rect x="78" y="64" width="76" height="44" rx="6" fill="#0c2444" />
                <rect x="64" y="108" width="104" height="6" rx="3" fill="#0c2444" />
              </svg>
              <div className="position-relative" style={{ zIndex: 1, maxWidth: '75%' }}>
                <div className="fw-bold lh-1 mb-1" style={{ fontSize: '1.8rem', color: '#22c55e' }}>“</div>
                <div className="fw-bold" style={{ fontSize: '0.98rem', lineHeight: 1.35 }}>
                  Small steps every day lead to big results.
                </div>
                <div className="small fw-semibold mt-2" style={{ color: '#22c55e', fontSize: '0.74rem' }}>
                  — AYUOB OS
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Dark Circular Pomodoro Card + Focus Statistics */}
        <div className="row g-3 mb-3 align-items-stretch">
          <div className="col-12 col-xl-6">
            <div className="focus-timer-card">
              {/* Background subtle waves */}
              <svg className="position-absolute inset-0 w-100 h-100" viewBox="0 0 500 380" preserveAspectRatio="none" aria-hidden="true" style={{ opacity: 0.16, pointerEvents: 'none' }}>
                <path d="M0 240 C 120 180, 220 300, 360 210 S 460 150, 500 200 L500 380 L0 380 Z" fill="#38bdf8" />
                <path d="M0 300 C 140 240, 260 340, 500 260 L500 380 L0 380 Z" fill="#1d4ed8" />
              </svg>

              {/* Mode Selector Pill */}
              <div className="position-relative mb-3" style={{ zIndex: 1 }}>
                <div className="dropdown">
                  <button
                    type="button"
                    className="btn btn-sm rounded-pill px-4 py-2 dropdown-toggle fw-semibold"
                    style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.18)' }}
                    data-bs-toggle="dropdown"
                    aria-expanded="false"
                  >
                    <span className="me-2">{activePreset.emoji}</span>
                    {activePreset.label}
                  </button>
                  <ul className="dropdown-menu dropdown-menu-dark shadow">
                    {(Object.keys(presetMeta) as PresetKey[]).map((key) => (
                      <li key={key}>
                        <button type="button" className={`dropdown-item ${preset === key ? 'active' : ''}`} onClick={() => selectPreset(key)}>
                          <span className="me-2">{presetMeta[key].emoji}</span>
                          {presetMeta[key].label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Circular Progress Ring */}
              <div className="position-relative d-inline-flex align-items-center justify-content-center my-2" style={{ width: 220, height: 220, zIndex: 1 }}>
                <svg width="220" height="220" viewBox="0 0 220 220" aria-hidden="true">
                  <defs>
                    <linearGradient id="focus-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#c1ff72" />
                      <stop offset="100%" stopColor="#84e61f" />
                    </linearGradient>
                  </defs>
                  <circle cx="110" cy="110" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="13" />
                  <circle
                    cx="110"
                    cy="110"
                    r={radius}
                    fill="none"
                    stroke="url(#focus-ring-grad)"
                    strokeWidth="13"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    transform="rotate(-90 110 110)"
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />
                </svg>
                <div className="position-absolute text-center">
                  <div style={{ fontSize: '1.35rem', lineHeight: 1 }} aria-hidden="true">{activePreset.emoji}</div>
                  <div className="fw-bold mt-1" role="timer" aria-live="off" style={{ fontSize: '2.85rem', fontVariantNumeric: 'tabular-nums', lineHeight: 1.05 }}>
                    {fmt(Math.max(0, remaining))}
                  </div>
                  <div className="small mt-1" style={{ color: 'rgba(255,255,255,0.72)' }}>{activePreset.caption}</div>
                </div>
              </div>

              {/* Active Linked Project / Task pill */}
              {(projectId || taskId) && (
                <div className="position-relative mb-2" style={{ zIndex: 1 }}>
                  <span className="badge rounded-pill px-3 py-1" style={{ background: 'rgba(151, 248, 39, 0.16)', color: '#c1ff72', fontSize: '0.7rem' }}>
                    <i className="bi bi-link-45deg me-1" />
                    {projectId ? projectNames[projectId] : ''}{projectId && taskId ? ' · ' : ''}{taskId ? taskNames[taskId] : ''}
                  </span>
                </div>
              )}

              {/* Bottom Controls */}
              <div className="d-flex align-items-center justify-content-center gap-3 mt-3 position-relative" style={{ zIndex: 1 }}>
                <button type="button" className="focus-circle-btn" onClick={reset} aria-label="Reset timer" title="Reset timer">
                  <i className="bi bi-arrow-counterclockwise" />
                </button>
                <button
                  type="button"
                  className="btn btn-accent rounded-pill px-4 py-2 fw-bold d-inline-flex align-items-center gap-2"
                  style={{ minWidth: 168, justifyContent: 'center', fontSize: '0.95rem' }}
                  onClick={toggle}
                  disabled={saving}
                >
                  <i className={`bi ${running ? 'bi-pause-fill' : 'bi-play-fill'} fs-5`} />
                  <span>{running ? 'Pause Focus' : remaining < totalSeconds ? 'Resume Focus' : 'Start Focus'}</span>
                </button>
                <button type="button" className="focus-circle-btn" onClick={() => setConfigOpen(true)} aria-label="Timer settings" title="Link project, task, or custom duration">
                  <i className="bi bi-gear" />
                </button>
              </div>
              {saving && <div className="small mt-2 opacity-75">Saving session…</div>}
            </div>
          </div>

          {/* Right: Focus Statistics */}
          <div className="col-12 col-xl-6">
            <div className="dash-card d-flex flex-column">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-bar-chart-fill text-primary" />
                  Focus Statistics
                </h3>
                <select
                  className="form-select form-select-sm w-auto rounded-pill px-3"
                  aria-label="Focus chart range"
                  value={chartDaysCount}
                  onChange={(e) => setChartDaysCount(Number(e.target.value) as 7 | 14 | 30)}
                >
                  <option value={7}>Last 7 Days</option>
                  <option value={14}>Last 14 Days</option>
                  <option value={30}>This Month</option>
                </select>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-6 col-sm-3">
                  <div className="focus-mini-tile">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2" style={{ width: 32, height: 32, background: 'rgba(34,197,94,0.14)', color: '#16a34a' }}>
                      <i className="bi bi-clock-fill" />
                    </span>
                    <div className="fw-bold" style={{ fontSize: '1rem' }}>{stats.loading ? '…' : fmtHoursMinutes(focusMetrics.totalMins)}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>Total Focus Time</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="focus-mini-tile">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2" style={{ width: 32, height: 32, background: 'rgba(34,197,94,0.14)', color: '#16a34a' }}>
                      <i className="bi bi-check-circle-fill" />
                    </span>
                    <div className="fw-bold" style={{ fontSize: '1rem' }}>{stats.loading ? '…' : focusMetrics.count}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>Focus Sessions</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="focus-mini-tile">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2" style={{ width: 32, height: 32, background: 'rgba(245,158,11,0.16)', color: '#ea580c' }}>
                      <i className="bi bi-bullseye" />
                    </span>
                    <div className="fw-bold" style={{ fontSize: '1rem' }}>{focusMetrics.completedRate}%</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>Focus Rate</div>
                  </div>
                </div>
                <div className="col-6 col-sm-3">
                  <div className="focus-mini-tile">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle mb-2" style={{ width: 32, height: 32, background: 'rgba(245,158,11,0.16)', color: '#f59e0b' }}>
                      <i className="bi bi-fire" />
                    </span>
                    <div className="fw-bold" style={{ fontSize: '1rem' }}>{focusMetrics.streak}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>Day Streak</div>
                  </div>
                </div>
              </div>

              <div className="mt-auto">
                {stats.loading ? (
                  <LoadingSkeleton rows={4} />
                ) : (
                  <LineChart labels={chartSeries.labels} values={chartSeries.values} label="Focus hours" height={190} />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Focus Sessions + Quick Actions + Today's Goal */}
        <div className="row g-3 align-items-stretch">
          <div className="col-12 col-lg-4">
            <div className="dash-card">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-stopwatch-fill text-primary" />
                  Focus Sessions
                </h3>
                <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setHistoryOpen(true)}>
                  View All →
                </button>
              </div>
              {sessions.loading ? (
                <LoadingSkeleton rows={5} />
              ) : sessions.items.length === 0 ? (
                <EmptyState icon="bi-stopwatch" title="No sessions recorded" message="Complete a focus session to build your log." />
              ) : (
                sessions.items.slice(0, 5).map((s, idx) => {
                  const title = (s.project_id && projectNames[s.project_id])
                    || (s.task_id && taskNames[s.task_id])
                    || s.session_type.replace('_', ' ');
                  return (
                    <div className="activity-row align-items-center" key={s.id}>
                      <span className="status-dot" style={{ background: sessionDotColors[idx % sessionDotColors.length], width: 8, height: 8 }} />
                      <div className="flex-grow-1 min-w-0 small fw-semibold text-truncate text-capitalize">{title}</div>
                      <span className="small text-muted-ayuob text-nowrap me-1">{s.duration_minutes} min</span>
                      <span className="badge rounded-pill" style={{ background: 'rgba(34, 197, 94, 0.14)', color: '#15803d', fontSize: '0.65rem' }}>
                        <i className="bi bi-check-circle-fill me-1" />{s.completed ? 'Completed' : 'Logged'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <h3 className="dash-card-title">
                  <i className="bi bi-lightning-charge-fill text-warning" />
                  Quick Actions
                </h3>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" onClick={() => selectPreset('pomodoro', true)}>
                    <i className="bi bi-play-fill text-success fs-4" />
                    <span>Start Focus</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.66rem' }}>(25 min)</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" onClick={() => selectPreset('deep_work', true)}>
                    <i className="bi bi-hourglass-split text-primary fs-4" />
                    <span>Start Deep Work</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.66rem' }}>(50 min)</span>
                  </button>
                </div>
                <div className="col-6">
                  <a href="/calendar" className="cal-quick-tile">
                    <i className="bi bi-calendar3 text-primary fs-4" />
                    <span>Set Schedule</span>
                  </a>
                </div>
                <div className="col-6">
                  <a href="/analytics" className="cal-quick-tile">
                    <i className="bi bi-bar-chart-fill text-primary fs-4" />
                    <span>View Analytics</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-4">
            <div className="dash-card d-flex flex-column">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-flag-fill text-success" />
                  Today&apos;s Goal
                </h3>
                <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none text-success" onClick={() => setGoalModalOpen(true)}>
                  Edit Goal →
                </button>
              </div>

              <div className="d-flex align-items-center gap-3 mb-3">
                <div style={{ width: 112, flexShrink: 0 }}>
                  <DoughnutChart
                    labels={['Completed', 'Remaining']}
                    values={[todayGoalPct, Math.max(0, 100 - todayGoalPct)]}
                    colors={['#22c55e', 'rgba(100,116,139,0.14)']}
                    showLegend={false}
                    cutout="74%"
                    borderRadius={8}
                    centerLabel={`${todayGoalPct}%`}
                    height={112}
                  />
                </div>
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-semibold small mb-2">
                    Complete {targetSessions} focus sessions today ({dailyGoalMinutes}m)
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <div className="progress flex-grow-1" style={{ height: 7 }}>
                      <div className="progress-bar" style={{ width: `${todayGoalPct}%`, backgroundColor: '#84e61f' }} />
                    </div>
                    <strong className="small text-nowrap">{todaySessions} / {targetSessions}</strong>
                  </div>
                </div>
              </div>

              <div
                className="mt-auto rounded-3 px-3 py-2 d-flex align-items-center gap-2 small fw-medium"
                style={{ background: 'rgba(132, 230, 31, 0.16)', color: '#14532d' }}
              >
                <i className="bi bi-trophy-fill text-success fs-5 flex-shrink-0" />
                <span>
                  {todayGoalPct >= 100
                    ? 'Goal achieved! Outstanding deep work today! 🎉'
                    : "Great! You're on track to achieve your daily goal!"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Timer Settings & Linking Modal */}
        <Modal open={configOpen} onClose={() => setConfigOpen(false)} title="Timer Settings & Links">
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label small fw-semibold" htmlFor="focus-custom-mins">Custom timer duration (minutes)</label>
              <input
                id="focus-custom-mins"
                type="number"
                min={1}
                max={480}
                className="form-control"
                value={customMinutes}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(480, Number(e.target.value) || 1));
                  setCustomMinutes(v);
                  if (preset === 'custom' && !running) setRemaining(v * 60);
                }}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold" htmlFor="focus-project">Link project</label>
              <select id="focus-project" className="form-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">No project</option>
                {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold" htmlFor="focus-task">Link task</label>
              <select id="focus-task" className="form-select" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">No task</option>
                {tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
          </div>
          <div className="d-flex justify-content-end mt-4">
            <button type="button" className="btn btn-primary-ayuob btn-sm" onClick={() => setConfigOpen(false)}>Done</button>
          </div>
        </Modal>

        {/* Edit Daily Goal Modal */}
        <Modal open={goalModalOpen} onClose={() => setGoalModalOpen(false)} title="Edit Daily Focus Goal">
          <form onSubmit={saveDailyGoal}>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="daily-goal-mins">Daily focus goal (minutes)</label>
              <input
                id="daily-goal-mins"
                type="number"
                min={15}
                max={720}
                className="form-control"
                value={goalMinutesInput}
                onChange={(e) => setGoalMinutesInput(Number(e.target.value))}
              />
              <div className="form-text">Equals roughly {Math.max(1, Math.round((goalMinutesInput || 25) / 25))} Pomodoro sessions (25 min each).</div>
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setGoalModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-accent btn-sm">Save Goal</button>
            </div>
          </form>
        </Modal>

        {/* All Sessions History Modal */}
        <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="All Focus Sessions" size="lg">
          {sessions.items.length === 0 ? (
            <EmptyState icon="bi-stopwatch" title="No sessions recorded" />
          ) : (
            <>
              <BulkSelectBar
                totalVisible={sessions.items.length}
                selection={sessionSelection}
                itemLabel="sessions"
                busy={bulkBusy}
                onDeleteSelected={deleteSelectedSessions}
                className="mb-3"
              />
              <div className="table-responsive">
                <table className="table table-ayuob table-hover mb-0">
                  <thead>
                    <tr>
                      <th style={{ width: 38 }}>
                        <input
                          type="checkbox"
                          className="form-check-input m-0"
                          checked={sessionSelection.allSelected}
                          onChange={sessionSelection.toggleAll}
                          aria-label="Select all focus sessions"
                        />
                      </th>
                      <th>Type</th><th>Duration</th><th>Started</th><th>Project</th><th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.items.map((s) => (
                      <tr key={s.id} className={sessionSelection.isSelected(s.id) ? 'table-active' : undefined}>
                        <td>
                          <input
                            type="checkbox"
                            className="form-check-input m-0"
                            checked={sessionSelection.isSelected(s.id)}
                            onChange={() => sessionSelection.toggle(s.id)}
                            aria-label="Select focus session"
                          />
                        </td>
                        <td className="text-capitalize">{s.session_type.replace('_', ' ')}</td>
                        <td>{s.duration_minutes} min</td>
                        <td>{new Date(s.started_at).toLocaleString()}</td>
                        <td>{s.project_id ? projectNames[s.project_id] ?? '—' : '—'}</td>
                        <td>{s.completed ? <span className="badge bg-success-subtle text-success-emphasis">Completed</span> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Modal>
    </AppShell>
  );
}
