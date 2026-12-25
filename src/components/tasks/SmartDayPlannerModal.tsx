import { useMemo, useState } from 'react';
import Modal from '../ui/Modal';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';
import type { CalendarEvent, Task } from '../../types';
import { getNextWorkdayIso, localIsoDate, normalizeRestDaysConfig } from '../../services/restDays';
import { buildSmartDayPlan } from '../../services/smartPlanner';

interface SmartDayPlannerModalProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  events?: CalendarEvent[];
  onApplied?: () => void;
  onOpenRestModal?: () => void;
}

type PlannerTab = 'plan' | 'rescue';

export default function SmartDayPlannerModal({
  open,
  onClose,
  tasks,
  events = [],
  onApplied,
  onOpenRestModal,
}: SmartDayPlannerModalProps) {
  const { settings } = useAuth();
  const toast = useToast();
  const todayIso = localIsoDate();
  const restConfig = useMemo(
    () => normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
    [settings?.ui_preferences?.rest_days_config],
  );

  const [tab, setTab] = useState<PlannerTab>('plan');
  const [budgetMinutes, setBudgetMinutes] = useState<number>(() =>
    Math.min(420, Math.max(60, Number(settings?.daily_goal_minutes) || 180)),
  );
  const [startHour, setStartHour] = useState<number>(() => {
    const h = new Date().getHours();
    return h >= 7 && h <= 18 ? h + 1 : 9;
  });
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);

  const plan = useMemo(
    () => buildSmartDayPlan(tasks, events, todayIso, budgetMinutes, startHour, restConfig),
    [tasks, events, todayIso, budgetMinutes, startHour, restConfig],
  );

  const selectedBlocks = useMemo(
    () => plan.blocks.filter((b) => !excludedIds.has(b.task.id)),
    [plan.blocks, excludedIds],
  );

  const nextWorkday = useMemo(() => getNextWorkdayIso(todayIso, restConfig, true), [todayIso, restConfig]);
  const nextWorkdayLabel = useMemo(
    () =>
      new Date(`${nextWorkday}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
    [nextWorkday],
  );

  function toggleBlock(taskId: string) {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  async function commitTimeblocksToCalendar() {
    if (selectedBlocks.length === 0) {
      toast.warning('Select at least one task block to schedule');
      return;
    }
    try {
      setBusy(true);
      let created = 0;
      for (const block of selectedBlocks) {
        await api.post('/api/calendar', {
          title: `Focus: ${block.task.title}`,
          description: `Auto-timeboxed by AYUOB OS Smart Day Planner (${block.estimatedMinutes} min · Priority: ${block.task.priority}).`,
          type: block.task.category === 'Learning' ? 'Learning' : block.task.category === 'Research' ? 'Research' : 'Personal',
          start_at: block.startAtIso,
          end_at: block.endAtIso,
          all_day: false,
          project_id: block.task.project_id ?? null,
          task_id: block.task.id,
          color: block.isMit ? '#16a34a' : '#2563eb',
        });
        // Also ensure due_date is set to today if blank so it appears in Today's Tasks
        if (!block.task.due_date) {
          await api.patch(`/api/tasks/${block.task.id}`, { due_date: todayIso }).catch(() => undefined);
        }
        created += 1;
      }
      toast.success(
        `Scheduled ${created} deep-work block${created === 1 ? '' : 's'} to Calendar!`,
        'Open Calendar or Focus Timer to execute your day.',
      );
      onApplied?.();
      onClose();
    } catch (err) {
      toast.error('Could not schedule timeblocks', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function moveAllRescueToNextWorkday() {
    const pool = plan.todayIsRestDay ? [...plan.overdueTasks, ...plan.todayDueTasks] : plan.overdueTasks;
    if (pool.length === 0) return;
    try {
      setBusy(true);
      await Promise.all(pool.map((t) => api.patch(`/api/tasks/${t.id}`, { due_date: nextWorkday })));
      toast.success(
        `Moved ${pool.length} task${pool.length === 1 ? '' : 's'} to ${nextWorkdayLabel}`,
        'Automatically skipped your configured Rest Days!',
      );
      onApplied?.();
    } catch (err) {
      toast.error('Could not reschedule tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function spreadRescueEvenly() {
    if (plan.suggestedSpread.length === 0) return;
    try {
      setBusy(true);
      await Promise.all(
        plan.suggestedSpread.map(({ task, targetDate }) =>
          api.patch(`/api/tasks/${task.id}`, { due_date: targetDate }),
        ),
      );
      toast.success(
        `Balanced ${plan.suggestedSpread.length} task${plan.suggestedSpread.length === 1 ? '' : 's'} across next 3 workdays!`,
        'Zero burnout overload — Rest Days skipped automatically.',
      );
      onApplied?.();
    } catch (err) {
      toast.error('Could not balance tasks', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function moveSingleTaskToNextWorkday(task: Task) {
    try {
      setBusy(true);
      await api.patch(`/api/tasks/${task.id}`, { due_date: nextWorkday });
      toast.success('Rescheduled', `"${task.title}" moved to ${nextWorkdayLabel}`);
      onApplied?.();
    } catch (err) {
      toast.error('Could not move task', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  const healthColors: Record<typeof plan.healthStatus, { bg: string; fg: string; bar: string }> = {
    rest: { bg: 'rgba(99, 102, 241, 0.14)', fg: '#4f46e5', bar: '#6366f1' },
    balanced: { bg: 'rgba(34, 197, 94, 0.14)', fg: '#15803d', bar: '#22c55e' },
    focused: { bg: 'rgba(34, 197, 94, 0.14)', fg: '#15803d', bar: '#22c55e' },
    heavy: { bg: 'rgba(245, 158, 11, 0.16)', fg: '#b45309', bar: '#f59e0b' },
    overloaded: { bg: 'rgba(239, 68, 68, 0.14)', fg: '#dc2626', bar: '#ef4444' },
  };
  const hc = healthColors[plan.healthStatus];
  const rescueCount = plan.todayIsRestDay ? plan.overdueTasks.length + plan.todayDueTasks.length : plan.overdueTasks.length;

  return (
    <Modal open={open} onClose={onClose} title="Smart Day Planner & Overload Guard" size="lg">
      <div className="d-flex flex-column gap-3">
        {/* Top Executive Workload Health Bar */}
        <div className="rounded-4 p-3" style={{ background: hc.bg, border: `1px solid ${hc.bar}44` }}>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div className="d-flex align-items-center gap-2">
              <i
                className={`bi ${plan.todayIsRestDay ? 'bi-moon-stars-fill' : plan.healthStatus === 'overloaded' ? 'bi-shield-exclamation' : 'bi-lightning-charge-fill'}`}
                style={{ color: hc.fg, fontSize: '1.1rem' }}
              />
              <div>
                <div className="fw-bold small" style={{ color: hc.fg }}>{plan.healthLabel}</div>
                <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                  {plan.todayIsRestDay
                    ? 'Today is a scheduled Rest Day — shift remaining work to your next working day and recharge.'
                    : `Planned ${plan.plannedMinutes} min of your ${budgetMinutes} min energy budget (${plan.overdueTasks.length} overdue · ${plan.todayDueTasks.length} due today).`}
                </div>
              </div>
            </div>

            {onOpenRestModal && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                onClick={() => {
                  onClose();
                  onOpenRestModal();
                }}
              >
                <i className="bi bi-moon-stars me-1" />Rest Days
              </button>
            )}
          </div>

          <div className="progress" style={{ height: 6, background: 'rgba(15, 23, 42, 0.1)' }}>
            <div
              className="progress-bar"
              style={{ width: `${Math.min(100, plan.capacityPct)}%`, background: hc.bar }}
            />
          </div>
        </div>

        {/* Inner Switcher */}
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-bold ${tab === 'plan' ? 'btn-accent' : 'btn-outline-secondary'}`}
            onClick={() => setTab('plan')}
          >
            <i className="bi bi-calendar2-week-fill me-1" />
            Auto-Plan &amp; Timeblock ({plan.blocks.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-bold ${tab === 'rescue' ? 'btn-accent' : 'btn-outline-secondary'}`}
            onClick={() => setTab('rescue')}
          >
            <i className="bi bi-arrow-repeat me-1" />
            Overdue &amp; Rest-Day Rescue ({rescueCount})
          </button>
        </div>

        {tab === 'plan' ? (
          <>
            {/* Capacity & Start Time Controls */}
            <div className="row g-2 align-items-center p-2 px-3 rounded-3 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
              <div className="col-12 col-md-7">
                <div className="d-flex justify-content-between small mb-1">
                  <label htmlFor="sp-budget" className="fw-semibold">Daily Deep-Work Capacity</label>
                  <span className="fw-bold text-primary">
                    {Math.floor(budgetMinutes / 60)}h {budgetMinutes % 60 > 0 ? `${budgetMinutes % 60}m` : ''} ({budgetMinutes}m)
                  </span>
                </div>
                <input
                  id="sp-budget"
                  type="range"
                  className="form-range"
                  min={60}
                  max={420}
                  step={30}
                  value={budgetMinutes}
                  onChange={(e) => setBudgetMinutes(Number(e.target.value))}
                />
              </div>
              <div className="col-12 col-md-5">
                <label htmlFor="sp-start" className="form-label small fw-semibold mb-1">Start Scheduling From</label>
                <select
                  id="sp-start"
                  className="form-select form-select-sm"
                  value={startHour}
                  onChange={(e) => setStartHour(Number(e.target.value))}
                >
                  {Array.from({ length: 13 }, (_, i) => i + 6).map((hr) => (
                    <option key={hr} value={hr}>
                      {hr === 12 ? '12:00 PM' : hr > 12 ? `${hr - 12}:00 PM` : `${hr}:00 AM`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* #1 Most Important Task (MIT) Spotlight */}
            {plan.mit && (
              <div
                className="rounded-4 p-3 d-flex flex-wrap align-items-center justify-content-between gap-2"
                style={{
                  background: 'linear-gradient(125deg, #07172d 0%, #0d2b57 70%, #14532d 100%)',
                  color: '#fff',
                }}
              >
                <div className="min-w-0">
                  <span className="badge rounded-pill mb-1 fw-bold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.66rem' }}>
                    ★ #1 MOST IMPORTANT TASK (SCORE {plan.mit.score}/100)
                  </span>
                  <div className="fw-bold text-truncate">{plan.mit.task.title}</div>
                  <div className="small" style={{ color: 'rgba(226,232,240,0.82)', fontSize: '0.73rem' }}>
                    {plan.mit.reasons.join(' · ')} · Est. {plan.mit.estimatedMinutes} min
                  </div>
                </div>
                <a
                  href={`/focus?task=${plan.mit.task.id}`}
                  className="btn btn-accent btn-sm rounded-pill px-3 fw-bold text-decoration-none flex-shrink-0"
                >
                  <i className="bi bi-play-fill me-1" />Start Focus Now
                </a>
              </div>
            )}

            {/* Conflict-Free Timeboxed Schedule */}
            {plan.blocks.length === 0 ? (
              <div className="p-4 text-center rounded-3 border border-ayuob text-muted-ayuob small">
                <i className="bi bi-check-circle-fill text-success fs-3 d-block mb-1" />
                No open tasks left to schedule — you’re completely caught up!
              </div>
            ) : (
              <div className="d-flex flex-column gap-2" style={{ maxHeight: 280, overflowY: 'auto' }}>
                {plan.blocks.map((block) => {
                  const checked = !excludedIds.has(block.task.id);
                  return (
                    <label
                      key={block.task.id}
                      className="d-flex align-items-center gap-3 p-2 px-3 rounded-3 border border-ayuob"
                      style={{
                        cursor: 'pointer',
                        background: checked ? 'var(--ayuob-card)' : 'var(--ayuob-soft)',
                        opacity: checked ? 1 : 0.6,
                      }}
                    >
                      <input
                        type="checkbox"
                        className="form-check-input m-0 flex-shrink-0"
                        checked={checked}
                        onChange={() => toggleBlock(block.task.id)}
                      />
                      <div className="text-nowrap flex-shrink-0" style={{ minWidth: 112 }}>
                        <div className="fw-bold text-primary" style={{ fontSize: '0.76rem' }}>
                          {block.startLabel} – {block.endLabel}
                        </div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>
                          {block.estimatedMinutes} min · +15m break
                        </div>
                      </div>
                      <div className="min-w-0 flex-grow-1">
                        <div className="fw-semibold small text-truncate">{block.task.title}</div>
                        <div className="d-flex flex-wrap gap-1 mt-1">
                          {block.reasons.map((r) => (
                            <span
                              key={r}
                              className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob"
                              style={{ fontSize: '0.62rem' }}
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className="badge rounded-pill flex-shrink-0" style={{ background: 'rgba(151, 248, 39, 0.2)', color: '#3f6212', fontSize: '0.68rem' }}>
                        {block.score} pts
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top border-ayuob">
              <span className="small text-muted-ayuob">
                Automatically avoids overlaps with your existing Calendar events.
              </span>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-outline-secondary btn-sm px-3" disabled={busy} onClick={onClose}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-accent btn-sm px-4 fw-bold"
                  disabled={busy || selectedBlocks.length === 0}
                  onClick={() => void commitTimeblocksToCalendar()}
                >
                  <i className="bi bi-calendar-check-fill me-1" />
                  {busy ? 'Scheduling…' : `Commit ${selectedBlocks.length} Block${selectedBlocks.length === 1 ? '' : 's'} to Calendar`}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* TAB 2: Overdue & Rest-Day Smart Rescue */
          <div className="d-flex flex-column gap-3">
            {rescueCount === 0 ? (
              <div className="p-4 text-center rounded-3 border border-ayuob text-muted-ayuob small">
                <i className="bi bi-emoji-smile-fill text-success fs-3 d-block mb-1" />
                Zero overdue tasks to rescue — your schedule is crisp and clean!
              </div>
            ) : (
              <>
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-accent btn-sm rounded-pill px-3 fw-bold"
                    disabled={busy}
                    onClick={() => void moveAllRescueToNextWorkday()}
                  >
                    <i className="bi bi-fast-forward-fill me-1" />
                    Move All ({rescueCount}) → {nextWorkdayLabel}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm rounded-pill px-3 fw-semibold"
                    disabled={busy}
                    onClick={() => void spreadRescueEvenly()}
                  >
                    <i className="bi bi-distribute-horizontal me-1" />
                    Spread Evenly Across Next 3 Workdays (Skip Rest Days)
                  </button>
                </div>

                <div className="d-flex flex-column gap-2" style={{ maxHeight: 280, overflowY: 'auto' }}>
                  {plan.suggestedSpread.map(({ task, targetDate }) => {
                    const targetLabel = new Date(`${targetDate}T12:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    });
                    return (
                      <div key={task.id} className="d-flex align-items-center justify-content-between gap-2 p-2 px-3 rounded-3 border border-ayuob">
                        <div className="min-w-0">
                          <div className="fw-semibold small text-truncate">{task.title}</div>
                          <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                            Due: <strong className="text-danger">{task.due_date || 'Today'}</strong> → Suggested workday:{' '}
                            <strong className="text-success">{targetLabel}</strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0 flex-shrink-0"
                          style={{ fontSize: '0.7rem' }}
                          disabled={busy}
                          onClick={() => void moveSingleTaskToNextWorkday(task)}
                        >
                          → {nextWorkdayLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Tasks accidentally scheduled on upcoming Rest Days */}
            {plan.restDayDueTasks.length > 0 && (
              <div className="rounded-3 p-3 border border-ayuob" style={{ background: 'rgba(99, 102, 241, 0.08)' }}>
                <div className="small fw-bold mb-1" style={{ color: '#4f46e5' }}>
                  <i className="bi bi-moon-stars-fill me-1" />
                  {plan.restDayDueTasks.length} Task{plan.restDayDueTasks.length === 1 ? '' : 's'} Land on Your Rest Days
                </div>
                <div className="d-flex flex-column gap-1">
                  {plan.restDayDueTasks.slice(0, 5).map((t) => {
                    const shifted = getNextWorkdayIso((t.due_date || todayIso).slice(0, 10), restConfig, true);
                    return (
                      <div key={t.id} className="d-flex align-items-center justify-content-between gap-2 small">
                        <span className="text-truncate">{t.title} ({t.due_date})</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-link p-0 text-decoration-none fw-bold flex-shrink-0"
                          disabled={busy}
                          onClick={async () => {
                            await api.patch(`/api/tasks/${t.id}`, { due_date: shifted });
                            toast.success('Shifted off Rest Day', `Moved to ${shifted}`);
                            onApplied?.();
                          }}
                        >
                          Move to {shifted} →
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
