import { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Note, NoteCategory, Project, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

const categories: NoteCategory[] = ['Personal', 'Technical', 'Academic', 'Research', 'Business', 'Meeting', 'Ideas'];
interface FormState { id?: string; title: string; content: string; category: NoteCategory; tags: string; pinned: boolean; archived: boolean; project_id: string; task_id: string }
const empty: FormState = { title: '', content: '', category: 'Personal', tags: '', pinned: false, archived: false, project_id: '', task_id: '' };

function renderMarkdown(content: string): string {
  return DOMPurify.sanitize(String(marked.parse(content || '', { async: false })));
}

export default function NotesPage() {
  const notes = useApiList<Note>('/api/notes', { page_size: 300, sort: 'updated_at', dir: 'desc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setForm({ ...empty });
  }, []);

  const visible = useMemo(() => notes.items.filter((n) => {
    const q = search.trim().toLowerCase();
    return (!q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || (n.tags ?? []).some((t) => t.toLowerCase().includes(q)))
      && (!category || n.category === category)
      && (showArchived || !n.archived);
  }).sort((a, b) => Number(b.pinned) - Number(a.pinned)), [notes.items, search, category, showArchived]);

  function openEdit(note: Note) {
    setForm({ id: note.id, title: note.title, content: note.content, category: note.category, tags: (note.tags ?? []).join(', '), pinned: note.pinned, archived: note.archived, project_id: note.project_id ?? '', task_id: note.task_id ?? '' });
    setPreview(false); setError(null);
  }

  function insert(before: string, after = '') {
    if (!form) return;
    setForm({ ...form, content: `${form.content}${before}${after}` });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!form || !form.title.trim()) { setError('A title is required.'); return; }
    try {
      setBusy(true);
      const payload = {
        title: form.title.trim(), content: form.content, category: form.category,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        pinned: form.pinned, archived: form.archived,
        project_id: form.project_id || null, task_id: form.task_id || null,
      };
      if (form.id) await api.patch(`/api/notes/${form.id}`, payload);
      else await api.post('/api/notes', payload);
      toast.success(form.id ? 'Note saved' : 'Note created'); setForm(null); await notes.reload();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save note'); }
    finally { setBusy(false); }
  }

  async function togglePin(n: Note) {
    try { await api.patch(`/api/notes/${n.id}`, { pinned: !n.pinned }); await notes.reload(); }
    catch (err) { toast.error('Could not pin note', err instanceof Error ? err.message : undefined); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="Notes" subtitle="Your personal knowledge base" breadcrumbs={['Notes']}
        actions={<button className="btn btn-accent btn-sm" onClick={() => { setForm({ ...empty }); setPreview(false); }}><i className="bi bi-plus-lg me-1" />New note</button>}>
        <div className="card-ayuob p-3 mb-3 d-flex flex-wrap gap-2 align-items-center">
          <input type="search" className="form-control form-control-sm" style={{ maxWidth: 320 }} placeholder="Search notes…" aria-label="Search notes" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="form-select form-select-sm" style={{ maxWidth: 200 }} aria-label="Filter notes by category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
          <div className="form-check form-switch ms-auto"><input className="form-check-input" type="checkbox" id="show-archived" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /><label className="form-check-label small" htmlFor="show-archived">Show archived</label></div>
        </div>

        <ErrorBanner error={notes.error} onRetry={() => void notes.reload()} />
        {notes.loading ? <LoadingSkeleton cards={6} /> : visible.length === 0 ? (
          <EmptyState icon="bi-sticky" title={notes.items.length === 0 ? 'No notes yet' : 'No matching notes'} message="Capture ideas, technical snippets and research notes." action={notes.items.length === 0 ? <button className="btn btn-accent" onClick={() => setForm({ ...empty })}>Create note</button> : undefined} />
        ) : (
          <div className="row g-3">{visible.map((n) => (
            <div className="col-12 col-md-6 col-xl-4" key={n.id}><div className="card-ayuob h-100 d-flex flex-column">
              <div className="card-body d-flex flex-column flex-grow-1">
                <div className="d-flex justify-content-between align-items-start">
                  <button className="btn btn-link p-0 text-start fw-semibold text-decoration-none" onClick={() => openEdit(n)}>{n.title}</button>
                  <button className="btn btn-sm border-0" aria-label={n.pinned ? 'Unpin note' : 'Pin note'} onClick={() => void togglePin(n)}><i className={`bi ${n.pinned ? 'bi-pin-angle-fill text-accent' : 'bi-pin-angle text-muted-ayuob'}`} /></button>
                </div>
                <div className="small text-muted-ayuob mt-1">{n.category} · {new Date(n.updated_at).toLocaleDateString()}{n.archived ? ' · archived' : ''}</div>
                <div className="small mt-3 text-muted-ayuob" style={{ display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden', whiteSpace: 'pre-wrap' }}>{n.content || 'Empty note.'}</div>
                <div className="d-flex flex-wrap gap-1 mt-auto pt-3">{(n.tags ?? []).slice(0, 5).map((t) => <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" key={t}>#{t}</span>)}</div>
                <div className="d-flex gap-1 mt-3">
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => openEdit(n)}>Edit</button>
                  <ConfirmDialog title="Delete note?" message={`Remove “${n.title}”?`} danger onConfirm={async () => { await api.del(`/api/notes/${n.id}`); await notes.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger" onClick={open}>Delete</button>} />
                </div>
              </div>
            </div></div>
          ))}</div>
        )}

        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit note' : 'New note'} size="xl">
          {form && <form onSubmit={save} noValidate>
            {error && <div className="alert alert-danger small">{error}</div>}
            <div className="row g-3">
              <div className="col-md-8"><label className="form-label small fw-semibold">Title</label><input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Category</label><select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as NoteCategory })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Tags</label><input className="form-control" placeholder="ai, research, idea" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Project</label><select className="form-select" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">None</option>{projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Task</label><select className="form-select" value={form.task_id} onChange={(e) => setForm({ ...form, task_id: e.target.value })}><option value="">None</option>{tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
              <div className="col-12">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="form-label small fw-semibold mb-0">Content <span className="fw-normal text-muted-ayuob">· Markdown supported</span></label>
                  <div className="btn-group btn-group-sm">
                    <button type="button" className={`btn ${!preview ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setPreview(false)}>Write</button>
                    <button type="button" className={`btn ${preview ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => setPreview(true)}>Preview</button>
                  </div>
                </div>
                {!preview ? (
                  <>
                    <div className="btn-toolbar mb-1 gap-1">
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('# ', '')}>Heading</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('**', '**')}>Bold</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('*', '*')}>Italic</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('- ', '')}>List</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('`', '`')}>Code</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('\n```\n', '\n```\n')}>Code block</button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => insert('[', '](https://)')}>Link</button>
                    </div>
                    <textarea className="form-control" rows={14} style={{ fontFamily: 'monospace', fontSize: '0.85rem' }} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
                  </>
                ) : <div className="markdown-preview" dangerouslySetInnerHTML={{ __html: renderMarkdown(form.content) }} />}
              </div>
              <div className="col-md-6 form-check"><input className="form-check-input" type="checkbox" id="note-pin" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /><label className="form-check-label small" htmlFor="note-pin">Pin this note</label></div>
              <div className="col-md-6 form-check"><input className="form-check-input" type="checkbox" id="note-archive" checked={form.archived} onChange={(e) => setForm({ ...form, archived: e.target.checked })} /><label className="form-check-label small" htmlFor="note-archive">Archive this note</label></div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button><button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save note'}</button></div>
          </form>}
        </Modal>
      </AppShell>
    </ProtectedRoute>
  );
}
