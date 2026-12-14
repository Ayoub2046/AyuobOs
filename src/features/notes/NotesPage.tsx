import { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { bulkDeleteItems } from '../../services/bulkDelete';
import type { Note, NoteCategory, Project, Task } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import UserAvatar from '../../components/ui/UserAvatar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';

const categories: NoteCategory[] = ['Research', 'Academic', 'Technical', 'Business', 'Ideas', 'Meeting', 'Personal'];

interface FormState {
  id?: string;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string;
  pinned: boolean;
  archived: boolean;
  project_id: string;
  task_id: string;
}

const empty: FormState = {
  title: '',
  content: '',
  category: 'Personal',
  tags: '',
  pinned: false,
  archived: false,
  project_id: '',
  task_id: '',
};

function renderMarkdown(content: string): string {
  return DOMPurify.sanitize(String(marked.parse(content || '', { async: false })));
}

function estimateMinutes(text: string): number {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function formatTotalReadTime(notes: Note[]): string {
  const totalMins = notes.reduce((sum, n) => sum + estimateMinutes(n.content), 0);
  if (totalMins < 60) return `${totalMins}m`;
  return `${Math.round((totalMins / 60) * 10) / 10}h`;
}

function extractKeyPoints(content: string): string[] {
  return (content || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*+]\s+/.test(line))
    .map((line) => line.replace(/^[-*+]\s+/, '').replace(/[*_`]/g, '').trim())
    .filter(Boolean)
    .slice(0, 4);
}

function categoryStyle(cat: NoteCategory): { icon: string; bg: string; color: string; dot: string; banner: string } {
  switch (cat) {
    case 'Research':
      return { icon: 'bi-code-slash', bg: '#2563eb', color: '#fff', dot: '#22c55e', banner: 'linear-gradient(115deg, #0b2d39 0%, #0e5a74 55%, #1d4ed8 100%)' };
    case 'Academic':
      return { icon: 'bi-mortarboard-fill', bg: '#ede9fe', color: '#7c3aed', dot: '#7c3aed', banner: 'linear-gradient(115deg, #1e1b4b 0%, #4338ca 60%, #7c3aed 100%)' };
    case 'Technical':
      return { icon: 'bi-terminal-fill', bg: '#e0edff', color: '#2563eb', dot: '#2563eb', banner: 'linear-gradient(115deg, #071933 0%, #0d3b66 58%, #0284c7 100%)' };
    case 'Business':
      return { icon: 'bi-briefcase-fill', bg: '#dcfce7', color: '#15803d', dot: '#16a34a', banner: 'linear-gradient(115deg, #072e1b 0%, #0f4c3a 58%, #0c2444 100%)' };
    case 'Ideas':
      return { icon: 'bi-lightbulb-fill', bg: '#fef3c7', color: '#d97706', dot: '#f59e0b', banner: 'linear-gradient(115deg, #3b1f05 0%, #92400e 58%, #0c2444 100%)' };
    case 'Meeting':
      return { icon: 'bi-people-fill', bg: '#e0f2fe', color: '#0369a1', dot: '#0ea5e9', banner: 'linear-gradient(115deg, #0c2444 0%, #1d4ed8 60%, #0284c7 100%)' };
    default:
      return { icon: 'bi-journal-bookmark-fill', bg: '#f1f5f9', color: '#475569', dot: '#a855f7', banner: 'linear-gradient(115deg, #0f172a 0%, #1e293b 58%, #334155 100%)' };
  }
}

function tagPillStyle(idx: number): { bg: string; color: string } {
  const palette = [
    { bg: 'rgba(37, 99, 235, 0.12)', color: '#1d4ed8' },
    { bg: 'rgba(124, 58, 237, 0.12)', color: '#6d28d9' },
    { bg: 'rgba(20, 184, 166, 0.14)', color: '#0f766e' },
    { bg: 'rgba(34, 197, 94, 0.14)', color: '#15803d' },
    { bg: 'rgba(245, 158, 11, 0.15)', color: '#b45309' },
  ];
  return palette[idx % palette.length];
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1d ago' : `${days}d ago`;
}

function extractNoteYouTubeId(content: string | null | undefined): string | null {
  if (!content) return null;
  const match = content.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export default function NotesPage() {
  return (
    <ProtectedRoute>
      <NotesPageContent />
    </ProtectedRoute>
  );
}

function NotesPageContent() {
  const { profile } = useAuth();
  const notes = useApiList<Note>('/api/notes', { page_size: 300, sort: 'updated_at', dir: 'desc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200 });

  const [scope, setScope] = useState<'all' | 'favorites' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'oldest' | 'title'>('latest');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNoteVideo, setShowNoteVideo] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setForm({ ...empty });
    const noteParam = params.get('note');
    if (noteParam) setSelectedId(noteParam);
  }, []);

  useEffect(() => {
    setShowNoteVideo(false);
  }, [selectedId]);

  const counts = useMemo(() => {
    const active = notes.items.filter((n) => !n.archived);
    const favorites = active.filter((n) => n.pinned);
    const archived = notes.items.filter((n) => n.archived);
    const usedCats = new Set(active.map((n) => n.category)).size;
    return {
      total: active.length,
      favorites: favorites.length,
      archived: archived.length,
      categories: usedCats,
      readTime: formatTotalReadTime(active),
    };
  }, [notes.items]);

  const visible = useMemo(() => {
    const filtered = notes.items.filter((n) => {
      if (scope === 'archived' && !n.archived) return false;
      if (scope !== 'archived' && n.archived) return false;
      if (scope === 'favorites' && !n.pinned) return false;
      if (category && n.category !== category) return false;
      if (activeTag && !(n.tags ?? []).includes(activeTag)) return false;
      const q = search.trim().toLowerCase();
      return !q
        || n.title.toLowerCase().includes(q)
        || n.content.toLowerCase().includes(q)
        || (n.tags ?? []).some((t) => t.toLowerCase().includes(q));
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'oldest') return a.updated_at.localeCompare(b.updated_at);
      if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [notes.items, scope, category, activeTag, search, sortBy]);

  const selectedNote = useMemo(
    () => visible.find((n) => n.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

  const visibleIds = useMemo(() => visible.map((n) => n.id), [visible]);
  const selection = useMultiSelect(visibleIds);
  const [bulkBusy, setBulkBusy] = useState(false);

  async function deleteSelectedNotes() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await bulkDeleteItems('notes', selection.selectedIds);
      if (selectedId && selection.selectedSet.has(selectedId)) setSelectedId(null);
      selection.clear();
      toast.success(
        `Moved ${res.deleted} note${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await notes.reload();
    } catch (err) {
      toast.error('Could not delete selected notes', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of categories) map[c] = 0;
    for (const n of notes.items.filter((x) => !x.archived)) {
      map[n.category] = (map[n.category] ?? 0) + 1;
    }
    return categories.map((c) => ({ name: c, count: map[c] ?? 0 }));
  }, [notes.items]);

  const allTags = useMemo(() => {
    const freq: Record<string, number> = {};
    for (const n of notes.items.filter((x) => !x.archived)) {
      for (const t of n.tags ?? []) {
        freq[t] = (freq[t] ?? 0) + 1;
      }
    }
    return Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [notes.items]);

  const projectNames = useMemo(() => Object.fromEntries(projects.items.map((p) => [p.id, p.name])), [projects.items]);
  const taskNames = useMemo(() => Object.fromEntries(tasks.items.map((t) => [t.id, t.title])), [tasks.items]);

  function openEdit(note: Note) {
    setForm({
      id: note.id,
      title: note.title,
      content: note.content,
      category: note.category,
      tags: (note.tags ?? []).join(', '),
      pinned: note.pinned,
      archived: note.archived,
      project_id: note.project_id ?? '',
      task_id: note.task_id ?? '',
    });
    setPreview(false);
    setError(null);
  }

  function insert(before: string, after = '') {
    if (!form) return;
    setForm({ ...form, content: `${form.content}${before}${after}` });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form || !form.title.trim()) { setError('A title is required.'); return; }
    try {
      setBusy(true);
      const payload = {
        title: form.title.trim(),
        content: form.content,
        category: form.category,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
        pinned: form.pinned,
        archived: form.archived,
        project_id: form.project_id || null,
        task_id: form.task_id || null,
      };
      if (form.id) {
        await api.patch(`/api/notes/${form.id}`, payload);
        setSelectedId(form.id);
      } else {
        const created = await api.post<Note>('/api/notes', payload);
        if (created?.id) setSelectedId(created.id);
      }
      toast.success(form.id ? 'Note saved' : 'Note created');
      setForm(null);
      await notes.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save note');
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(n: Note) {
    try {
      await api.patch(`/api/notes/${n.id}`, { pinned: !n.pinned });
      toast.success(n.pinned ? 'Removed from favorites' : 'Added to favorites');
      await notes.reload();
    } catch (err) {
      toast.error('Could not update favorite', err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleArchive(n: Note) {
    try {
      await api.patch(`/api/notes/${n.id}`, { archived: !n.archived });
      toast.success(n.archived ? 'Note restored' : 'Note archived');
      await notes.reload();
    } catch (err) {
      toast.error('Could not archive note', err instanceof Error ? err.message : undefined);
    }
  }

  const keyPoints = useMemo(() => (selectedNote ? extractKeyPoints(selectedNote.content) : []), [selectedNote]);
  const selectedStyle = selectedNote ? categoryStyle(selectedNote.category) : null;

  return (
    <AppShell title="Notes & Knowledge Base" subtitle="Capture your ideas, organize your knowledge, and never lose important information." breadcrumbs={['Notes']} hideHeader>
        {/* Top Hero Header + 4 Stat Mini-Cards */}
        <div className="row g-3 align-items-center mb-4">
          <div className="col-12 col-xl-6">
            <div className="d-flex align-items-center gap-3">
              <span
                className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: 64, height: 64, background: 'linear-gradient(135deg, #e7fcd2, #d4f7dc)', color: '#0c2444', fontSize: '1.9rem', boxShadow: '0 6px 18px rgba(132, 230, 31, 0.2)' }}
              >
                <i className="bi bi-journal-richtext" />
              </span>
              <div>
                <h1 className="page-title fw-bold">Notes &amp; Knowledge Base</h1>
                <p className="page-subtitle mb-0">
                  Capture your ideas, organize your knowledge, and never lose important information.
                </p>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-6">
            <div className="row g-2">
              <div className="col-6 col-sm-3">
                <div className="note-stat-mini">
                  <i className="bi bi-file-earmark-text-fill fs-5 d-block mb-1" style={{ color: '#0c2444' }} />
                  <div className="fw-bold fs-4 lh-1">{notes.loading ? '…' : counts.total}</div>
                  <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.72rem' }}>Total Notes</div>
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="note-stat-mini">
                  <i className="bi bi-star-fill fs-5 d-block mb-1" style={{ color: '#84e61f' }} />
                  <div className="fw-bold fs-4 lh-1">{notes.loading ? '…' : counts.favorites}</div>
                  <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.72rem' }}>Favorites</div>
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="note-stat-mini">
                  <i className="bi bi-folder-fill fs-5 d-block mb-1" style={{ color: '#7c3aed' }} />
                  <div className="fw-bold fs-4 lh-1">{notes.loading ? '…' : counts.categories}</div>
                  <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.72rem' }}>Categories</div>
                </div>
              </div>
              <div className="col-6 col-sm-3">
                <div className="note-stat-mini">
                  <i className="bi bi-clock-fill fs-5 d-block mb-1" style={{ color: '#2563eb' }} />
                  <div className="fw-bold fs-4 lh-1">{notes.loading ? '…' : counts.readTime}</div>
                  <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.72rem' }}>Reading Time</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <ErrorBanner error={notes.error} onRetry={() => void notes.reload()} />

        {/* 3-Column Knowledge Base Workspace */}
        <div className="row g-3 align-items-start">
          {/* Left Column: Filter Tabs + Notes List */}
          <div className="col-12 col-lg-5 col-xl-4">
            <div className="dash-card">
              {/* Scope tabs */}
              <div className="d-flex flex-wrap gap-1 mb-3">
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill fw-semibold flex-grow-1 ${scope === 'all' ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`}
                  onClick={() => setScope('all')}
                >
                  <i className="bi bi-grid-fill me-1" />All ({counts.total})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill fw-semibold flex-grow-1 ${scope === 'favorites' ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`}
                  onClick={() => setScope('favorites')}
                >
                  <i className="bi bi-star-fill me-1" />Favorites ({counts.favorites})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill fw-semibold ${scope === 'archived' ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`}
                  onClick={() => setScope('archived')}
                >
                  <i className="bi bi-archive me-1" />({counts.archived})
                </button>
              </div>

              {/* Action + Sort row */}
              <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                <a
                  href="/notes/new"
                  className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold text-decoration-none"
                >
                  <i className="bi bi-plus-lg me-1" />New Note
                </a>
                <ImportButton
                  entity="notes"
                  size="sm"
                  label="Import"
                  className="rounded-pill px-3"
                  onImported={() => void notes.reload()}
                />
                <select
                  className="form-select form-select-sm w-auto rounded-pill ms-auto"
                  aria-label="Sort notes"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'latest' | 'oldest' | 'title')}
                >
                  <option value="latest">Latest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="title">Title A–Z</option>
                </select>
              </div>

              {/* Search box */}
              <div className="input-group input-group-sm mb-3">
                <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob"><i className="bi bi-search" /></span>
                <input
                  type="search"
                  className="form-control border-start-0"
                  placeholder="Search notes, tags, or content…"
                  aria-label="Search notes"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {(category || activeTag || search) && (
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => { setCategory(''); setActiveTag(''); setSearch(''); }}
                    title="Clear filters"
                  >
                    <i className="bi bi-x" />
                  </button>
                )}
              </div>

              {/* Notes List */}
              {notes.loading ? (
                <LoadingSkeleton rows={6} />
              ) : visible.length === 0 ? (
                <EmptyState
                  icon="bi-sticky"
                  title={notes.items.length === 0 ? 'No notes yet' : 'No matching notes'}
                  message="Capture ideas, technical docs, and research notes."
                  action={<a href="/notes/new" className="btn btn-accent btn-sm text-decoration-none">Create note</a>}
                />
              ) : (
                <>
                  <BulkSelectBar
                    totalVisible={visible.length}
                    selection={selection}
                    itemLabel="notes"
                    busy={bulkBusy}
                    onDeleteSelected={deleteSelectedNotes}
                    className="mb-2"
                  />
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: 650, overflowY: 'auto' }}>
                    {visible.map((n) => {
                      const st = categoryStyle(n.category);
                      const isActive = selectedNote?.id === n.id;
                      const isChecked = selection.isSelected(n.id);
                      const snippet = n.content.replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim();
                      return (
                        <div
                          key={n.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(n.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedId(n.id); }}
                          className={`note-list-item ${isActive ? 'active' : ''} ${isChecked ? 'selectable-card-selected' : ''}`}
                        >
                          <div className="d-flex align-items-start gap-2">
                            <input
                              type="checkbox"
                              className="form-check-input mt-2 flex-shrink-0"
                              checked={isChecked}
                              aria-label={`Select ${n.title}`}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => selection.toggle(n.id)}
                            />
                            <span
                              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: 38, height: 38, background: st.bg, color: st.color, fontSize: '1rem' }}
                            >
                              <i className={`bi ${st.icon}`} />
                            </span>
                          <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-start justify-content-between gap-1">
                              <div className="fw-bold small text-truncate">{n.title}</div>
                              <button
                                type="button"
                                className="btn btn-sm p-0 border-0 flex-shrink-0"
                                aria-label={n.pinned ? 'Unfavorite note' : 'Favorite note'}
                                onClick={(e) => { e.stopPropagation(); void togglePin(n); }}
                              >
                                <i className={`bi ${n.pinned ? 'bi-star-fill text-warning' : 'bi-star text-muted-ayuob'}`} style={{ fontSize: '0.8rem' }} />
                              </button>
                            </div>
                            <div className="text-muted-ayuob text-truncate mt-1" style={{ fontSize: '0.73rem' }}>
                              {snippet || 'Empty note…'}
                            </div>
                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-1 mt-2">
                              <div className="d-flex flex-wrap gap-1">
                                <span className="badge rounded-pill fw-semibold" style={{ background: 'rgba(34, 197, 94, 0.14)', color: '#15803d', fontSize: '0.62rem' }}>
                                  {n.category}
                                </span>
                                {(n.tags ?? []).slice(0, 1).map((tg) => (
                                  <span key={tg} className="badge rounded-pill bg-primary-subtle text-primary" style={{ fontSize: '0.62rem' }}>
                                    {tg}
                                  </span>
                                ))}
                              </div>
                              <span className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>
                                <i className="bi bi-clock me-1" />
                                {new Date(n.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Center Column: Active Note Reader */}
          <div className="col-12 col-lg-7 col-xl-5">
            <div className="dash-card">
              {!selectedNote || !selectedStyle ? (
                <EmptyState
                  icon="bi-journal-text"
                  title="Select or create a note"
                  message="Pick any note from the left panel to read its formatted Markdown content, tags, and key points."
                  action={<a href="/notes/new" className="btn btn-accent btn-sm text-decoration-none">Create New Note</a>}
                />
              ) : (
                <>
                  {/* Breadcrumb + Action bar */}
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom border-ayuob">
                    <div className="small text-muted-ayuob text-truncate" style={{ fontSize: '0.74rem' }}>
                      <i className="bi bi-house-door me-1" />Notes <i className="bi bi-chevron-right mx-1" style={{ fontSize: '0.62rem' }} />
                      <strong className="text-reset">{selectedNote.title}</strong>
                    </div>
                    <div className="d-flex align-items-center gap-1">
                      <button
                        type="button"
                        className="btn btn-sm rounded-pill px-3 fw-semibold"
                        style={selectedNote.pinned
                          ? { background: '#e6fbcc', color: '#14532d' }
                          : { background: 'var(--ayuob-soft)', color: 'var(--ayuob-muted)' }}
                        onClick={() => void togglePin(selectedNote)}
                      >
                        <i className={`bi ${selectedNote.pinned ? 'bi-star-fill text-warning' : 'bi-star'} me-1`} />
                        Favorite
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                        onClick={() => openEdit(selectedNote)}
                      >
                        <i className="bi bi-pencil me-1" />Edit
                      </button>
                      <ConfirmDialog
                        title="Delete note?"
                        message={`Remove “${selectedNote.title}”?`}
                        danger
                        onConfirm={async () => {
                          await api.del(`/api/notes/${selectedNote.id}`);
                          setSelectedId(null);
                          await notes.reload();
                        }}
                        trigger={(open) => (
                          <button type="button" className="btn btn-sm btn-outline-danger rounded-circle" aria-label="Delete note" onClick={open}>
                            <i className="bi bi-trash3" />
                          </button>
                        )}
                      />
                    </div>
                  </div>

                  {/* Note Header */}
                  <div className="d-flex align-items-start gap-3 mb-3">
                    <span
                      className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: 48, height: 48, background: selectedStyle.bg, color: selectedStyle.color, fontSize: '1.35rem' }}
                    >
                      <i className={`bi ${selectedStyle.icon}`} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="h5 fw-bold mb-1">{selectedNote.title}</h2>
                      <div className="d-flex flex-wrap gap-1 mb-2">
                        <span className="badge rounded-pill fw-semibold" style={{ background: 'rgba(34, 197, 94, 0.14)', color: '#15803d', fontSize: '0.68rem' }}>
                          {selectedNote.category}
                        </span>
                        {(selectedNote.tags ?? []).map((tg, idx) => {
                          const s = tagPillStyle(idx);
                          return (
                            <span key={tg} className="badge rounded-pill fw-semibold" style={{ background: s.bg, color: s.color, fontSize: '0.68rem' }}>
                              #{tg}
                            </span>
                          );
                        })}
                      </div>
                      <div className="d-flex flex-wrap gap-3 text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                        <span><i className="bi bi-calendar3 me-1" />Created: {new Date(selectedNote.created_at).toLocaleDateString()}</span>
                        <span><i className="bi bi-clock me-1" />Updated: {timeAgo(selectedNote.updated_at)}</span>
                        <span><i className="bi bi-book me-1" />{estimateMinutes(selectedNote.content)} min read</span>
                      </div>
                    </div>
                  </div>

                  {/* Matched YouTube Video Player when this note is synced from a video */}
                  {(() => {
                    const ytId = extractNoteYouTubeId(selectedNote.content);
                    if (!ytId) return null;
                    return (
                      <div className="mb-3 p-3 rounded-4" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                          <div className="d-flex align-items-center gap-2 small fw-bold">
                            <i className="bi bi-youtube text-danger" style={{ fontSize: '1.1rem' }} />
                            <span>Linked YouTube Lecture</span>
                          </div>
                          <div className="d-flex align-items-center gap-2">
                            <button
                              type="button"
                              className="proj-soft-lime-btn py-1"
                              onClick={() => setShowNoteVideo((v) => !v)}
                            >
                              <i className={`bi ${showNoteVideo ? 'bi-eye-slash' : 'bi-play-fill'}`} />
                              <span>{showNoteVideo ? 'Hide Player' : 'Watch Here'}</span>
                            </button>
                            <a href="/university?tab=video" className="btn btn-sm btn-outline-secondary rounded-pill py-0 px-2" style={{ fontSize: '0.72rem' }}>
                              Video Studio →
                            </a>
                          </div>
                        </div>
                        {showNoteVideo && (
                          <div className="yt-player-frame rounded-3 overflow-hidden mt-3">
                            <iframe
                              src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
                              title={selectedNote.title}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                              allowFullScreen
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Stylized Category Cover Banner */}
                  <div
                    className="rounded-4 p-4 mb-3 text-white position-relative overflow-hidden"
                    style={{ background: selectedStyle.banner, minHeight: 118 }}
                  >
                    <svg className="position-absolute end-0 top-0 h-100" viewBox="0 0 180 120" aria-hidden="true" style={{ opacity: 0.22 }}>
                      <circle cx="135" cy="40" r="56" fill="#97f827" />
                      <circle cx="95" cy="105" r="38" fill="#38bdf8" />
                    </svg>
                    <div className="position-relative" style={{ zIndex: 1 }}>
                      <span className="badge rounded-pill mb-2" style={{ background: 'rgba(151, 248, 39, 0.22)', color: '#c1ff72', fontSize: '0.66rem' }}>
                        {selectedNote.category} Knowledge Note
                      </span>
                      <div className="fw-bold" style={{ fontSize: '1.1rem', maxWidth: '85%' }}>{selectedNote.title}</div>
                      {(selectedNote.project_id || selectedNote.task_id) && (
                        <div className="mt-2 d-flex flex-wrap gap-2" style={{ fontSize: '0.72rem', opacity: 0.85 }}>
                          {selectedNote.project_id && projectNames[selectedNote.project_id] && (
                            <a href={`/projects/${selectedNote.project_id}`} className="text-white text-decoration-underline">
                              <i className="bi bi-folder2 me-1" />{projectNames[selectedNote.project_id]}
                            </a>
                          )}
                          {selectedNote.task_id && taskNames[selectedNote.task_id] && (
                            <a href={`/tasks/${selectedNote.task_id}`} className="text-white text-decoration-underline">
                              <i className="bi bi-check2-square me-1" />{taskNames[selectedNote.task_id]}
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Note Content */}
                  <div className="mb-3">
                    <h3 className="dash-card-title mb-2">
                      <i className="bi bi-file-earmark-text-fill text-primary" />
                      Note Content
                    </h3>
                    {selectedNote.content?.trim() ? (
                      <div
                        className="note-content-body"
                        dangerouslySetInnerHTML={{ __html: renderMarkdown(selectedNote.content) }}
                      />
                    ) : (
                      <p className="small text-muted-ayuob">No content yet. Click Edit to write in Markdown.</p>
                    )}
                  </div>

                  {/* Key Points Box (extracted from bullet items or helpful actions) */}
                  <div className="note-keypoints-box">
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <strong className="small d-inline-flex align-items-center gap-2">
                        <i className="bi bi-lightbulb-fill text-success" />
                        {keyPoints.length > 0 ? 'Key Points' : 'Quick Note Actions'}
                      </strong>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none small"
                        onClick={() => void toggleArchive(selectedNote)}
                      >
                        <i className={`bi ${selectedNote.archived ? 'bi-arrow-counterclockwise' : 'bi-archive'} me-1`} />
                        {selectedNote.archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                    {keyPoints.length > 0 ? (
                      <ul className="list-unstyled mb-0 small d-flex flex-column gap-1">
                        {keyPoints.map((pt, idx) => (
                          <li key={idx} className="d-flex align-items-start gap-2">
                            <i className="bi bi-check-circle-fill text-success mt-1 flex-shrink-0" style={{ fontSize: '0.78rem' }} />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="small text-muted-ayuob">
                        Tip: Add bullet points (<code>- item</code>) in Markdown to highlight Key Points automatically.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Column: Categories + Tags + Recent Activity */}
          <div className="col-12 col-xl-3">
            {/* Categories */}
            <div className="dash-card mb-3">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title">Categories</h3>
                {category && (
                  <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setCategory('')}>
                    View All →
                  </button>
                )}
              </div>
              <div className="d-flex flex-column gap-1">
                {categoryCounts.map((c) => {
                  const st = categoryStyle(c.name);
                  const active = category === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setCategory(active ? '' : c.name)}
                      className={`btn btn-sm text-start d-flex align-items-center justify-content-between rounded-3 px-2 py-1 ${active ? 'bg-primary-subtle text-primary fw-bold' : 'bg-transparent text-reset'}`}
                    >
                      <span className="d-inline-flex align-items-center gap-2 small">
                        <span className="status-dot" style={{ background: st.dot, width: 8, height: 8 }} />
                        {c.name}
                      </span>
                      <span className="small text-muted-ayuob fw-semibold">{c.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tags */}
            <div className="dash-card mb-3">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title">Tags</h3>
                {activeTag && (
                  <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setActiveTag('')}>
                    Clear
                  </button>
                )}
              </div>
              {allTags.length === 0 ? (
                <div className="small text-muted-ayuob">Add comma-separated tags to organize notes.</div>
              ) : (
                <div className="d-flex flex-wrap gap-1">
                  {allTags.slice(0, 14).map((tg, idx) => {
                    const s = tagPillStyle(idx);
                    const isSel = activeTag === tg;
                    return (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => setActiveTag(isSel ? '' : tg)}
                        className="badge rounded-pill border-0 fw-semibold px-2 py-1"
                        style={isSel
                          ? { background: '#0c2444', color: '#fff', fontSize: '0.7rem' }
                          : { background: s.bg, color: s.color, fontSize: '0.7rem' }}
                      >
                        {tg}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Activity */}
            <div className="dash-card">
              <div className="dash-card-head mb-2">
                <h3 className="dash-card-title">Recent Activity</h3>
              </div>
              {notes.items.length === 0 ? (
                <div className="small text-muted-ayuob">Your note edits appear here.</div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {notes.items.slice(0, 4).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => { setScope(n.archived ? 'archived' : 'all'); setSelectedId(n.id); }}
                      className="btn p-0 border-0 text-start d-flex align-items-center gap-2 py-1"
                    >
                      <span style={{ width: 30, height: 30, flexShrink: 0, display: 'inline-flex' }}>
                        <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="avatar w-100 h-100" />
                      </span>
                      <div className="min-w-0 flex-grow-1">
                        <div className="small fw-semibold text-truncate">{n.title}</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                          {n.pinned ? 'Favorited' : 'Updated'} · {timeAgo(n.updated_at)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Create / Edit Markdown Note Modal */}
        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit note' : 'New note'} size="xl">
          {form && (
            <form onSubmit={save} noValidate>
              {error && <div className="alert alert-danger small">{error}</div>}
              <div className="row g-3">
                <div className="col-md-8">
                  <label className="form-label small fw-semibold">Title</label>
                  <input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Category</label>
                  <select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as NoteCategory })}>
                    {categories.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Tags</label>
                  <input className="form-control" placeholder="ai, research, idea" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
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
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="form-label small fw-semibold mb-0">
                      Content <span className="fw-normal text-muted-ayuob">· Markdown supported</span>
                    </label>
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
                      <textarea
                        className="form-control"
                        rows={14}
                        style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
                        value={form.content}
                        onChange={(e) => setForm({ ...form, content: e.target.value })}
                      />
                    </>
                  ) : (
                    <div className="markdown-preview" dangerouslySetInnerHTML={{ __html: renderMarkdown(form.content) }} />
                  )}
                </div>
                <div className="col-md-6 form-check ms-2">
                  <input className="form-check-input" type="checkbox" id="note-pin" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
                  <label className="form-check-label small" htmlFor="note-pin">Mark as favorite (pin)</label>
                </div>
                <div className="col-md-5 form-check">
                  <input className="form-check-input" type="checkbox" id="note-archive" checked={form.archived} onChange={(e) => setForm({ ...form, archived: e.target.checked })} />
                  <label className="form-check-label small" htmlFor="note-archive">Archive this note</label>
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2 mt-4">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save note'}</button>
              </div>
            </form>
          )}
        </Modal>
    </AppShell>
  );
}
