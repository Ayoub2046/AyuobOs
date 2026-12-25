import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import {
  FOCUS_PRESETS,
  formatFocusClock,
  useGlobalFocusTimer,
} from '../../services/focusTimerStore';
import type { FocusPresetKey, Project, Task } from '../../types';

const QUICK_MINUTES = [
  { label: '15m', mins: 15, preset: 'sprint' as FocusPresetKey },
  { label: '25m', mins: 25, preset: 'pomodoro' as FocusPresetKey },
  { label: '50m', mins: 50, preset: 'deep_work' as FocusPresetKey },
  { label: '5m Break', mins: 5, preset: 'short_break' as FocusPresetKey },
  { label: '15m Break', mins: 15, preset: 'long_break' as FocusPresetKey },
];

export default function GlobalFocusTimer() {
  const timer = useGlobalFocusTimer({ handleAutoFinish: true });
  const [open, setOpen] = useState(false);
  const [customMinInput, setCustomMinInput] = useState(() =>
    Math.max(1, Math.round(timer.state.total_seconds / 60)),
  );
  const [labelInput, setLabelInput] = useState(timer.state.label ?? '');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadedRefs, setLoadedRefs] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const baseTitleRef = useRef<string>('');

  // Keep custom minutes & label input synced with timer state when popover opens
  useEffect(() => {
    if (open) {
      setCustomMinInput(Math.max(1, Math.round(timer.state.total_seconds / 60)));
      setLabelInput(timer.state.label ?? '');
      if (!loadedRefs) {
        setLoadedRefs(true);
        void Promise.all([
          api.get<Task[]>('/api/tasks', { page_size: 80 }).catch(() => []),
          api.get<Project[]>('/api/projects', { page_size: 80 }).catch(() => []),
        ]).then(([tList, pList]) => {
          setTasks((tList ?? []).filter((t) => !['Completed', 'Cancelled'].includes(t.status)));
          setProjects((pList ?? []).filter((p) => !['Completed', 'Archived'].includes(p.status)));
        });
      }
    }
  }, [open, loadedRefs, timer.state.total_seconds, timer.state.label]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Live countdown in browser tab title while running
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!baseTitleRef.current) {
      baseTitleRef.current = document.title.replace(/^⏱\s[\d:]+\s·\s/, '');
    }
    if (timer.isRunning) {
      document.title = `⏱ ${formatFocusClock(timer.remainingSeconds)} · ${baseTitleRef.current}`;
    } else if (baseTitleRef.current) {
      document.title = baseTitleRef.current;
    }
    return () => {
      if (baseTitleRef.current) document.title = baseTitleRef.current;
    };
  }, [timer.isRunning, timer.remainingSeconds]);

  const clockStr = formatFocusClock(timer.remainingSeconds);
  const presetMeta = FOCUS_PRESETS[timer.state.preset] ?? FOCUS_PRESETS.pomodoro;
  const elapsedMinutes = Math.max(0, Math.floor((timer.state.total_seconds - timer.remainingSeconds) / 60));
  const pctElapsed = Math.round((1 - timer.progressRatio) * 100);

  function applyCustomMinutes(e: React.FormEvent) {
    e.preventDefault();
    const mins = Math.min(240, Math.max(1, Number(customMinInput) || 25));
    timer.setCustomDuration(mins, false);
  }

  return (
    <>
      <div className="global-focus-wrap" ref={rootRef}>
        {/* Top Navbar Always-Visible Focus Pill */}
        <div
          className={`global-focus-pill ${timer.isRunning ? 'is-running' : timer.isPaused ? 'is-paused' : 'is-idle'}`}
        >
          <button
            type="button"
            className="global-focus-main-btn"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            title={
              timer.isRunning
                ? `Focus running (${clockStr} left) — click to control`
                : timer.isPaused
                  ? `Focus paused (${clockStr} left) — click to resume`
                  : 'Set Focus Timer from any section'
            }
          >
            {timer.isRunning ? (
              <span className="global-focus-live-dot" aria-hidden="true" />
            ) : (
              <i className={`bi ${timer.isPaused ? 'bi-pause-circle-fill' : 'bi-stopwatch-fill'}`} />
            )}
            <span className="global-focus-clock">
              {timer.isIdle ? 'Focus' : clockStr}
            </span>
            {!timer.isIdle && (
              <span className="global-focus-mode-chip d-none d-xl-inline">
                {timer.state.label ? timer.state.label.slice(0, 16) : presetMeta.shortLabel}
              </span>
            )}
          </button>

          {!timer.isIdle && (
            <button
              type="button"
              className="global-focus-quick-btn"
              onClick={() => timer.toggle()}
              aria-label={timer.isRunning ? 'Pause focus timer' : 'Resume focus timer'}
              title={timer.isRunning ? 'Pause' : 'Resume'}
            >
              <i className={`bi ${timer.isRunning ? 'bi-pause-fill' : 'bi-play-fill'}`} />
            </button>
          )}
        </div>

        {/* Interactive Focus Popover (Works on Every Page Without Leaving!) */}
        {open && (
          <div className="global-focus-popover" role="dialog" aria-label="Global Focus Timer">
            {/* Dark Header with Live Clock + Progress Bar */}
            <div className="global-focus-pop-head">
              <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                <span className="badge rounded-pill fw-bold" style={{ background: 'rgba(151, 248, 39, 0.2)', color: '#97f827', fontSize: '0.68rem' }}>
                  {presetMeta.emoji} {presetMeta.caption}
                </span>
                <div className="d-flex align-items-center gap-1">
                  <button
                    type="button"
                    className={`btn btn-sm py-0 px-2 rounded-pill ${timer.state.floating_hud ? 'btn-accent fw-bold' : 'btn-outline-light'}`}
                    style={{ fontSize: '0.66rem', height: 22 }}
                    onClick={() => timer.toggleFloatingHud()}
                    title="Pin a floating mini timer in the corner while you work"
                  >
                    <i className="bi bi-pip me-1" />
                    {timer.state.floating_hud ? 'HUD On' : 'Pin HUD'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm p-0 border-0 text-white opacity-75"
                    aria-label="Close focus timer panel"
                    onClick={() => setOpen(false)}
                  >
                    <i className="bi bi-x-lg" />
                  </button>
                </div>
              </div>

              <div className="d-flex align-items-baseline justify-content-between gap-2">
                <div className="global-focus-big-clock">{clockStr}</div>
                <div className="text-end" style={{ fontSize: '0.72rem', color: 'rgba(226,232,240,0.82)' }}>
                  {timer.isRunning ? 'Running everywhere' : timer.isPaused ? 'Paused' : 'Ready to start'}
                  <div style={{ fontSize: '0.66rem', opacity: 0.75 }}>{pctElapsed}% complete</div>
                </div>
              </div>

              <div className="progress mt-2" style={{ height: 5, background: 'rgba(255,255,255,0.14)' }}>
                <div
                  className="progress-bar"
                  style={{ width: `${Math.max(timer.isIdle ? 0 : 2, pctElapsed)}%`, background: '#97f827' }}
                />
              </div>

              {/* Primary Start / Pause / Reset / Finish Actions */}
              <div className="d-flex align-items-center gap-2 mt-3">
                <button
                  type="button"
                  className="btn btn-accent btn-sm rounded-pill flex-grow-1 fw-bold py-2"
                  disabled={timer.saving}
                  onClick={() => timer.toggle()}
                >
                  <i className={`bi ${timer.isRunning ? 'bi-pause-fill' : 'bi-play-fill'} me-1`} />
                  {timer.isRunning ? 'Pause' : timer.isPaused ? 'Resume' : 'Start Focus'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm rounded-pill px-2 py-2"
                  title="Add 5 minutes"
                  onClick={() => timer.addMinutes(5)}
                >
                  +5m
                </button>
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm rounded-pill px-2 py-2"
                  title="Reset timer"
                  onClick={() => timer.reset()}
                >
                  <i className="bi bi-arrow-counterclockwise" />
                </button>
              </div>

              {!timer.isIdle && elapsedMinutes >= 1 && (
                <button
                  type="button"
                  className="btn btn-sm w-100 mt-2 rounded-pill fw-semibold"
                  style={{ background: 'rgba(34, 197, 94, 0.2)', color: '#86efac', border: '1px solid rgba(34, 197, 94, 0.4)', fontSize: '0.73rem' }}
                  disabled={timer.saving}
                  onClick={() => void timer.finishAndSaveSession(true)}
                >
                  <i className="bi bi-check2-circle me-1" />
                  {timer.saving ? 'Saving…' : `Finish & Save Now (${elapsedMinutes}m logged)`}
                </button>
              )}
            </div>

            {/* Body: Presets + Custom Minutes + Optional Task/Project Link */}
            <div className="global-focus-pop-body">
              <div className="small fw-bold mb-1" style={{ fontSize: '0.72rem' }}>Set Focus Duration</div>
              <div className="d-flex flex-wrap gap-1 mb-2">
                {QUICK_MINUTES.map((q) => {
                  const isSel = timer.state.preset === q.preset && timer.state.total_seconds === q.mins * 60;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      className={`btn btn-sm rounded-pill px-2 py-0 fw-semibold ${isSel ? 'btn-accent' : 'btn-outline-secondary'}`}
                      style={{ fontSize: '0.7rem', height: 24 }}
                      onClick={() => {
                        setCustomMinInput(q.mins);
                        timer.selectPreset(q.preset, q.mins, false);
                      }}
                    >
                      {q.label}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={applyCustomMinutes} className="d-flex gap-1 mb-3">
                <input
                  type="number"
                  min={1}
                  max={240}
                  className="form-control form-control-sm"
                  placeholder="Custom minutes"
                  aria-label="Custom focus minutes"
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(Number(e.target.value))}
                />
                <button type="submit" className="btn btn-sm btn-outline-primary px-3 fw-semibold flex-shrink-0">
                  Set min
                </button>
              </form>

              <div className="d-flex flex-column gap-2 mb-3">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="What are you focusing on? (optional)"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  onBlur={() => timer.setLink({ label: labelInput.trim() || null })}
                />
                <div className="row g-1">
                  <div className="col-6">
                    <select
                      className="form-select form-select-sm"
                      aria-label="Link project"
                      value={timer.state.project_id ?? ''}
                      onChange={(e) => timer.setLink({ projectId: e.target.value || null })}
                    >
                      <option value="">Project (opt.)</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <select
                      className="form-select form-select-sm"
                      aria-label="Link task"
                      value={timer.state.task_id ?? ''}
                      onChange={(e) => {
                        const tid = e.target.value || null;
                        const found = tasks.find((t) => t.id === tid);
                        timer.setLink({
                          taskId: tid,
                          ...(found ? { label: found.title.slice(0, 80) } : {}),
                        });
                        if (found) setLabelInput(found.title.slice(0, 80));
                      }}
                    >
                      <option value="">Task (opt.)</option>
                      {tasks.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="d-flex align-items-center justify-content-between pt-2 border-top border-ayuob">
                <span className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                  <i className="bi bi-cloud-check-fill text-success me-1" />
                  Synced across all pages
                </span>
                <a href="/focus" className="small fw-bold text-decoration-none" style={{ fontSize: '0.73rem' }}>
                  Full Focus Page →
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Optional Floating Corner Mini-HUD (stays visible while scrolling any page!) */}
      {timer.state.floating_hud && !timer.isIdle && (
        <div className={`global-focus-hud ${timer.isRunning ? 'is-running' : 'is-paused'}`} role="status" aria-live="polite">
          <div className="d-flex align-items-center gap-2 min-w-0">
            {timer.isRunning ? (
              <span className="global-focus-live-dot" />
            ) : (
              <i className="bi bi-pause-circle-fill text-warning" />
            )}
            <div className="min-w-0">
              <div className="global-focus-hud-clock">{clockStr}</div>
              <div className="global-focus-hud-label text-truncate">
                {timer.state.label || presetMeta.caption}
              </div>
            </div>
          </div>
          <div className="d-flex align-items-center gap-1 flex-shrink-0">
            <button
              type="button"
              className="global-focus-hud-btn is-primary"
              onClick={() => timer.toggle()}
              title={timer.isRunning ? 'Pause' : 'Resume'}
            >
              <i className={`bi ${timer.isRunning ? 'bi-pause-fill' : 'bi-play-fill'}`} />
            </button>
            <button
              type="button"
              className="global-focus-hud-btn"
              onClick={() => setOpen(true)}
              title="Open Focus controls"
            >
              <i className="bi bi-sliders" />
            </button>
            <button
              type="button"
              className="global-focus-hud-btn"
              onClick={() => timer.toggleFloatingHud(false)}
              title="Hide floating HUD (keeps timer running in top bar)"
            >
              <i className="bi bi-x" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
