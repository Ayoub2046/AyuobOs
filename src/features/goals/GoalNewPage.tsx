import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import type { Goal, GoalCategory, Priority } from '../../types';
import { useToast } from '../../components/ui/Toast';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE } from '../learning/trackWorkspaceConfig';

type TargetType = 'Time-Based' | 'Count-Based' | 'Milestone-Based';

interface FocusCategoryDef {
  label: string;
  icon: string;
}

const FOCUS_CATEGORIES: FocusCategoryDef[] = [
  { label: 'Learning', icon: 'bi-mortarboard-fill' },
  { label: 'Research', icon: 'bi-eyedropper' },
  { label: 'Career', icon: 'bi-briefcase-fill' },
  { label: 'Business', icon: 'bi-graph-up-arrow' },
  { label: 'Personal', icon: 'bi-person-heart' },
  { label: 'Health & Fitness', icon: 'bi-heart-pulse-fill' },
  { label: 'Finance', icon: 'bi-wallet2' },
];

const TIMEFRAMES: Array<{ label: string; dbCategory: GoalCategory }> = [
  { label: '1 Day', dbCategory: 'Daily' },
  { label: '1 Week', dbCategory: 'Weekly' },
  { label: '1 Month', dbCategory: 'Monthly' },
  { label: '3 Months', dbCategory: 'Quarterly' },
  { label: '1 Year', dbCategory: 'Annual' },
  { label: '5 Years', dbCategory: 'Five-Year Vision' },
];

const REMINDERS = ['None', '1 Day Before', '1 Week Before', '1 Month Before'];

function defaultTargetDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

function formatPreviewDate(iso: string): string {
  if (!iso) return 'No deadline';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function GoalNewContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeFocusCats = ws.goalFocusCategories;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [focusCategory, setFocusCategory] = useState(activeFocusCats[0].label);

  useEffect(() => {
    setFocusCategory(ws.goalFocusCategories[0].label);
  }, [track]);
  const [description, setDescription] = useState('');
  const [iconPreview, setIconPreview] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<TargetType>('Time-Based');
  const [targetDate, setTargetDate] = useState(defaultTargetDate());
  const [timeframe, setTimeframe] = useState('1 Year');
  const [targetProgress, setTargetProgress] = useState('100');
  const [targetValue, setTargetValue] = useState('10');
  const [unit, setUnit] = useState('milestones');

  const [priority, setPriority] = useState<Priority>('Medium');
  const [reminder, setReminder] = useState('1 Month Before');
  const [autoTrack, setAutoTrack] = useState(true);

  const [addToCalendar, setAddToCalendar] = useState(true);
  const [markImportant, setMarkImportant] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [shareGoal, setShareGoal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedFocus = activeFocusCats.find((c) => c.label === focusCategory) || activeFocusCats[0];
  const selectedTimeframe = TIMEFRAMES.find((t) => t.label === timeframe) || TIMEFRAMES[4];

  const handleIconPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP icon image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Icon image must be smaller than 5 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setIconPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a goal title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const measurable = targetType === 'Count-Based';
      const numericTarget = measurable ? Number(targetValue) || 100 : Number(targetProgress) || 100;

      const metaParts = [
        `Focus: ${focusCategory}`,
        `Target Type: ${targetType}`,
        `Priority: ${priority}`,
        reminder !== 'None' ? `Reminder: ${reminder}` : '',
        autoTrack ? 'Auto-track enabled' : '',
        markImportant ? 'Important Goal' : '',
        shareGoal ? 'Shareable' : '',
      ].filter(Boolean);

      const created = await api.post<Goal>('/api/goals', {
        title: trimmed,
        description: description.trim() || null,
        category: selectedTimeframe.dbCategory,
        target_date: targetDate || null,
        status: 'In Progress',
        progress: 0,
        success_criteria: metaParts.join(' · '),
        measurable,
        target_value: measurable ? numericTarget : null,
        current_value: 0,
        unit: measurable ? (unit.trim() || 'items') : '%',
      });

      if (addToCalendar && targetDate) {
        try {
          await api.post('/api/calendar', {
            title: `Goal Deadline: ${trimmed}`,
            description: description.trim() || `${focusCategory} goal (${timeframe})`,
            type: focusCategory === 'Research' ? 'Research' : focusCategory === 'Learning' ? 'Learning' : 'Personal',
            start_at: new Date(`${targetDate}T09:00:00`).toISOString(),
            end_at: new Date(`${targetDate}T10:00:00`).toISOString(),
            all_day: true,
            color: '#65a30d',
          });
        } catch {
          // non-blocking
        }
      }

      if (reminder !== 'None') {
        try {
          await api.post('/api/notifications', {
            type: 'goal_reminder',
            title: `Goal Set: ${trimmed}`,
            message: `Reminder (${reminder}) scheduled for target date ${formatPreviewDate(targetDate)}.`,
            link: '/goals',
          });
        } catch {
          // non-blocking
        }
      }

      toast.success(`Goal "${created.title}" created!`);
      window.location.href = '/goals';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create goal';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Goal" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-bullseye" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Goal</h1>
            <p className="text-muted small mb-0">Set a new goal and turn your dreams into achievements.</p>
          </div>
        </div>
        <a href="/goals" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back</span>
        </a>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 py-2 px-3 small">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
          <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="row g-4 align-items-start">
          {/* LEFT COLUMN */}
          <div className="col-12 col-xl-8">
            <div className="card border-0 p-3 p-md-4 mb-4">
              {/* 1. Goal Basics */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Goal Basics</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-sm-4 col-md-3">
                  <div
                    className="new-proj-upload-box"
                    style={{
                      background: 'linear-gradient(180deg, rgba(163, 230, 53, 0.14), rgba(163, 230, 53, 0.06))',
                      borderColor: 'rgba(101, 163, 13, 0.28)',
                    }}
                    onClick={() => fileRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
                  >
                    {iconPreview ? (
                      <div className="position-relative w-100 h-100 d-flex flex-column align-items-center justify-content-center">
                        <img src={iconPreview} alt="Goal icon" className="new-proj-upload-thumb" />
                        <span className="small text-muted mt-2" style={{ fontSize: 11 }}>Click to replace</span>
                      </div>
                    ) : (
                      <>
                        <div className="new-proj-upload-ico" style={{ background: 'rgba(132, 204, 22, 0.2)', color: '#15803d' }}>
                          <i className="bi bi-bullseye" />
                        </div>
                        <div className="fw-semibold small mt-2">Upload Icon</div>
                        <div className="text-muted" style={{ fontSize: 11 }}>(PNG, JPG, SVG)</div>
                        <span
                          className="btn btn-sm mt-2 px-3 py-1 rounded-pill fw-semibold"
                          style={{ background: '#ffffff', color: '#0c2444', fontSize: 11, boxShadow: '0 2px 6px rgba(15,23,42,0.08)' }}
                        >
                          Choose File
                        </span>
                      </>
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="d-none"
                      onChange={handleIconPick}
                    />
                  </div>
                </div>

                <div className="col-12 col-sm-8 col-md-9 d-flex flex-column gap-3">
                  <div className="row g-3">
                    <div className="col-12 col-md-7">
                      <label className="form-label fw-semibold small mb-1">
                        Goal Title <span className="text-danger">*</span>
                      </label>
                      <input
                        className="form-control"
                        required
                        maxLength={200}
                        placeholder={ws.goalTitlePlaceholder}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small mb-1">Category</label>
                      <select
                        className="form-select"
                        value={focusCategory}
                        onChange={(e) => setFocusCategory(e.target.value)}
                      >
                        {activeFocusCats.map((c) => (
                          <option key={c.label} value={c.label}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label fw-semibold small mb-1">Description</label>
                    <div className="position-relative">
                      <textarea
                        className="form-control"
                        rows={3}
                        maxLength={500}
                        placeholder={ws.goalDescPlaceholder}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        style={{ paddingBottom: 24 }}
                      />
                      <span
                        className="position-absolute text-muted"
                        style={{ right: 12, bottom: 7, fontSize: 11, pointerEvents: 'none' }}
                      >
                        {description.length}/500
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Goal Target */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Goal Target</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Target Type</label>
                <div className="row g-2">
                  {([
                    { id: 'Time-Based', icon: 'bi-calendar2-check-fill' },
                    { id: 'Count-Based', icon: 'bi-hash' },
                    { id: 'Milestone-Based', icon: 'bi-flag-fill' },
                  ] as const).map((item) => {
                    const active = targetType === item.id;
                    return (
                      <div key={item.id} className="col-12 col-sm-4">
                        <button
                          type="button"
                          className={`creator-choice-pill w-100 ${active ? 'active' : ''}`}
                          onClick={() => setTargetType(item.id)}
                        >
                          <i className={`bi ${item.icon}`} />
                          <span>{item.id}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">
                    Target Date <span className="text-danger">*</span>
                  </label>
                  <input
                    type="date"
                    className="form-control"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Timeframe</label>
                  <select
                    className="form-select"
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value)}
                  >
                    {TIMEFRAMES.map((t) => (
                      <option key={t.label} value={t.label}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-12 col-sm-6 col-md-3">
                  {targetType === 'Count-Based' ? (
                    <>
                      <label className="form-label fw-semibold small mb-1">Target Count</label>
                      <div className="input-group">
                        <input
                          type="number"
                          min={1}
                          className="form-control"
                          value={targetValue}
                          onChange={(e) => setTargetValue(e.target.value)}
                        />
                        <input
                          type="text"
                          className="form-control"
                          style={{ maxWidth: 80 }}
                          placeholder="unit"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="form-label fw-semibold small mb-1">Target Progress</label>
                      <div className="input-group">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          className="form-control"
                          value={targetProgress}
                          onChange={(e) => setTargetProgress(e.target.value)}
                        />
                        <span className="input-group-text fw-semibold">%</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Progress & Tracking */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Progress &amp; Tracking</span>
              </div>

              <div className="row g-3 align-items-end mb-4">
                <div className="col-12 col-lg-6">
                  <label className="form-label fw-semibold small mb-2">Priority</label>
                  <div className="d-flex flex-wrap gap-2">
                    {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => {
                      const active = priority === p;
                      const dotColor = p === 'Low' ? '#22c55e' : p === 'Medium' ? '#2563eb' : p === 'High' ? '#f59e0b' : '#ef4444';
                      return (
                        <button
                          key={p}
                          type="button"
                          className={`creator-prio-pill ${active ? 'active' : ''}`}
                          onClick={() => setPriority(p)}
                        >
                          {p === 'Medium' ? (
                            <i className="bi bi-flag-fill" style={{ color: '#2563eb', fontSize: 11 }} />
                          ) : (
                            <span className="rounded-circle d-inline-block" style={{ width: 8, height: 8, background: dotColor }} />
                          )}
                          <span>{p}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="col-12 col-sm-7 col-lg-3">
                  <label className="form-label fw-semibold small mb-1">Reminder</label>
                  <select className="form-select" value={reminder} onChange={(e) => setReminder(e.target.value)}>
                    {REMINDERS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div className="col-12 col-sm-5 col-lg-3">
                  <label className="form-label fw-semibold small mb-1 d-block">Track Progress</label>
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={autoTrack} onChange={(e) => setAutoTrack(e.target.checked)} />
                    <span>Auto track</span>
                  </label>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 4. Additional Options */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">4</span>
                <span>Additional Options</span>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-3 gap-md-4">
                <label className="creator-inline-switch">
                  <input type="checkbox" className="notif-switch" checked={addToCalendar} onChange={(e) => setAddToCalendar(e.target.checked)} />
                  <i className="bi bi-calendar-plus text-primary" />
                  <span>Add to Calendar</span>
                </label>

                <label className="creator-inline-switch">
                  <input type="checkbox" className="notif-switch" checked={markImportant} onChange={(e) => setMarkImportant(e.target.checked)} />
                  <i className="bi bi-star text-warning" />
                  <span>Mark as Important</span>
                </label>

                <label className="creator-inline-switch">
                  <input type="checkbox" className="notif-switch" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
                  <i className="bi bi-chat-dots text-primary" />
                  <span>Allow Comments</span>
                </label>

                <label className="creator-inline-switch">
                  <input type="checkbox" className="notif-switch" checked={shareGoal} onChange={(e) => setShareGoal(e.target.checked)} />
                  <i className="bi bi-share text-primary" />
                  <span>Share Goal</span>
                </label>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Goal Preview */}
            <div className="card border-0 p-3" style={{ background: 'linear-gradient(180deg, rgba(163, 230, 53, 0.14), var(--surface-card) 42%)' }}>
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Goal Preview</span>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3">
                    {iconPreview ? (
                      <img src={iconPreview} alt="" className="w-100 h-100 object-fit-cover rounded-3" />
                    ) : (
                      <i className="bi bi-bullseye" />
                    )}
                  </div>

                  <h5 className="fw-bold text-white mb-1 text-truncate px-2">
                    {title.trim() || ws.goalTitlePlaceholder}
                  </h5>
                  <p
                    className="small mb-3 px-2"
                    style={{
                      color: 'rgba(226, 232, 240, 0.8)',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      minHeight: 36,
                    }}
                  >
                    {description.trim() || 'Define your goal milestones and track meaningful progress every day.'}
                  </p>

                  <div className="d-flex justify-content-center mb-3">
                    <span
                      className="new-proj-pill fw-bold"
                      style={{ background: '#a3e635', color: '#0c2444' }}
                    >
                      <i className={`bi ${selectedFocus.icon}`} />
                      {focusCategory}
                    </span>
                  </div>

                  <div className="new-proj-preview-dates mb-3">
                    <span>
                      <i className="bi bi-calendar3 me-1 text-info" />
                      Due: {formatPreviewDate(targetDate)}
                    </span>
                    <span className="opacity-50">|</span>
                    <span>
                      <i className="bi bi-clock-history me-1 text-success" />
                      {timeframe}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="d-flex align-items-center gap-2 px-1">
                    <div className="flex-grow-1 rounded-pill overflow-hidden" style={{ height: 7, background: 'rgba(255,255,255,0.16)' }}>
                      <div style={{ width: '8%', height: '100%', background: 'linear-gradient(90deg, #a3e635, #4ade80)' }} />
                    </div>
                    <span className="small fw-bold text-white" style={{ fontSize: 12 }}>0%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Goal Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Goal Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Set realistic and achievable goals.',
                  'Break large goals into smaller steps.',
                  'Track your progress regularly.',
                  'Celebrate your achievements!',
                ].map((tip) => (
                  <li key={tip} className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill" style={{ color: '#65a30d' }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <i className="bi bi-rocket-takeoff-fill new-proj-tips-watermark" />
            </div>

            {/* Motivational Quote Card */}
            <div className="creator-quote-card text-center">
              <div className="creator-quote-mark">“</div>
              <div className="fw-bold mb-1" style={{ fontSize: 15, color: 'var(--brand-navy)' }}>
                “A goal is a dream with a deadline.”
              </div>
              <div className="small text-muted">— Napoleon Hill</div>
            </div>
          </div>
        </div>

        {/* Bottom Action Footer */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/goals" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" />
            <span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner-border spinner-border-sm" />
                <span>Creating Goal...</span>
              </>
            ) : (
              <>
                <i className="bi bi-check-lg fs-5" />
                <span>Create Goal</span>
              </>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function GoalNewPage() {
  return (
    <ProtectedRoute>
      <GoalNewContent />
    </ProtectedRoute>
  );
}
