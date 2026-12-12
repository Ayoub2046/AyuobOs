import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { CalendarEvent, Project, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { z } from 'zod';

const eventTypes = ['Personal', 'Academic', 'Business', 'Project deadline', 'Meeting', 'Learning', 'Research'] as const;
const formSchema = z.object({ title: z.string().trim().min(1), type: z.enum(eventTypes), start_at: z.string().min(1), end_at: z.string().optional(), all_day: z.boolean(), description: z.string().optional(), location: z.string().optional(), project_id: z.string().optional(), task_id: z.string().optional() });

type FormState = { id?: string; title: string; type: typeof eventTypes[number]; start_at: string; end_at: string; all_day: boolean; description: string; location: string; project_id: string; task_id: string };
const emptyForm: FormState = { title: '', type: 'Personal', start_at: '', end_at: '', all_day: false, description: '', location: '', project_id: '', task_id: '' };

function localInput(iso: string) { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }

export default function CalendarPage() {
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [cursor, setCursor] = useState(new Date());
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const from = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1).toISOString();
  const to = new Date(cursor.getFullYear(), cursor.getMonth() + 2, 1).toISOString();
  const events = useApiList<CalendarEvent>('/api/calendar', { from, to, page_size: 300 });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200 });

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const e of events.items) {
      const day = new Date(e.start_at).toISOString().slice(0, 10);
      (map[day] ??= []).push(e);
    }
    return map;
  }, [events.items]);

  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [cursor]);

  const weekStart = useMemo(() => { const d = new Date(cursor); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0); return d; }, [cursor]);
  const listed = useMemo(() => {
    if (view === 'day') return byDate[cursor.toISOString().slice(0, 10)] ?? [];
    const end = new Date(weekStart); end.setDate(end.getDate() + 7);
    return events.items.filter((e) => new Date(e.start_at) >= weekStart && new Date(e.start_at) < end);
  }, [view, cursor, weekStart, byDate, events.items]);

  function openNew(date?: Date) {
    const d = date ?? cursor;
    setForm({ ...emptyForm, start_at: localInput(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0).toISOString()) });
  }
  function openEdit(e: CalendarEvent) {
    setForm({ id: e.id, title: e.title, type: e.type, start_at: localInput(e.start_at), end_at: e.end_at ? localInput(e.end_at) : '', all_day: e.all_day, description: e.description ?? '', location: e.location ?? '', project_id: e.project_id ?? '', task_id: e.task_id ?? '' });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!form) return;
    const parsed = formSchema.safeParse(form);
    if (!parsed.success) { setError('Title and start time are required.'); return; }
    try {
      setBusy(true);
      const payload = {
        title: form.title.trim(), type: form.type,
        start_at: new Date(form.start_at).toISOString(),
        end_at: form.end_at ? new Date(form.end_at).toISOString() : null,
        all_day: form.all_day, description: form.description || null, location: form.location || null,
        project_id: form.project_id || null, task_id: form.task_id || null,
      };
      if (form.id) await api.patch(`/api/calendar/${form.id}`, payload);
      else await api.post('/api/calendar', payload);
      toast.success(form.id ? 'Event updated' : 'Event created');
      setForm(null); await events.reload();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save event'); }
    finally { setBusy(false); }
  }

  function shift(delta: number) {
    const d = new Date(cursor);
    if (view === 'month') d.setMonth(d.getMonth() + delta);
    else d.setDate(d.getDate() + delta * (view === 'week' ? 7 : 1));
    setCursor(d);
  }

  return (
    <ProtectedRoute>
      <AppShell title="Calendar" subtitle="Schedule your days, weeks and months" breadcrumbs={['Calendar']}
        actions={<button className="btn btn-accent btn-sm" onClick={() => openNew()}><i className="bi bi-plus-lg me-1" />New event</button>}>
        <div className="card-ayuob p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="d-flex align-items-center gap-2">
            <button className="btn btn-outline-secondary btn-sm" onClick={() => shift(-1)} aria-label="Previous"><i className="bi bi-chevron-left" /></button>
            <strong>{cursor.toLocaleDateString(undefined, view === 'month' ? { month: 'long', year: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
            <button className="btn btn-outline-secondary btn-sm" onClick={() => shift(1)} aria-label="Next"><i className="bi bi-chevron-right" /></button>
            <button className="btn btn-outline-secondary btn-sm" onClick={() => setCursor(new Date())}>Today</button>
          </div>
          <div className="btn-group btn-group-sm" role="group" aria-label="Calendar view">{(['month', 'week', 'day'] as const).map((v) => <button key={v} className={`btn text-capitalize ${view === v ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setView(v)}>{v}</button>)}</div>
        </div>

        <ErrorBanner error={events.error} onRetry={() => void events.reload()} />
        {events.loading ? <LoadingSkeleton rows={8} /> : view === 'month' ? (
          <div className="card-ayuob p-2">
            <div className="calendar-grid mb-1">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="small text-muted-ayuob text-center fw-semibold py-1">{d}</div>)}</div>
            <div className="calendar-grid">
              {monthCells.map((d) => {
                const key = d.toISOString().slice(0, 10);
                const dayEvents = byDate[key] ?? [];
                const muted = d.getMonth() !== cursor.getMonth();
                return (
                  <div key={key} className={`calendar-cell ${muted ? 'muted' : ''} ${key === new Date().toISOString().slice(0, 10) ? 'today' : ''}`} onDoubleClick={() => openNew(d)}>
                    <div className="calendar-day-num d-flex justify-content-between"><span>{d.getDate()}</span><button className="btn btn-sm border-0 p-0" aria-label={`Add event on ${key}`} onClick={() => openNew(d)}><i className="bi bi-plus small" /></button></div>
                    {dayEvents.slice(0, 3).map((e) => <button key={e.id} className="calendar-event-chip w-100 border-0 text-start" title={e.title} onClick={() => openEdit(e)}>{new Date(e.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {e.title}</button>)}
                    {dayEvents.length > 3 && <button className="btn btn-link btn-sm p-0" onClick={() => { setView('day'); setCursor(d); }}>+{dayEvents.length - 3} more</button>}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="card-ayuob"><div className="card-header">{view === 'day' ? 'Schedule for' : 'Week of'} {cursor.toLocaleDateString()}</div><div className="card-body">
            {listed.length === 0 ? <EmptyState icon="bi-calendar" title="No events in this view" message="Create an event or navigate to another date." action={<button className="btn btn-accent btn-sm" onClick={() => openNew()}>New event</button>} /> : (
              <div className="list-group list-group-flush">
                {listed.sort((a, b) => a.start_at.localeCompare(b.start_at)).map((e) => (
                  <div key={e.id} className="list-group-item d-flex justify-content-between align-items-center px-0 border-ayuob">
                    <div><span className="fw-semibold small">{e.title}</span><div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>{new Date(e.start_at).toLocaleString()} · {e.type}{e.location ? ` · ${e.location}` : ''}</div></div>
                    <div className="d-flex gap-1"><button className="btn btn-sm btn-outline-secondary" onClick={() => openEdit(e)}><i className="bi bi-pencil" /></button>
                      <ConfirmDialog title="Delete event?" message={`Remove “${e.title}”?`} danger onConfirm={async () => { await api.del(`/api/calendar/${e.id}`); await events.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger" onClick={open}><i className="bi bi-trash" /></button>} /></div>
                  </div>
                ))}
              </div>
            )}
          </div></div>
        )}

        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit event' : 'New event'} size="lg">
          {form && <form onSubmit={save} noValidate>
            {error && <div className="alert alert-danger small">{error}</div>}
            <div className="row g-3">
              <div className="col-md-8"><label className="form-label small fw-semibold">Title</label><input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Type</label><select className="form-select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as FormState['type'] })}>{eventTypes.map((t) => <option key={t}>{t}</option>)}</select></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Starts</label><input type="datetime-local" className="form-control" value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} /></div>
              <div className="col-md-6"><label className="form-label small fw-semibold">Ends</label><input type="datetime-local" className="form-control" value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Location</label><input className="form-control" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Project</label><select className="form-select" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">None</option>{projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Task</label><select className="form-select" value={form.task_id} onChange={(e) => setForm({ ...form, task_id: e.target.value })}><option value="">None</option>{tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
              <div className="col-12"><label className="form-label small fw-semibold">Description</label><textarea className="form-control" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="col-12 form-check"><input className="form-check-input" type="checkbox" id="all-day" checked={form.all_day} onChange={(e) => setForm({ ...form, all_day: e.target.checked })} /><label className="form-check-label small" htmlFor="all-day">All-day event</label></div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button><button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save event'}</button></div>
          </form>}
        </Modal>
      </AppShell>
    </ProtectedRoute>
  );
}
