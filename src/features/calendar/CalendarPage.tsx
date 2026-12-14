import { useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { CalendarEvent, CalendarEventType, Project, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { DoughnutChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';
import PhoneCalendarSyncModal from '../../components/calendar/PhoneCalendarSyncModal';
import { buildGoogleCalendarEventUrl, downloadSingleEventIcs } from '../../services/calendarExport';
import { downloadExcelTemplate } from '../import/excelUtils';
import { resolveLearningTrack } from '../learning/learningTracks';
import { z } from 'zod';

type CalendarView = 'day' | 'week' | 'month' | 'agenda';

const eventTypes: CalendarEventType[] = ['Personal', 'Academic', 'Business', 'Project deadline', 'Meeting', 'Learning', 'Research'];
const formSchema = z.object({
  title: z.string().trim().min(1),
  type: z.enum(['Personal', 'Academic', 'Business', 'Project deadline', 'Meeting', 'Learning', 'Research']),
  start_at: z.string().min(1),
  end_at: z.string().optional(),
  all_day: z.boolean(),
  description: z.string().optional(),
  location: z.string().optional(),
  project_id: z.string().optional(),
  task_id: z.string().optional(),
});

type FormState = {
  id?: string;
  title: string;
  type: CalendarEventType;
  start_at: string;
  end_at: string;
  all_day: boolean;
  description: string;
  location: string;
  project_id: string;
  task_id: string;
};

const emptyForm: FormState = {
  title: '',
  type: 'Personal',
  start_at: '',
  end_at: '',
  all_day: false,
  description: '',
  location: '',
  project_id: '',
  task_id: '',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localInput(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function eventStyle(type: CalendarEventType): { bg: string; color: string; dot: string; icon: string } {
  switch (type) {
    case 'Academic':
      return { bg: 'rgba(37, 99, 235, 0.12)', color: '#1d4ed8', dot: '#2563eb', icon: 'bi-mortarboard-fill' };
    case 'Meeting':
      return { bg: 'rgba(34, 197, 94, 0.14)', color: '#15803d', dot: '#22c55e', icon: 'bi-people-fill' };
    case 'Research':
      return { bg: 'rgba(124, 58, 237, 0.12)', color: '#6d28d9', dot: '#7c3aed', icon: 'bi-flask-fill' };
    case 'Project deadline':
      return { bg: 'rgba(239, 68, 68, 0.13)', color: '#b91c1c', dot: '#ef4444', icon: 'bi-exclamation-circle-fill' };
    case 'Business':
      return { bg: 'rgba(245, 158, 11, 0.15)', color: '#b45309', dot: '#f59e0b', icon: 'bi-briefcase-fill' };
    case 'Learning':
      return { bg: 'rgba(14, 165, 233, 0.13)', color: '#0369a1', dot: '#0ea5e9', icon: 'bi-book-fill' };
    default:
      return { bg: 'rgba(20, 184, 166, 0.13)', color: '#0f766e', dot: '#14b8a6', icon: 'bi-calendar-check-fill' };
  }
}

function formatTimeRange(ev: CalendarEvent): string {
  if (ev.all_day) return 'All Day';
  const start = new Date(ev.start_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (!ev.end_at) return start;
  const end = new Date(ev.end_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${start} – ${end}`;
}

export default function CalendarPage() {
  return (
    <ProtectedRoute>
      <CalendarPageContent />
    </ProtectedRoute>
  );
}

function CalendarPageContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const [view, setView] = useState<CalendarView>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const todayKey = localDateKey(new Date());
  const [selectedDay, setSelectedDay] = useState(todayKey);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [detailEvent, setDetailEvent] = useState<CalendarEvent | null>(null);
  const [phoneSyncOpen, setPhoneSyncOpen] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firedRemindersRef = useRef<Set<string>>(new Set());
  const toast = useToast();

  const calendarQuery = useMemo(() => ({
    from: new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1).toISOString(),
    to: new Date(cursor.getFullYear(), cursor.getMonth() + 2, 1).toISOString(),
    page_size: 200,
    sort: 'start_at',
    dir: 'asc',
  }), [cursor]);

  const upcomingQuery = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + 90 * 864e5);
    return {
      from: start.toISOString(),
      to: end.toISOString(),
      page_size: 50,
      sort: 'start_at',
      dir: 'asc',
    };
  }, []);

  const events = useApiList<CalendarEvent>('/api/calendar', calendarQuery);
  const upcomingApi = useApiList<CalendarEvent>('/api/calendar', upcomingQuery);
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200 });

  const reloadEvents = async () => {
    await Promise.all([events.reload(), upcomingApi.reload()]);
  };

  // Live in-app / PWA device reminder watcher for upcoming events
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const checkReminders = () => {
      const now = Date.now();
      for (const ev of upcomingApi.items) {
        if (ev.all_day) continue;
        const startMs = Date.parse(ev.start_at);
        if (Number.isNaN(startMs)) continue;
        const diffMin = Math.round((startMs - now) / 60000);
        if (diffMin >= 0 && diffMin <= 15 && !firedRemindersRef.current.has(ev.id)) {
          firedRemindersRef.current.add(ev.id);
          try {
            new Notification(`Upcoming: ${ev.title}`, {
              body: `${diffMin <= 1 ? 'Starting now' : `Starts in ${diffMin} min`}${ev.location ? ` · ${ev.location}` : ''}`,
              icon: '/icons/icon-192.png',
            });
          } catch {
            /* ignore restricted notification contexts */
          }
        }
      }
    };
    checkReminders();
    const timer = window.setInterval(checkReminders, 60_000);
    return () => window.clearInterval(timer);
  }, [upcomingApi.items]);

  async function handleQuickDownloadTemplate() {
    try {
      await downloadExcelTemplate('calendar', track);
      toast.success('Schedule Excel Template downloaded!', 'Includes sample schedule rows + column instructions.');
    } catch (err) {
      toast.error('Could not download template', err instanceof Error ? err.message : undefined);
    }
  }

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const e of events.items) {
      const key = localDateKey(new Date(e.start_at));
      (map[key] ??= []).push(e);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.start_at.localeCompare(b.start_at));
    }
    return map;
  }, [events.items]);

  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const weekDays = useMemo(() => {
    const base = new Date(`${selectedDay}T12:00:00`);
    const start = new Date(base);
    start.setDate(base.getDate() - base.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [selectedDay]);

  const metrics = useMemo(() => {
    const monthPrefix = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    const monthEvents = events.items.filter((e) => localDateKey(new Date(e.start_at)).startsWith(monthPrefix));
    const weekKeys = new Set(weekDays.map(localDateKey));
    const thisWeek = events.items.filter((e) => weekKeys.has(localDateKey(new Date(e.start_at)))).length;
    const nowMs = Date.now();
    const upcoming = upcomingApi.items.filter((e) => {
      if (e.all_day) return localDateKey(new Date(e.start_at)) >= todayKey;
      const endOrStart = Date.parse(e.end_at || e.start_at);
      return Number.isNaN(endOrStart) || endOrStart >= nowMs;
    }).length;
    const overdue = tasks.items.filter((t) => t.due_date && t.due_date < todayKey && !['Completed', 'Cancelled'].includes(t.status)).length;

    const meetings = monthEvents.filter((e) => e.type === 'Meeting').length;
    const monthTasks = tasks.items.filter((t) => t.due_date && t.due_date.startsWith(monthPrefix)).length;
    const otherEvents = Math.max(0, monthEvents.length - meetings);
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const activeDays = new Set(monthEvents.map((e) => localDateKey(new Date(e.start_at)))).size;
    const busyPct = Math.min(100, Math.round((activeDays / daysInMonth) * 100));

    return {
      totalMonth: monthEvents.length,
      thisWeek,
      upcoming,
      overdue,
      meetings,
      monthTasks,
      otherEvents,
      busyPct,
    };
  }, [events.items, upcomingApi.items, tasks.items, cursor, weekDays, todayKey]);

  const upcomingList = useMemo(() => {
    const nowMs = Date.now();
    return [...upcomingApi.items]
      .filter((e) => {
        if (e.all_day) return localDateKey(new Date(e.start_at)) >= todayKey;
        const endOrStart = Date.parse(e.end_at || e.start_at);
        return Number.isNaN(endOrStart) || endOrStart >= nowMs;
      })
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
      .slice(0, 5);
  }, [upcomingApi.items, todayKey]);

  const selectedDayEvents = useMemo(() => byDate[selectedDay] ?? [], [byDate, selectedDay]);
  const activeDetailEvent = useMemo(
    () => selectedDayEvents.find((e) => e.id === selectedEventId) ?? selectedDayEvents[0] ?? null,
    [selectedDayEvents, selectedEventId],
  );

  const selectedDateObj = useMemo(() => new Date(`${selectedDay}T12:00:00`), [selectedDay]);

  const agendaEvents = useMemo(() => {
    const monthPrefix = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    return [...events.items]
      .filter((e) => localDateKey(new Date(e.start_at)).startsWith(monthPrefix))
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  }, [events.items, cursor]);

  const selectableEventIds = useMemo(
    () => (view === 'day' ? selectedDayEvents : agendaEvents).map((e) => e.id),
    [view, selectedDayEvents, agendaEvents],
  );
  const eventSelection = useMultiSelect(selectableEventIds);
  const [bulkBusy, setBulkBusy] = useState(false);

  async function deleteSelectedEvents() {
    if (eventSelection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('calendar_events', eventSelection.selectedIds);
      eventSelection.clear();
      toast.success(
        `Moved ${res.deleted} event${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await reloadEvents();
    } catch (err) {
      toast.error('Could not delete selected events', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  function openNew(date?: Date) {
    const d = date ?? selectedDateObj;
    setForm({
      ...emptyForm,
      start_at: localInput(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0).toISOString()),
    });
    setError(null);
  }

  function openEdit(e: CalendarEvent) {
    setForm({
      id: e.id,
      title: e.title,
      type: e.type,
      start_at: localInput(e.start_at),
      end_at: e.end_at ? localInput(e.end_at) : '',
      all_day: e.all_day,
      description: e.description ?? '',
      location: e.location ?? '',
      project_id: e.project_id ?? '',
      task_id: e.task_id ?? '',
    });
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form) return;
    const parsed = formSchema.safeParse(form);
    if (!parsed.success) { setError('Title and start time are required.'); return; }
    try {
      setBusy(true);
      const payload = {
        title: form.title.trim(),
        type: form.type,
        start_at: new Date(form.start_at).toISOString(),
        end_at: form.end_at ? new Date(form.end_at).toISOString() : null,
        all_day: form.all_day,
        description: form.description || null,
        location: form.location || null,
        project_id: form.project_id || null,
        task_id: form.task_id || null,
      };
      if (form.id) await api.patch(`/api/calendar/${form.id}`, payload);
      else await api.post('/api/calendar', payload);
      toast.success(form.id ? 'Event updated' : 'Event created');
      setForm(null);
      await reloadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save event');
    } finally {
      setBusy(false);
    }
  }

  function shift(delta: number) {
    const d = new Date(cursor);
    if (view === 'month' || view === 'agenda') {
      d.setMonth(d.getMonth() + delta);
      setCursor(d);
    } else if (view === 'week') {
      const sel = new Date(`${selectedDay}T12:00:00`);
      sel.setDate(sel.getDate() + delta * 7);
      setSelectedDay(localDateKey(sel));
      setCursor(sel);
    } else {
      const sel = new Date(`${selectedDay}T12:00:00`);
      sel.setDate(sel.getDate() + delta);
      setSelectedDay(localDateKey(sel));
      setCursor(sel);
    }
  }

  function goToToday() {
    const now = new Date();
    setCursor(now);
    setSelectedDay(localDateKey(now));
    setSelectedEventId(null);
  }

  return (
    <AppShell title="Calendar & Schedule" subtitle="Manage your events, meetings and deadlines" breadcrumbs={['Calendar']} hideHeader>
        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-blue" aria-hidden="true">
              <i className="bi bi-calendar3" />
            </span>
            <div>
              <h1 className="page-title fw-bold">Calendar &amp; Schedule</h1>
              <p className="page-subtitle mb-0">Manage your events, meetings and deadlines</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="view-switcher" role="group" aria-label="Calendar view">
              {(['day', 'week', 'month', 'agenda'] as CalendarView[]).map((v) => (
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
            <button
              type="button"
              className="btn btn-outline-secondary rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              onClick={() => setPhoneSyncOpen(true)}
            >
              <i className="bi bi-phone-vibrate-fill text-primary" />
              <span>Phone Sync</span>
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              onClick={() => void handleQuickDownloadTemplate()}
              title="Download Excel schedule template with instructions"
            >
              <i className="bi bi-file-earmark-arrow-down-fill text-success" />
              <span>Template</span>
            </button>
            <ImportButton entity="calendar" label="Import Schedule" onImported={() => void reloadEvents()} />
            <a
              href="/calendar/new"
              className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none"
            >
              <i className="bi bi-calendar-plus" />
              <span>Add Event</span>
            </a>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon="bi-calendar-event-fill"
              value={events.loading ? '…' : metrics.totalMonth}
              label="Total Events"
              badge="This month"
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-check-lg"
              value={events.loading ? '…' : metrics.thisWeek}
              label="This Week"
              badge={`↑ +${metrics.thisWeek}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-clock-fill"
              value={events.loading ? '…' : metrics.upcoming}
              label="Upcoming"
              badge="Scheduled"
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-hourglass-split"
              value={tasks.loading ? '…' : metrics.overdue}
              label="Overdue"
              badge={metrics.overdue > 0 ? 'Tasks due' : 'On track'}
            />
          </div>
        </div>

        <ErrorBanner error={events.error} onRetry={() => void reloadEvents()} />

        {/* Main 2-column Workspace */}
        <div className="row g-3 align-items-start">
          {/* Left Main Column */}
          <div className="col-12 col-xl-9">
            <div className="dash-card mb-3">
              {/* Calendar Navigation Bar */}
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div className="d-flex align-items-center gap-2">
                  <button type="button" className="btn btn-sm btn-outline-secondary rounded-3" onClick={() => shift(-1)} aria-label="Previous">
                    <i className="bi bi-chevron-left" />
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-secondary rounded-3" onClick={() => shift(1)} aria-label="Next">
                    <i className="bi bi-chevron-right" />
                  </button>
                  <h2 className="h5 fw-bold mb-0 ms-1">
                    {view === 'day'
                      ? selectedDateObj.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
                      : cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                  </h2>
                </div>
                <button type="button" className="btn btn-outline-secondary btn-sm rounded-3 px-3 fw-semibold" onClick={goToToday}>
                  <i className="bi bi-calendar2-check me-1" />Today
                </button>
              </div>

              {events.loading ? (
                <LoadingSkeleton rows={8} />
              ) : view === 'month' ? (
                <div className="cal-grid-wrap">
                <div className="cal-grid-v2">
                  {DAYS_SHORT.map((d) => (
                    <div key={d} className="cal-dow-v2">{d}</div>
                  ))}
                  {monthCells.map((d) => {
                    const key = localDateKey(d);
                    const dayEvents = byDate[key] ?? [];
                    const muted = d.getMonth() !== cursor.getMonth();
                    const isToday = key === todayKey;
                    const isSelected = key === selectedDay;
                    return (
                      <div
                        key={key}
                        className={`cal-cell-v2 ${muted ? 'muted' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                        onClick={() => { setSelectedDay(key); setSelectedEventId(null); }}
                        onDoubleClick={() => openNew(d)}
                      >
                        <div className="d-flex align-items-center justify-content-between mb-1">
                          <span className="cal-day-badge">{d.getDate()}</span>
                          <button
                            type="button"
                            className="cal-cell-add"
                            aria-label={`Add event on ${key}`}
                            onClick={(ev) => { ev.stopPropagation(); openNew(d); }}
                          >
                            <i className="bi bi-plus" />
                          </button>
                        </div>

                        {dayEvents.slice(0, 2).map((ev) => {
                          const st = eventStyle(ev.type);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              className="cal-chip-v2"
                              style={{ background: st.bg, color: st.color }}
                              title={`${ev.title} (${formatTimeRange(ev)})`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDay(key);
                                setSelectedEventId(ev.id);
                              }}
                            >
                              <i className={`bi ${st.icon} flex-shrink-0`} style={{ marginTop: 1 }} />
                              <span className="min-w-0 text-start">
                                <span className="d-block fw-bold text-truncate" style={{ fontSize: '0.62rem' }}>
                                  {ev.all_day ? 'All Day' : new Date(ev.start_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                                </span>
                                <span className="d-block fw-semibold text-truncate">{ev.title}</span>
                              </span>
                            </button>
                          );
                        })}
                        {dayEvents.length > 2 && (
                          <span className="text-muted-ayuob fw-semibold ps-1" style={{ fontSize: '0.65rem' }}>
                            +{dayEvents.length - 2} more
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                </div>
              ) : view === 'week' ? (
                <div className="row g-2">
                  {weekDays.map((d) => {
                    const key = localDateKey(d);
                    const dayEvents = byDate[key] ?? [];
                    const isSelected = key === selectedDay;
                    return (
                      <div className="col-12 col-md-6 col-lg" key={key}>
                        <div
                          className={`border rounded-3 p-2 h-100 cursor-pointer ${isSelected ? 'border-success bg-success-subtle bg-opacity-10' : 'border-ayuob'}`}
                          style={{ minHeight: 170 }}
                          onClick={() => { setSelectedDay(key); setSelectedEventId(null); }}
                        >
                          <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small fw-bold">
                              {DAYS_SHORT[d.getDay()]} {d.getDate()}
                            </span>
                            <button type="button" className="btn btn-sm p-0 border-0 text-muted-ayuob" onClick={(ev) => { ev.stopPropagation(); openNew(d); }} aria-label={`Add on ${key}`}>
                              <i className="bi bi-plus-lg" />
                            </button>
                          </div>
                          {dayEvents.length === 0 ? (
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>No events</div>
                          ) : (
                            <div className="d-flex flex-column gap-1">
                              {dayEvents.map((ev) => {
                                const st = eventStyle(ev.type);
                                return (
                                  <button
                                    key={ev.id}
                                    type="button"
                                    className="cal-chip-v2"
                                    style={{ background: st.bg, color: st.color }}
                                    onClick={(e) => { e.stopPropagation(); setSelectedDay(key); setSelectedEventId(ev.id); }}
                                  >
                                    <i className={`bi ${st.icon}`} />
                                    <span className="text-truncate fw-semibold">{ev.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : view === 'day' ? (
                selectedDayEvents.length === 0 ? (
                  <EmptyState
                    icon="bi-calendar-event"
                    title="Nothing scheduled on this day"
                    message="Create an event, meeting, or deadline."
                    action={<a href="/calendar/new" className="btn btn-accent btn-sm text-decoration-none">Add Event</a>}
                  />
                ) : (
                  <>
                    <BulkSelectBar
                      totalVisible={selectedDayEvents.length}
                      selection={eventSelection}
                      itemLabel="events"
                      busy={bulkBusy}
                      onDeleteSelected={deleteSelectedEvents}
                      className="mb-3"
                    />
                    <div className="d-flex flex-column gap-2">
                      {selectedDayEvents.map((ev) => {
                        const st = eventStyle(ev.type);
                        return (
                          <div key={ev.id} className={`border border-ayuob rounded-3 p-3 d-flex flex-wrap align-items-center justify-content-between gap-2 ${eventSelection.isSelected(ev.id) ? 'selectable-card-selected' : ''}`}>
                            <div className="d-flex align-items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                className="form-check-input m-0 flex-shrink-0"
                                checked={eventSelection.isSelected(ev.id)}
                                aria-label={`Select ${ev.title}`}
                                onChange={() => eventSelection.toggle(ev.id)}
                              />
                              <span className="notif-ico" style={{ background: st.bg, color: st.color }}>
                                <i className={`bi ${st.icon}`} />
                              </span>
                              <div className="min-w-0">
                                <div className="fw-bold small text-truncate">{ev.title}</div>
                                <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                                  {formatTimeRange(ev)}{ev.location ? ` · ${ev.location}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="d-flex align-items-center gap-2">
                              <span className="badge rounded-pill" style={{ background: st.bg, color: st.color }}>{ev.type}</span>
                              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEdit(ev)}><i className="bi bi-pencil" /></button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )
              ) : agendaEvents.length === 0 ? (
                <EmptyState
                  icon="bi-calendar"
                  title="No events this month"
                  message="Add an event to populate your agenda."
                  action={<a href="/calendar/new" className="btn btn-accent btn-sm text-decoration-none">Add Event</a>}
                />
              ) : (
                <>
                  <BulkSelectBar
                    totalVisible={agendaEvents.length}
                    selection={eventSelection}
                    itemLabel="events"
                    busy={bulkBusy}
                    onDeleteSelected={deleteSelectedEvents}
                    className="mb-3"
                  />
                  <div className="d-flex flex-column gap-2">
                    {agendaEvents.map((ev) => {
                      const st = eventStyle(ev.type);
                      const d = new Date(ev.start_at);
                      return (
                        <div key={ev.id} className={`border border-ayuob rounded-3 p-3 d-flex flex-wrap align-items-center justify-content-between gap-2 ${eventSelection.isSelected(ev.id) ? 'selectable-card-selected' : ''}`}>
                          <div className="d-flex align-items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              className="form-check-input m-0 flex-shrink-0"
                              checked={eventSelection.isSelected(ev.id)}
                              aria-label={`Select ${ev.title}`}
                              onChange={() => eventSelection.toggle(ev.id)}
                            />
                            <span className="event-date">
                              <span className="day">{d.getDate()}</span>
                              <span className="month">{MONTHS[d.getMonth()]}</span>
                            </span>
                          <div className="min-w-0">
                            <div className="fw-bold small text-truncate">{ev.title}</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                              {formatTimeRange(ev)}{ev.location ? ` · ${ev.location}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          <span className="badge rounded-pill" style={{ background: st.bg, color: st.color }}>{ev.type}</span>
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => openEdit(ev)} aria-label="Edit event">
                            <i className="bi bi-pencil" />
                          </button>
                          <ConfirmDialog
                            title="Delete event?"
                            message={`Remove “${ev.title}”?`}
                            danger
                            onConfirm={async () => { await api.del(`/api/calendar/${ev.id}`); await reloadEvents(); }}
                            trigger={(open) => (
                              <button type="button" className="btn btn-sm btn-outline-danger" onClick={open} aria-label="Delete event">
                                <i className="bi bi-trash" />
                              </button>
                            )}
                          />
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Event Details Card */}
            <div className="dash-card">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                <div className="d-flex align-items-start gap-3 flex-grow-1 min-w-0">
                  <div className="cal-date-box">
                    <span style={{ fontSize: '0.68rem', fontWeight: 700 }}>{DAYS_SHORT[selectedDateObj.getDay()]}</span>
                    <span style={{ fontSize: '1.15rem', fontWeight: 800, lineHeight: 1.05 }}>{String(selectedDateObj.getDate()).padStart(2, '0')}</span>
                  </div>

                  <div className="flex-grow-1 min-w-0">
                    <div className="fw-bold mb-2" style={{ fontSize: '0.95rem' }}>
                      Event Details for {selectedDateObj.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                    </div>

                    {selectedDayEvents.length === 0 ? (
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <span className="small text-muted-ayuob">No events scheduled for this day.</span>
                        <a href={`/calendar/new?date=${selectedDay}`} className="btn btn-accent btn-sm rounded-3 text-decoration-none">
                          <i className="bi bi-plus-lg me-1" />Add Event
                        </a>
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {selectedDayEvents.map((ev) => {
                          const st = eventStyle(ev.type);
                          const isCurrent = activeDetailEvent?.id === ev.id;
                          return (
                            <div
                              key={ev.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => setSelectedEventId(ev.id)}
                              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedEventId(ev.id); }}
                              className={`d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded-3 ${isCurrent ? 'bg-body-tertiary border border-ayuob' : ''}`}
                            >
                              <div className="d-flex align-items-center gap-2 min-w-0">
                                <span className="notif-ico" style={{ background: st.bg, color: st.color }}>
                                  <i className={`bi ${st.icon}`} />
                                </span>
                                <div className="min-w-0">
                                  <div className="fw-semibold small text-truncate">{ev.title}</div>
                                  <div className="text-muted-ayuob" style={{ fontSize: '0.73rem' }}>
                                    {formatTimeRange(ev)}{ev.location ? ` · ${ev.location}` : ''}
                                  </div>
                                </div>
                              </div>
                              <span className="badge rounded-pill fw-semibold" style={{ background: st.bg, color: st.color, fontSize: '0.68rem' }}>
                                {ev.type}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {activeDetailEvent && (
                  <div className="d-flex flex-column gap-2" style={{ minWidth: 152 }}>
                    <button
                      type="button"
                      className="btn btn-primary-ayuob btn-sm rounded-3 fw-semibold"
                      onClick={() => setDetailEvent(activeDetailEvent)}
                    >
                      <i className="bi bi-eye me-1" />View Details
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm rounded-3 fw-semibold"
                      onClick={() => {
                        downloadSingleEventIcs(activeDetailEvent);
                        toast.success('Event .ics downloaded', 'Open it on your phone to add with alarm reminder.');
                      }}
                    >
                      <i className="bi bi-phone-vibrate me-1" />Add to Phone
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm rounded-3 fw-semibold"
                      onClick={() => openEdit(activeDetailEvent)}
                    >
                      <i className="bi bi-pencil me-1" />Edit Event
                    </button>
                    <ConfirmDialog
                      title="Delete event?"
                      message={`Remove “${activeDetailEvent.title}”?`}
                      danger
                      onConfirm={async () => {
                        await api.del(`/api/calendar/${activeDetailEvent.id}`);
                        setSelectedEventId(null);
                        await reloadEvents();
                      }}
                      trigger={(open) => (
                        <button type="button" className="btn btn-outline-danger btn-sm rounded-3 fw-semibold" onClick={open}>
                          <i className="bi bi-trash me-1" />Delete
                        </button>
                      )}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Sidebar Column */}
          <div className="col-12 col-xl-3">
            {/* Upcoming Events */}
            <div className="dash-card mb-3">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title"><i className="bi bi-calendar3 text-primary" />Upcoming Events</h3>
                <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setView('agenda')}>
                  View all →
                </button>
              </div>
              {upcomingApi.loading ? (
                <LoadingSkeleton rows={4} />
              ) : upcomingApi.error ? (
                <div className="small text-danger py-2">
                  <div className="mb-2">{upcomingApi.error}</div>
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => void upcomingApi.reload()}>Retry</button>
                </div>
              ) : upcomingList.length === 0 ? (
                <EmptyState icon="bi-calendar" title="No upcoming events" message="Your upcoming schedule is clear." />
              ) : (
                upcomingList.map((ev) => {
                  const d = new Date(ev.start_at);
                  const st = eventStyle(ev.type);
                  return (
                    <button
                      type="button"
                      key={ev.id}
                      className="event-row w-100 text-start bg-transparent border-0"
                      onClick={() => {
                        setSelectedDay(localDateKey(d));
                        setSelectedEventId(ev.id);
                      }}
                    >
                      <span className="event-date">
                        <span className="day">{String(d.getDate()).padStart(2, '0')}</span>
                        <span className="month">{MONTHS[d.getMonth()]}</span>
                      </span>
                      <span className="min-w-0 flex-grow-1">
                        <span className="event-title d-flex align-items-center gap-1 text-truncate">
                          <span className="status-dot" style={{ background: st.dot }} />
                          <span className="text-truncate">{ev.title}</span>
                        </span>
                        <span className="event-meta d-block">{formatTimeRange(ev)}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Quick Actions */}
            <div className="dash-card mb-3">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title"><i className="bi bi-lightning-charge-fill text-warning" />Quick Actions</h3>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <a href="/calendar/new" className="cal-quick-tile text-decoration-none">
                    <i className="bi bi-calendar-plus text-primary fs-5" />
                    <span>Add Event</span>
                  </a>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" onClick={() => setPhoneSyncOpen(true)}>
                    <i className="bi bi-phone-vibrate-fill text-success fs-5" />
                    <span>Phone Sync</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" onClick={() => void handleQuickDownloadTemplate()}>
                    <i className="bi bi-file-earmark-excel-fill text-purple fs-5" />
                    <span>Get Template</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" onClick={goToToday}>
                    <i className="bi bi-send-fill text-primary fs-5" />
                    <span>Go to Today</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Calendar Stats */}
            <div className="dash-card">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title"><i className="bi bi-bar-chart-fill text-primary" />Calendar Stats</h3>
                <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                  This Month
                </span>
              </div>
              <div className="d-flex align-items-center gap-3">
                <div style={{ width: 112, flexShrink: 0 }}>
                  <DoughnutChart
                    labels={['Events', 'Tasks', 'Meetings', 'Others']}
                    values={[
                      Math.max(0, metrics.totalMonth),
                      Math.max(0, metrics.monthTasks),
                      Math.max(0, metrics.meetings),
                      Math.max(0, metrics.otherEvents) || (metrics.totalMonth === 0 && metrics.monthTasks === 0 ? 1 : 0),
                    ]}
                    colors={['#2563eb', '#22c55e', '#7c3aed', '#f59e0b']}
                    showLegend={false}
                    cutout="74%"
                    borderRadius={6}
                    centerLabel={`${metrics.busyPct}%`}
                    centerSub="Busy"
                    height={112}
                  />
                </div>
                <div className="flex-grow-1 small" style={{ fontSize: '0.76rem' }}>
                  <div className="d-flex justify-content-between py-1">
                    <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#2563eb' }} />Events</span>
                    <strong>{metrics.totalMonth}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#22c55e' }} />Tasks</span>
                    <strong>{metrics.monthTasks}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#7c3aed' }} />Meetings</span>
                    <strong>{metrics.meetings}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="d-inline-flex align-items-center gap-2"><span className="status-dot" style={{ background: '#f59e0b' }} />Others</span>
                    <strong>{metrics.otherEvents}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* View Event Details Modal */}
        <Modal open={detailEvent !== null} onClose={() => setDetailEvent(null)} title={detailEvent?.title ?? 'Event Details'}>
          {detailEvent && (
            <div>
              <div className="d-flex flex-wrap gap-2 mb-3">
                <span className="badge rounded-pill" style={{ background: eventStyle(detailEvent.type).bg, color: eventStyle(detailEvent.type).color }}>
                  {detailEvent.type}
                </span>
                {detailEvent.all_day && <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob">All Day</span>}
              </div>
              <div className="small mb-2">
                <strong>When:</strong> {new Date(detailEvent.start_at).toLocaleString()}
                {detailEvent.end_at ? ` – ${new Date(detailEvent.end_at).toLocaleString()}` : ''}
              </div>
              {detailEvent.location && (
                <div className="small mb-2"><strong>Location:</strong> {detailEvent.location}</div>
              )}
              {detailEvent.description && (
                <div className="small text-muted-ayuob mt-3 p-3 rounded-3 bg-body-tertiary" style={{ whiteSpace: 'pre-wrap' }}>
                  {detailEvent.description}
                </div>
              )}
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-4">
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm rounded-pill px-3 fw-semibold"
                    onClick={() => {
                      downloadSingleEventIcs(detailEvent);
                      toast.success('Event .ics file downloaded', 'Tap it on iPhone or Android to save with reminder.');
                    }}
                  >
                    <i className="bi bi-phone-vibrate me-1" />
                    Add to Phone (.ics)
                  </button>
                  <a
                    href={buildGoogleCalendarEventUrl(detailEvent)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="btn btn-outline-secondary btn-sm rounded-pill px-3 fw-semibold text-decoration-none"
                  >
                    <i className="bi bi-google me-1" />
                    Google Calendar
                  </a>
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setDetailEvent(null)}>Close</button>
                  <button type="button" className="btn btn-primary-ayuob btn-sm" onClick={() => { const ev = detailEvent; setDetailEvent(null); openEdit(ev); }}>
                    Edit Event
                  </button>
                </div>
              </div>
            </div>
          )}
        </Modal>

        <PhoneCalendarSyncModal open={phoneSyncOpen} onClose={() => setPhoneSyncOpen(false)} />

        {/* Create / Edit Event Modal */}
        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit event' : 'New event'} size="lg">
          {form && (
            <form onSubmit={save} noValidate>
              {error && <div className="alert alert-danger small">{error}</div>}
              <div className="row g-3">
                <div className="col-md-8">
                  <label className="form-label small fw-semibold">Title</label>
                  <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Type</label>
                  <select className="form-select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CalendarEventType })}>
                    {eventTypes.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Starts</label>
                  <input type="datetime-local" className="form-control" value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Ends</label>
                  <input type="datetime-local" className="form-control" value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Location</label>
                  <input className="form-control" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Project</label>
                  <select className="form-select" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                    <option value="">None</option>
                    {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Task</label>
                  <select className="form-select" value={form.task_id} onChange={(e) => setForm({ ...form, task_id: e.target.value })}>
                    <option value="">None</option>
                    {tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Description</label>
                  <textarea className="form-control" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="col-12 form-check ms-2">
                  <input className="form-check-input" type="checkbox" id="all-day" checked={form.all_day} onChange={(e) => setForm({ ...form, all_day: e.target.checked })} />
                  <label className="form-check-label small" htmlFor="all-day">All-day event</label>
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 mt-4">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save event'}</button>
              </div>
            </form>
          )}
        </Modal>
    </AppShell>
  );
}
