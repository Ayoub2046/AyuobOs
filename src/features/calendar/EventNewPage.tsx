import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import type { CalendarEventType } from '../../types';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE } from '../learning/trackWorkspaceConfig';

interface QuickCategory {
  label: string;
  value: CalendarEventType;
  icon: string;
  color: string;
}

const QUICK_CATEGORIES: QuickCategory[] = [
  { label: 'Academic', value: 'Academic', icon: 'bi-mortarboard-fill', color: '#16a34a' },
  { label: 'Project', value: 'Project deadline', icon: 'bi-folder-fill', color: '#2563eb' },
  { label: 'Meeting', value: 'Meeting', icon: 'bi-people-fill', color: '#1d4ed8' },
  { label: 'Research', value: 'Research', icon: 'bi-eyedropper', color: '#7c3aed' },
  { label: 'Business', value: 'Business', icon: 'bi-briefcase-fill', color: '#0c2444' },
  { label: 'Personal', value: 'Personal', icon: 'bi-person-fill', color: '#3b82f6' },
  { label: 'Learning', value: 'Learning', icon: 'bi-book-fill', color: '#0ea5e9' },
];

const REMINDERS = ['None', '15 minutes before', '30 minutes before', '1 hour before', '1 day before'];
const REPEATS = ['Does not repeat', 'Daily', 'Weekly', 'Monthly'];

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtLongDate(iso: string): string {
  if (!iso) return 'Select date';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function fmt12(hhmm: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${suffix}`;
}

export default function EventNewPage() {
  return (
    <ProtectedRoute>
      <EventNewPageContent />
    </ProtectedRoute>
  );
}

function EventNewPageContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeQuickCats = ws.eventCategories;
  const toast = useToast();
  const initialDate = (() => {
    if (typeof window === 'undefined') return localToday();
    const param = new URLSearchParams(window.location.search).get('date');
    return param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : localToday();
  })();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState(initialDate);
  const [endTime, setEndTime] = useState('11:00');
  const [type, setType] = useState<CalendarEventType>('Academic');
  const [location, setLocation] = useState('');
  const [reminder, setReminder] = useState('15 minutes before');
  const [repeat, setRepeat] = useState('Does not repeat');

  const [allDay, setAllDay] = useState(false);
  const [important, setImportant] = useState(false);
  const [allowComments, setAllowComments] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeCat = activeQuickCats.find((c) => c.value === type) ?? activeQuickCats[0];
  const visibleCats = showAllCats ? activeQuickCats : activeQuickCats.slice(0, 6);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Event title is required.');
      return;
    }
    if (!startDate) {
      setError('Start date is required.');
      return;
    }

    const startLocal = new Date(`${startDate}T${allDay ? '00:00' : (startTime || '09:00')}:00`);
    const endLocal = new Date(`${(endDate || startDate)}T${allDay ? '23:59' : (endTime || '10:00')}:00`);
    if (endLocal.getTime() < startLocal.getTime()) {
      setError('End date/time must be after start date/time.');
      return;
    }

    const extras: string[] = [];
    if (reminder !== 'None') extras.push(`Reminder: ${reminder}`);
    if (repeat !== 'Does not repeat') extras.push(`Repeat: ${repeat}`);
    if (important) extras.push('Important');
    const fullDesc = [description.trim(), extras.length ? extras.join(' · ') : ''].filter(Boolean).join('\n\n') || null;

    try {
      setBusy(true);
      await api.post('/api/calendar', {
        title: trimmed,
        description: fullDesc,
        type,
        start_at: startLocal.toISOString(),
        end_at: endLocal.toISOString(),
        all_day: allDay,
        location: location.trim() || null,
      });

      if (reminder !== 'None') {
        await api.post('/api/notifications', {
          type: 'upcoming_deadline',
          title: `Upcoming Event: ${trimmed}`,
          message: `${fmtLongDate(startDate)}${allDay ? ' · All day' : ` at ${fmt12(startTime)}`}${location.trim() ? ` · ${location.trim()}` : ''}`,
          link: '/calendar',
        }).catch(() => undefined);
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
      }

      toast.success('Event added', trimmed);
      window.location.replace('/calendar');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not add event';
      setError(msg);
      toast.error('Could not add event', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Add Event" subtitle="Create a new event and keep your schedule organized." breadcrumbs={['Calendar', 'Add Event']} hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span className="new-proj-hero-icon" aria-hidden="true">
            <i className="bi bi-calendar-plus-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">Add Event</h1>
            <p className="page-subtitle mb-0">Create a new event and keep your schedule organized.</p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <ImportButton
            entity="calendar"
            label="Import Schedule"
            size="sm"
            onImported={() => { window.location.href = '/calendar'; }}
          />
          <a href="/calendar" className="new-proj-back-btn text-decoration-none">
            <i className="bi bi-arrow-left" />
            <span>Back to Calendar</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger rounded-4 small mb-3 d-flex align-items-center gap-2" role="alert">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="row g-4 align-items-start">
          {/* Left Column: 5 Numbered Sections */}
          <div className="col-12 col-xl-8 d-flex flex-column gap-3">
            {/* Step 1: Event Details */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">1</span>
                <h2 className="h6 fw-bold mb-0">Event Details</h2>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold mb-1" htmlFor="ev-title">
                  Event Title <span className="text-danger">*</span>
                </label>
                <div className="input-group">
                  <span className="input-group-text bg-body border-ayuob text-primary">
                    <i className="bi bi-calendar-event" />
                  </span>
                  <input
                    id="ev-title"
                    type="text"
                    className="form-control border-ayuob"
                    placeholder="e.g. AI Workshop at ZUST"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="form-label small fw-semibold mb-0" htmlFor="ev-desc">
                    Description <span className="text-muted-ayuob fw-normal">(Optional)</span>
                  </label>
                  <span className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{description.length}/500</span>
                </div>
                <textarea
                  id="ev-desc"
                  rows={3}
                  maxLength={500}
                  className="form-control rounded-3"
                  placeholder="Describe the agenda, topic, or notes for this event..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </section>

            {/* Step 2: Date & Time */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">2</span>
                <h2 className="h6 fw-bold mb-0">Date &amp; Time</h2>
              </div>

              <div className="row g-3">
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1" htmlFor="ev-sd">Start Date</label>
                  <input
                    id="ev-sd"
                    type="date"
                    className="form-control rounded-3"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                    }}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1" htmlFor="ev-st">Start Time</label>
                  <input
                    id="ev-st"
                    type="time"
                    className="form-control rounded-3"
                    disabled={allDay}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1" htmlFor="ev-ed">End Date</label>
                  <input
                    id="ev-ed"
                    type="date"
                    className="form-control rounded-3"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label small fw-semibold mb-1" htmlFor="ev-et">End Time</label>
                  <input
                    id="ev-et"
                    type="time"
                    className="form-control rounded-3"
                    disabled={allDay}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>
            </section>

            {/* Steps 3 & 4 Side by Side */}
            <div className="row g-3">
              <div className="col-12 col-md-6">
                <section className="dash-card p-4 h-100">
                  <div className="new-proj-step-head mb-3">
                    <span className="new-proj-step-num">3</span>
                    <h2 className="h6 fw-bold mb-0">Category &amp; Location</h2>
                  </div>

                  <div className="row g-2">
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="ev-type">Category</label>
                      <select
                        id="ev-type"
                        className="form-select rounded-3"
                        value={type}
                        onChange={(e) => setType(e.target.value as CalendarEventType)}
                      >
                        {activeQuickCats.map((c) => <option key={c.label} value={c.value}>{c.label}</option>)}
                      </select>
                    </div>
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="ev-loc">Location <span className="text-muted-ayuob fw-normal">(Optional)</span></label>
                      <div className="input-group">
                        <span className="input-group-text bg-body border-ayuob text-muted-ayuob">
                          <i className="bi bi-geo-alt-fill" />
                        </span>
                        <input
                          id="ev-loc"
                          type="text"
                          className="form-control border-ayuob"
                          placeholder="Online / Room..."
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <div className="col-12 col-md-6">
                <section className="dash-card p-4 h-100">
                  <div className="new-proj-step-head mb-3">
                    <span className="new-proj-step-num">4</span>
                    <h2 className="h6 fw-bold mb-0">Reminder &amp; Recurrence</h2>
                  </div>

                  <div className="row g-2">
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="ev-rem">Reminder</label>
                      <select
                        id="ev-rem"
                        className="form-select rounded-3"
                        value={reminder}
                        onChange={(e) => setReminder(e.target.value)}
                      >
                        {REMINDERS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <div className="col-12 col-sm-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="ev-rep">Repeat</label>
                      <select
                        id="ev-rep"
                        className="form-select rounded-3"
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value)}
                      >
                        {REPEATS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                  </div>
                </section>
              </div>
            </div>

            {/* Step 5: Additional Options */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">5</span>
                <h2 className="h6 fw-bold mb-0">Additional Options</h2>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-4">
                <label className="creator-inline-switch" htmlFor="ev-allday">
                  <span className="form-check form-switch m-0">
                    <input id="ev-allday" className="form-check-input notif-switch" type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
                  </span>
                  <span><i className="bi bi-calendar-check me-1 text-success" />All-Day Event</span>
                </label>

                <label className="creator-inline-switch" htmlFor="ev-imp">
                  <span className="form-check form-switch m-0">
                    <input id="ev-imp" className="form-check-input notif-switch" type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} />
                  </span>
                  <span><i className="bi bi-star me-1 text-warning" />Mark as Important</span>
                </label>

                <label className="creator-inline-switch" htmlFor="ev-com">
                  <span className="form-check form-switch m-0">
                    <input id="ev-com" className="form-check-input notif-switch" type="checkbox" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
                  </span>
                  <span><i className="bi bi-chat-dots me-1 text-primary" />Allow Comments</span>
                </label>
              </div>
            </section>
          </div>

          {/* Right Column: Live Event Preview + Quick Categories + Actions */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            {/* Live Event Preview Card */}
            <div className="creator-preview-light">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill text-primary" />
                <h2 className="h6 fw-bold mb-0">Event Preview</h2>
              </div>

              <div className="creator-preview-inner">
                <div className="d-flex align-items-start gap-3 mb-3">
                  <span
                    className="rounded-4 d-inline-flex align-items-center justify-content-center position-relative flex-shrink-0"
                    style={{ width: 58, height: 58, background: 'rgba(37, 99, 235, 0.12)', color: activeCat.color, fontSize: '1.65rem' }}
                  >
                    <i className={`bi ${activeCat.icon}`} />
                    <span
                      className="position-absolute bottom-0 end-0 rounded-circle"
                      style={{ width: 12, height: 12, background: '#22c55e', border: '2px solid var(--ayuob-card)', margin: 4 }}
                    />
                  </span>
                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex align-items-start justify-content-between gap-2">
                      <div className="fw-bold text-truncate" style={{ fontSize: '1.02rem' }}>
                        {title.trim() || 'Event Title Here'}
                      </div>
                      <span className="badge rounded-pill flex-shrink-0" style={{ background: '#e6fbcc', color: '#14532d', fontSize: '0.68rem' }}>
                        {activeCat.label}
                      </span>
                    </div>
                    <div className="small text-muted-ayuob mt-1">
                      {description.trim() || 'Add a short description so you remember what this event is about.'}
                    </div>
                  </div>
                </div>

                <div className="d-flex flex-column gap-2 small mb-3">
                  <div className="d-flex align-items-start gap-2">
                    <i className="bi bi-calendar3 text-primary mt-1" />
                    <div>
                      <div className="fw-semibold">{fmtLongDate(startDate)}</div>
                      <div className="text-muted-ayuob">
                        {allDay ? 'All Day' : `${fmt12(startTime)} – ${fmt12(endTime)}`}
                      </div>
                    </div>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <i className="bi bi-geo-alt-fill text-primary" />
                    <span className="fw-medium">{location.trim() || 'Online / No location set'}</span>
                  </div>
                </div>

                <div
                  className="rounded-3 px-3 py-2 text-center small fw-semibold"
                  style={{ background: 'rgba(132, 230, 31, 0.16)', color: '#14532d' }}
                >
                  <i className="bi bi-bell-fill me-1 text-success" />
                  Reminder: {reminder}
                </div>
              </div>
            </div>

            {/* Quick Categories Card */}
            <div className="dash-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-lightning-charge-fill text-success" />
                  <h2 className="h6 fw-bold mb-0">Quick Categories</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  style={{ color: '#4ea818', fontSize: '0.78rem' }}
                  onClick={() => setShowAllCats((v) => !v)}
                >
                  {showAllCats ? 'Show Less' : 'View All →'}
                </button>
              </div>
              <p className="small text-muted-ayuob mb-3">Choose a category quickly.</p>

              <div className="row g-2">
                {visibleCats.map((c) => {
                  const active = type === c.value;
                  return (
                    <div className="col-6 col-sm-4" key={c.value}>
                      <button
                        type="button"
                        className={`new-proj-template-tile ${active ? 'active' : ''}`}
                        onClick={() => setType(c.value)}
                      >
                        {active && (
                          <span className="new-proj-template-check" aria-hidden="true">
                            <i className="bi bi-check-lg" />
                          </span>
                        )}
                        <i className={`bi ${c.icon} new-proj-template-ico`} style={{ color: c.color }} />
                        <span className="new-proj-template-lbl">{c.label}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="d-flex justify-content-end align-items-center gap-2 pt-1">
              <a href="/calendar" className="new-proj-cancel-btn text-decoration-none">
                <i className="bi bi-x-lg" />
                <span>Cancel</span>
              </a>
              <button type="submit" className="new-proj-submit-btn flex-grow-1 flex-sm-grow-0" disabled={busy}>
                <i className="bi bi-calendar-plus-fill" />
                <span>{busy ? 'Saving…' : 'Add Event'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
