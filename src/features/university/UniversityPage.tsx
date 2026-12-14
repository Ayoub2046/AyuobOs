import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

type UniversityItemType = 'assignment' | 'presentation' | 'project' | 'video';

interface UniversityItem {
  id: string;
  item_type: UniversityItemType;
  title: string;
  course_name: string;
  semester: string | null;
  description: string | null;
  status: string;
  due_date: string | null;
  grade: string | null;
  external_url: string | null;
  youtube_url: string | null;
  youtube_id: string | null;
  file_path: string | null;
  file_name: string | null;
  progress: number;
  watched: boolean;
  study_notes: string | null;
  linked_note_id?: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

const STATUS_OPTIONS: Record<UniversityItemType, string[]> = {
  assignment: ['Pending', 'In Progress', 'Submitted', 'Graded'],
  presentation: ['Draft', 'Rehearsing', 'Ready', 'Presented'],
  project: ['Planning', 'In Progress', 'Review', 'Submitted', 'Completed'],
  video: ['To Watch', 'Watching', 'Watched'],
};

const FILE_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt,.md,.png,.jpg,.jpeg,.webp';

function extractYouTubeIdClient(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'No due date';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function statusPillStyle(status: string): { bg: string; color: string } {
  const s = status.toLowerCase();
  if (['submitted', 'graded', 'presented', 'completed', 'watched', 'ready'].includes(s)) {
    return { bg: '#dcfce7', color: '#15803d' };
  }
  if (['in progress', 'rehearsing', 'watching', 'review'].includes(s)) {
    return { bg: '#dbeafe', color: '#1d4ed8' };
  }
  return { bg: '#fef3c7', color: '#b45309' };
}

export default function UniversityPage() {
  return (
    <ProtectedRoute>
      <UniversityPageContent />
    </ProtectedRoute>
  );
}

function UniversityPageContent() {
  const toast = useToast();
  const [tab, setTab] = useState<UniversityItemType>('assignment');
  const [items, setItems] = useState<UniversityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');

  // Video player active item + live study notes synced with Notes
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [syncToNotes, setSyncToNotes] = useState(true);
  const [noteCategory, setNoteCategory] = useState<string>('');

  // Add / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<UniversityItemType>('assignment');
  const [title, setTitle] = useState('');
  const [courseName, setCourseName] = useState('');
  const [semester, setSemester] = useState('');
  const [status, setStatus] = useState('Pending');
  const [dueDate, setDueDate] = useState('');
  const [grade, setGrade] = useState('');
  const [progress, setProgress] = useState(0);
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadItems = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.get<UniversityItem[]>('/api/university');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load University Hub');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  // Read optional ?tab=video query param
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = new URLSearchParams(window.location.search).get('tab');
    if (p && ['assignment', 'presentation', 'project', 'video'].includes(p)) {
      setTab(p as UniversityItemType);
    }
  }, []);

  const counts = useMemo(() => {
    const assignments = items.filter((i) => i.item_type === 'assignment');
    const presentations = items.filter((i) => i.item_type === 'presentation');
    const projects = items.filter((i) => i.item_type === 'project');
    const videos = items.filter((i) => i.item_type === 'video');
    return {
      assignment: assignments.length,
      assignmentPending: assignments.filter((a) => !['Submitted', 'Graded'].includes(a.status)).length,
      presentation: presentations.length,
      project: projects.length,
      video: videos.length,
      videoWatched: videos.filter((v) => v.watched || v.status === 'Watched').length,
    };
  }, [items]);

  const coursesList = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.item_type === tab && item.course_name) set.add(item.course_name);
    }
    return [...set].sort();
  }, [items, tab]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (i.item_type !== tab) return false;
      if (courseFilter && i.course_name !== courseFilter) return false;
      if (q) {
        const hay = `${i.title} ${i.course_name} ${i.semester ?? ''} ${i.description ?? ''} ${i.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, tab, courseFilter, search]);

  const selection = useMultiSelect(useMemo(() => visible.map((i) => i.id), [visible]));

  const activeVideo = useMemo(() => {
    if (tab !== 'video') return null;
    const found = visible.find((v) => v.id === activeVideoId);
    return found ?? visible[0] ?? null;
  }, [tab, visible, activeVideoId]);

  useEffect(() => {
    if (activeVideo) {
      setNotesDraft(activeVideo.study_notes ?? '');
      setNotesDirty(false);
    }
  }, [activeVideo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function openNewModal(defaultType: UniversityItemType = tab) {
    setEditingId(null);
    setFormType(defaultType);
    setTitle('');
    setCourseName('');
    setSemester('');
    setStatus(STATUS_OPTIONS[defaultType][0]);
    setDueDate('');
    setGrade('');
    setProgress(0);
    setDescription('');
    setExternalUrl('');
    setYoutubeUrl('');
    setTagsInput('');
    setFilePath(null);
    setFileName(null);
    setModalOpen(true);
  }

  function openEditModal(item: UniversityItem) {
    setEditingId(item.id);
    setFormType(item.item_type);
    setTitle(item.title);
    setCourseName(item.course_name);
    setSemester(item.semester ?? '');
    setStatus(item.status);
    setDueDate(item.due_date ? item.due_date.slice(0, 10) : '');
    setGrade(item.grade ?? '');
    setProgress(item.progress ?? 0);
    setDescription(item.description ?? '');
    setExternalUrl(item.external_url ?? '');
    setYoutubeUrl(item.youtube_url ?? '');
    setTagsInput((item.tags ?? []).join(', '));
    setFilePath(item.file_path ?? null);
    setFileName(item.file_name ?? null);
    setModalOpen(true);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File too large', 'Maximum upload size is 10 MB.');
      return;
    }
    try {
      setUploadingFile(true);
      const signed = await api.post<{ path: string; signedUrl?: string; signedUploadUrl?: string; token?: string }>(
        '/api/university/file-upload-url',
        { file_name: file.name },
      );
      const contentType = file.type || 'application/octet-stream';
      const supabase = getSupabase();
      if (supabase && signed.token) {
        const { error: upErr } = await supabase.storage
          .from('ayuob-files')
          .uploadToSignedUrl(signed.path, signed.token, file, { contentType });
        if (upErr) throw upErr;
      } else {
        const target = signed.signedUrl || signed.signedUploadUrl;
        if (!target) throw new Error('Could not obtain signed upload URL');
        const resp = await fetch(target, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file });
        if (!resp.ok) throw new Error(`Upload failed (${resp.status})`);
      }
      setFilePath(signed.path);
      setFileName(file.name);
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
      toast.success('File uploaded', file.name);
    } catch (err) {
      toast.error('Could not upload file', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingFile(false);
    }
  }

  async function openPrivateFile(path: string, name?: string | null) {
    try {
      const { signedUrl } = await api.get<{ signedUrl: string }>('/api/university/file-url', { path });
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(`Could not open ${name || 'file'}`, err instanceof Error ? err.message : undefined);
    }
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Title is required');
      return;
    }
    if (formType === 'video') {
      if (!youtubeUrl.trim() || !extractYouTubeIdClient(youtubeUrl)) {
        toast.error('Valid YouTube URL required', 'Paste a link like https://www.youtube.com/watch?v=... or https://youtu.be/...');
        return;
      }
    }
    try {
      setBusy(true);
      const payload = {
        item_type: formType,
        title: title.trim(),
        course_name: courseName.trim() || 'General',
        semester: semester.trim() || null,
        status,
        due_date: dueDate || null,
        grade: grade.trim() || null,
        progress: Number(progress) || 0,
        description: description.trim() || null,
        external_url: externalUrl.trim() || null,
        youtube_url: youtubeUrl.trim() || null,
        file_path: filePath || null,
        file_name: fileName || null,
        watched: formType === 'video' ? status === 'Watched' : false,
        tags: tagsInput.split(',').map((s) => s.trim()).filter(Boolean),
      };
      if (editingId) {
        const updated = await api.patch<UniversityItem>(`/api/university/${editingId}`, payload);
        if (updated.item_type === 'video') setActiveVideoId(updated.id);
        toast.success('Item updated', updated.title);
      } else {
        const created = await api.post<UniversityItem>('/api/university', payload);
        setTab(created.item_type);
        if (created.item_type === 'video') setActiveVideoId(created.id);
        toast.success('Added to University Hub', created.title);
      }
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      toast.error('Could not save item', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function saveVideoStudyNotes(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVideo) return;
    try {
      setSavingNotes(true);
      if (syncToNotes) {
        const res = await api.post<{ item: UniversityItem; note_id: string; created: boolean }>(
          `/api/university/${activeVideo.id}/sync-note`,
          {
            study_notes: notesDraft,
            ...(noteCategory ? { category: noteCategory } : {}),
          },
        );
        setItems((prev) => prev.map((it) => (it.id === activeVideo.id ? res.item : it)));
        setNotesDirty(false);
        toast.success(
          res.created ? 'Saved directly to Notes!' : 'Video Note updated in Notes!',
          `Tagged #Video Notes inside your Notes section.`,
        );
      } else {
        await api.patch(`/api/university/${activeVideo.id}`, { study_notes: notesDraft });
        setItems((prev) => prev.map((it) => (it.id === activeVideo.id ? { ...it, study_notes: notesDraft } : it)));
        setNotesDirty(false);
        toast.success('Video notes saved');
      }
    } catch (err) {
      toast.error('Could not save notes', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingNotes(false);
    }
  }

  async function toggleWatched(video: UniversityItem) {
    const nextWatched = !video.watched;
    const nextStatus = nextWatched ? 'Watched' : 'To Watch';
    try {
      await api.patch(`/api/university/${video.id}`, { watched: nextWatched, status: nextStatus });
      setItems((prev) => prev.map((it) => (it.id === video.id ? { ...it, watched: nextWatched, status: nextStatus } : it)));
      toast.success(nextWatched ? 'Marked as watched' : 'Marked as unwatched');
    } catch (err) {
      toast.error('Could not update video', err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteSelected() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const res = await api.post<{ deleted: number }>('/api/university/bulk-delete', { ids: selection.selectedIds });
      if (activeVideoId && selection.selectedSet.has(activeVideoId)) setActiveVideoId(null);
      selection.clear();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
      toast.success(
        `Moved ${res.deleted} item${res.deleted === 1 ? '' : 's'} to Recycle Bin`,
        'You can restore them anytime from Recycle Bin.',
      );
      await loadItems();
    } catch (err) {
      toast.error('Could not delete selected items', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  const previewYtId = extractYouTubeIdClient(youtubeUrl);

  const tabDefs: Array<{ key: UniversityItemType; label: string; icon: string; count: number }> = [
    { key: 'assignment', label: 'Assignments', icon: 'bi-file-earmark-check-fill', count: counts.assignment },
    { key: 'presentation', label: 'Presentations', icon: 'bi-easel2-fill', count: counts.presentation },
    { key: 'project', label: 'University Projects', icon: 'bi-kanban-fill', count: counts.project },
    { key: 'video', label: 'YouTube Video Studio', icon: 'bi-play-btn-fill', count: counts.video },
  ];

  const activeSingular =
    tab === 'assignment' ? 'Assignment' : tab === 'presentation' ? 'Presentation' : tab === 'project' ? 'University Project' : 'YouTube Video';

  return (
    <AppShell
      title="University Hub"
      subtitle="Store assignments, presentations, university projects, and watch YouTube study videos inside AYUOB OS."
      breadcrumbs={['University Hub']}
      hideHeader
    >
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="subpage-crumb">
        <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
        <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
        <span className="fw-semibold text-reset">University Hub</span>
      </nav>

      {/* Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span className="subpage-icon subpage-icon-dark" aria-hidden="true">
            <i className="bi bi-bank2" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">University Hub &amp; Video Studio</h1>
            <p className="page-subtitle mb-0">
              Manage your assignments, slide presentations, university projects, and watch YouTube lessons right here.
            </p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <button type="button" className="proj-action-pill" onClick={() => openNewModal('video')}>
            <i className="bi bi-youtube text-danger" />
            <span>Add YouTube Video</span>
          </button>
          <button type="button" className="proj-lime-btn" onClick={() => openNewModal(tab)}>
            <i className="bi bi-plus-lg" />
            <span>Add {activeSingular}</span>
          </button>
        </div>
      </div>

      {/* 4 Pastel KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="blue"
            icon="bi-file-earmark-check-fill"
            value={loading ? '…' : counts.assignment}
            label="Assignments"
            badge={`${counts.assignmentPending} pending`}
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="purple"
            icon="bi-easel2-fill"
            value={loading ? '…' : counts.presentation}
            label="Presentations"
            badge="Slides & decks"
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="green"
            icon="bi-kanban-fill"
            value={loading ? '…' : counts.project}
            label="Uni Projects"
            badge="Coursework"
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="amber"
            icon="bi-play-btn-fill"
            value={loading ? '…' : counts.video}
            label="YouTube Videos"
            badge={`${counts.videoWatched} watched`}
          />
        </div>
      </div>

      <ErrorBanner error={error} onRetry={() => void loadItems()} />

      {/* Underline Tab Bar */}
      <div className="proj-detail-tabs mb-3" role="tablist" aria-label="University sections">
        {tabDefs.map((td) => (
          <button
            key={td.key}
            type="button"
            role="tab"
            aria-selected={tab === td.key}
            className={`proj-detail-tab ${tab === td.key ? 'active' : ''}`}
            onClick={() => {
              setTab(td.key);
              setCourseFilter('');
            }}
          >
            <i className={`bi ${td.icon}`} />
            <span>{td.label}</span>
            {td.count > 0 && <span className="proj-detail-tab-count">{td.count}</span>}
          </button>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="dash-card py-2 px-3 mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="input-group input-group-sm" style={{ width: 240 }}>
              <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob">
                <i className="bi bi-search" />
              </span>
              <input
                type="search"
                className="form-control border-start-0"
                placeholder={`Search ${activeSingular.toLowerCase()}s…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {coursesList.length > 0 && (
              <select
                className="form-select form-select-sm"
                style={{ width: 190 }}
                value={courseFilter}
                aria-label="Filter by course"
                onChange={(e) => setCourseFilter(e.target.value)}
              >
                <option value="">All Courses / Subjects</option>
                {coursesList.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            )}
          </div>

          <button type="button" className="proj-soft-lime-btn" onClick={() => openNewModal(tab)}>
            <i className="bi bi-plus-lg" />
            <span>New {activeSingular}</span>
          </button>
        </div>
      </div>

      {!loading && visible.length > 0 && (
        <BulkSelectBar
          totalVisible={visible.length}
          selection={selection}
          itemLabel={`${activeSingular.toLowerCase()}s`}
          busy={bulkBusy}
          archivesToRecycleBin
          onDeleteSelected={deleteSelected}
          className="mb-3"
        />
      )}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : tab === 'video' ? (
        /* ================================================================
           TAB 4: EMBEDDED YOUTUBE VIDEO STUDIO
           ================================================================ */
        visible.length === 0 ? (
          <div className="dash-card">
            <div className="proj-empty-panel py-5">
              <div className="mb-2" style={{ color: '#dc2626', fontSize: '2.4rem' }}>
                <i className="bi bi-youtube" />
              </div>
              <h5 className="fw-bold mb-1">Watch YouTube lectures right inside AYUOB OS</h5>
              <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 460 }}>
                Paste any YouTube video link (lectures, coding tutorials, medical demos, or exam reviews) to watch distraction-free with built-in study notes.
              </p>
              <button type="button" className="proj-lime-btn" onClick={() => openNewModal('video')}>
                <i className="bi bi-plus-lg" />
                <span>Add Your First YouTube Video</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="row g-3 align-items-start">
            {/* Left 8 Cols: Active Embedded YouTube Theater Player + Notes */}
            <div className="col-12 col-xl-8 d-flex flex-column gap-3">
              {activeVideo && (
                <>
                  <div className="dash-card p-0 overflow-hidden">
                    <div className="yt-player-frame">
                      {activeVideo.youtube_id ? (
                        <iframe
                          key={activeVideo.youtube_id}
                          src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtube_id}?rel=0`}
                          title={activeVideo.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      ) : (
                        <div className="d-flex flex-column align-items-center justify-content-center h-100 text-white p-4">
                          <i className="bi bi-exclamation-circle fs-2 mb-2" />
                          <div className="small">Invalid YouTube video URL. Click Edit to update the link.</div>
                        </div>
                      )}
                    </div>

                    <div className="p-3 p-md-4">
                      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                        <div className="min-w-0">
                          <h4 className="fw-bold mb-1">{activeVideo.title}</h4>
                          <div className="d-flex flex-wrap align-items-center gap-2 small">
                            <span className="proj-meta-pill" style={{ background: '#eff6ff', color: '#1d4ed8' }}>
                              <i className="bi bi-book-fill" />
                              {activeVideo.course_name}
                            </span>
                            {activeVideo.semester && (
                              <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob">
                                {activeVideo.semester}
                              </span>
                            )}
                            <span
                              className="proj-meta-pill"
                              style={statusPillStyle(activeVideo.watched ? 'Watched' : activeVideo.status)}
                            >
                              <i className={`bi ${activeVideo.watched ? 'bi-check-circle-fill' : 'bi-play-circle-fill'}`} />
                              {activeVideo.watched ? 'Watched' : activeVideo.status}
                            </span>
                          </div>
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2">
                          <button
                            type="button"
                            className={activeVideo.watched ? 'proj-action-pill' : 'proj-soft-lime-btn'}
                            onClick={() => void toggleWatched(activeVideo)}
                          >
                            <i className={`bi ${activeVideo.watched ? 'bi-check-circle-fill text-success' : 'bi-check2'}`} />
                            <span>{activeVideo.watched ? 'Watched' : 'Mark Watched'}</span>
                          </button>
                          {activeVideo.youtube_url && (
                            <a
                              href={activeVideo.youtube_url}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="proj-action-pill text-decoration-none"
                            >
                              <i className="bi bi-box-arrow-up-right" />
                              <span>YouTube</span>
                            </a>
                          )}
                          <button type="button" className="proj-action-pill" onClick={() => openEditModal(activeVideo)}>
                            <i className="bi bi-pencil" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>

                      {activeVideo.description && (
                        <p className="small text-muted-ayuob mt-2 mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                          {activeVideo.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Live Study Notes synced directly with main Notes */}
                  <div className="dash-card">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                      <div className="d-flex flex-wrap align-items-center gap-2 fw-bold">
                        <i className="bi bi-journal-text text-primary" />
                        <span>Video Study Notes</span>
                        {activeVideo.linked_note_id && (
                          <span className="proj-meta-pill" style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.68rem', padding: '2px 9px' }}>
                            <i className="bi bi-check-circle-fill" />
                            Matched in Notes
                          </span>
                        )}
                        {notesDirty && <span className="badge bg-warning-subtle text-warning-emphasis">Unsaved</span>}
                      </div>

                      {activeVideo.linked_note_id && (
                        <a
                          href={`/notes?note=${activeVideo.linked_note_id}`}
                          className="proj-soft-lime-btn py-1 text-decoration-none"
                        >
                          <i className="bi bi-journal-arrow-up" />
                          <span>Open in Notes →</span>
                        </a>
                      )}
                    </div>

                    <form onSubmit={saveVideoStudyNotes}>
                      <textarea
                        rows={5}
                        className="form-control mb-3"
                        placeholder="Take study notes while watching this lecture (e.g. 12:40 — Key formula). They will be stored directly inside your Notes page tagged #Video Notes!"
                        value={notesDraft}
                        onChange={(e) => {
                          setNotesDraft(e.target.value);
                          setNotesDirty(true);
                        }}
                      />

                      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div className="d-flex flex-wrap align-items-center gap-3">
                          <label className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0 small fw-semibold" style={{ cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              className="form-check-input m-0"
                              checked={syncToNotes}
                              onChange={(e) => setSyncToNotes(e.target.checked)}
                            />
                            <span>Store directly in Notes</span>
                          </label>

                          {syncToNotes && (
                            <select
                              className="form-select form-select-sm w-auto rounded-pill"
                              aria-label="Note category"
                              value={noteCategory}
                              onChange={(e) => setNoteCategory(e.target.value)}
                            >
                              <option value="">Auto Category</option>
                              {['Academic', 'Technical', 'Research', 'Business', 'Personal', 'Ideas', 'Meeting'].map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          )}
                        </div>

                        <button
                          type="submit"
                          className="proj-lime-btn"
                          disabled={savingNotes || (!notesDirty && Boolean(activeVideo.linked_note_id) && syncToNotes)}
                        >
                          <i className={`bi ${syncToNotes ? 'bi-journal-check' : 'bi-check2'}`} />
                          <span>
                            {savingNotes
                              ? 'Saving…'
                              : syncToNotes
                                ? activeVideo.linked_note_id
                                  ? 'Update in Notes'
                                  : 'Save & Store in Notes'
                                : 'Save Video Notes'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>
                </>
              )}
            </div>

            {/* Right 4 Cols: Video Playlist */}
            <div className="col-12 col-xl-4">
              <div className="dash-card">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <div className="d-flex align-items-center gap-2 fw-bold">
                    <i className="bi bi-collection-play-fill text-danger" />
                    <span>Video Playlist ({visible.length})</span>
                  </div>
                  <button type="button" className="proj-soft-lime-btn" onClick={() => openNewModal('video')}>
                    <i className="bi bi-plus-lg" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="d-flex flex-column gap-2" style={{ maxHeight: 620, overflowY: 'auto' }}>
                  {visible.map((vid) => {
                    const isPlaying = activeVideo?.id === vid.id;
                    const isChecked = selection.isSelected(vid.id);
                    const thumb = vid.youtube_id ? `https://img.youtube.com/vi/${vid.youtube_id}/mqdefault.jpg` : null;
                    return (
                      <div
                        key={vid.id}
                        role="button"
                        tabIndex={0}
                        className={`yt-playlist-item ${isPlaying ? 'is-playing' : ''} ${isChecked ? 'selectable-card-selected' : ''}`}
                        onClick={() => setActiveVideoId(vid.id)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setActiveVideoId(vid.id); }}
                      >
                        <input
                          type="checkbox"
                          className="form-check-input m-0 flex-shrink-0"
                          checked={isChecked}
                          aria-label={`Select ${vid.title}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => selection.toggle(vid.id)}
                        />
                        <div className="yt-thumb-box">
                          {thumb ? (
                            <img src={thumb} alt={vid.title} />
                          ) : (
                            <i className="bi bi-play-btn-fill text-danger" />
                          )}
                          {isPlaying && (
                            <span className="yt-playing-badge">
                              <i className="bi bi-play-fill" />
                            </span>
                          )}
                        </div>
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-bold small text-truncate">{vid.title}</div>
                          <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>
                            {vid.course_name}
                          </div>
                          <div className="d-flex align-items-center gap-1 mt-1">
                            {vid.watched ? (
                              <span className="badge rounded-pill bg-success-subtle text-success-emphasis" style={{ fontSize: '0.62rem' }}>
                                <i className="bi bi-check-lg me-1" />Watched
                              </span>
                            ) : (
                              <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.62rem' }}>
                                To Watch
                              </span>
                            )}
                          </div>
                        </div>
                        <ConfirmDialog
                          title="Move video to Recycle Bin?"
                          message={`Move "${vid.title}" to your Recycle Bin? You can restore it anytime.`}
                          danger
                          confirmLabel="Move to Recycle Bin"
                          onConfirm={async () => {
                            await api.del(`/api/university/${vid.id}`);
                            if (activeVideoId === vid.id) setActiveVideoId(null);
                            toast.success('Moved to Recycle Bin', vid.title);
                            await loadItems();
                          }}
                          trigger={(open) => (
                            <button
                              type="button"
                              className="btn btn-sm p-1 border-0 text-danger flex-shrink-0"
                              aria-label={`Delete ${vid.title}`}
                              onClick={(e) => { e.stopPropagation(); open(); }}
                            >
                              <i className="bi bi-trash3" style={{ fontSize: '0.78rem' }} />
                            </button>
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )
      ) : visible.length === 0 ? (
        <div className="dash-card">
          <div className="proj-empty-panel py-5">
            <div className="mb-2" style={{ color: '#2563eb', fontSize: '2.2rem' }}>
              <i className={`bi ${tabDefs.find((d) => d.key === tab)?.icon ?? 'bi-mortarboard'}`} />
            </div>
            <h5 className="fw-bold mb-1">No {activeSingular.toLowerCase()}s added yet</h5>
            <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 460 }}>
              Store your university {activeSingular.toLowerCase()}s with course names, due dates, grades, links, and uploaded PDF/Word/PowerPoint files.
            </p>
            <button type="button" className="proj-lime-btn" onClick={() => openNewModal(tab)}>
              <i className="bi bi-plus-lg" />
              <span>Add {activeSingular}</span>
            </button>
          </div>
        </div>
      ) : (
        /* ================================================================
           TABS 1–3: ASSIGNMENTS, PRESENTATIONS & UNIVERSITY PROJECTS GRID
           ================================================================ */
        <div className="row g-3">
          {visible.map((item) => {
            const st = statusPillStyle(item.status);
            const isChecked = selection.isSelected(item.id);
            return (
              <div className="col-12 col-md-6 col-xl-4" key={item.id}>
                <div className={`dash-card h-100 d-flex flex-column ${isChecked ? 'selectable-card-selected' : ''}`}>
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        className="form-check-input m-0 flex-shrink-0"
                        checked={isChecked}
                        aria-label={`Select ${item.title}`}
                        onChange={() => selection.toggle(item.id)}
                      />
                      <span className="proj-meta-pill" style={{ background: st.bg, color: st.color, fontSize: '0.7rem', padding: '3px 10px' }}>
                        {item.status}
                      </span>
                      {item.grade && (
                        <span className="badge rounded-pill bg-primary-subtle text-primary fw-bold" style={{ fontSize: '0.68rem' }}>
                          Grade: {item.grade}
                        </span>
                      )}
                    </div>
                    <div className="d-inline-flex align-items-center gap-1">
                      <button
                        type="button"
                        className="btn btn-sm p-1 border-0 text-muted-ayuob"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => openEditModal(item)}
                      >
                        <i className="bi bi-pencil" style={{ fontSize: '0.8rem' }} />
                      </button>
                      <ConfirmDialog
                        title={`Move ${activeSingular.toLowerCase()} to Recycle Bin?`}
                        message={`Move "${item.title}" to your Recycle Bin so you can restore it anytime?`}
                        danger
                        confirmLabel="Move to Recycle Bin"
                        onConfirm={async () => {
                          await api.del(`/api/university/${item.id}`);
                          await loadItems();
                          toast.success('Moved to Recycle Bin', item.title);
                        }}
                        trigger={(open) => (
                          <button
                            type="button"
                            className="btn btn-sm p-1 border-0 text-danger"
                            aria-label={`Delete ${item.title}`}
                            onClick={open}
                          >
                            <i className="bi bi-trash3" style={{ fontSize: '0.8rem' }} />
                          </button>
                        )}
                      />
                    </div>
                  </div>

                  <h6 className="fw-bold mb-1">{item.title}</h6>
                  <div className="d-flex flex-wrap align-items-center gap-2 small text-muted-ayuob mb-2">
                    <span><i className="bi bi-book me-1 text-primary" />{item.course_name}</span>
                    {item.semester && <span>· {item.semester}</span>}
                  </div>

                  {item.description && (
                    <p
                      className="small text-muted-ayuob mb-3"
                      style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                    >
                      {item.description}
                    </p>
                  )}

                  {item.item_type === 'project' && (
                    <div className="mb-3">
                      <div className="d-flex justify-content-between small mb-1" style={{ fontSize: '0.72rem' }}>
                        <span className="text-muted-ayuob">Progress</span>
                        <span className="fw-bold">{item.progress}%</span>
                      </div>
                      <div className="proj-detail-progress-track" style={{ height: 6 }}>
                        <div className="proj-detail-progress-fill" style={{ width: `${item.progress}%` }} />
                      </div>
                    </div>
                  )}

                  {/* Attached File / External Link / Embedded Video shortcut */}
                  <div className="d-flex flex-wrap gap-2 mt-auto pt-2 border-top border-ayuob">
                    {item.file_path && (
                      <button
                        type="button"
                        className="proj-soft-lime-btn py-1"
                        onClick={() => void openPrivateFile(item.file_path!, item.file_name)}
                      >
                        <i className="bi bi-file-earmark-arrow-down-fill" />
                        <span className="text-truncate" style={{ maxWidth: 140 }}>{item.file_name || 'Open File'}</span>
                      </button>
                    )}
                    {item.external_url && (
                      <a
                        href={item.external_url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="proj-action-pill py-1 px-2 text-decoration-none"
                        style={{ fontSize: '0.73rem' }}
                      >
                        <i className="bi bi-link-45deg" />
                        <span>Open Link</span>
                      </a>
                    )}
                    {item.youtube_id && (
                      <button
                        type="button"
                        className="proj-action-pill py-1 px-2"
                        style={{ fontSize: '0.73rem' }}
                        onClick={() => {
                          setTab('video');
                          setActiveVideoId(item.id);
                        }}
                      >
                        <i className="bi bi-youtube text-danger" />
                        <span>Watch</span>
                      </button>
                    )}
                    <span className="ms-auto small text-muted-ayuob align-self-center" style={{ fontSize: '0.72rem' }}>
                      <i className="bi bi-calendar3 me-1" />
                      {formatDate(item.due_date)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit University Item Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editingId ? 'Edit' : 'Add'} ${formType === 'assignment' ? 'Assignment' : formType === 'presentation' ? 'Presentation' : formType === 'project' ? 'University Project' : 'YouTube Study Video'}`}
        size="lg"
      >
        <form onSubmit={saveItem}>
          {!editingId && (
            <div className="mb-3">
              <label className="form-label small fw-bold">Type</label>
              <div className="d-flex flex-wrap gap-2">
                {tabDefs.map((td) => (
                  <button
                    key={td.key}
                    type="button"
                    className={`filter-chip ${formType === td.key ? 'active' : ''}`}
                    onClick={() => {
                      setFormType(td.key);
                      setStatus(STATUS_OPTIONS[td.key][0]);
                    }}
                  >
                    <i className={`bi ${td.icon} me-1`} />
                    {td.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="row g-3">
            <div className="col-12">
              <label className="form-label small fw-semibold" htmlFor="uni-title">Title *</label>
              <input
                id="uni-title"
                className="form-control"
                placeholder={
                  formType === 'video'
                    ? 'e.g. Neural Networks Explained — Lecture 4'
                    : formType === 'presentation'
                      ? 'e.g. Climate AI Capstone Slide Deck'
                      : formType === 'project'
                        ? 'e.g. Smart Irrigation IoT Course Project'
                        : 'e.g. Data Structures Assignment #3'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            {formType === 'video' && (
              <div className="col-12">
                <label className="form-label small fw-semibold" htmlFor="uni-yt">YouTube Video URL *</label>
                <input
                  id="uni-yt"
                  type="url"
                  className="form-control"
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  required
                />
                {previewYtId && (
                  <div className="mt-2 d-flex align-items-center gap-3 p-2 rounded-3" style={{ background: 'var(--ayuob-soft)' }}>
                    <img
                      src={`https://img.youtube.com/vi/${previewYtId}/mqdefault.jpg`}
                      alt="YouTube preview"
                      style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 8 }}
                    />
                    <div className="small">
                      <div className="fw-bold text-success"><i className="bi bi-check-circle-fill me-1" />Valid YouTube Video detected</div>
                      <div className="text-muted-ayuob">Ready to play inside AYUOB OS Video Studio.</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="col-md-6">
              <label className="form-label small fw-semibold" htmlFor="uni-course">Course / Subject</label>
              <input
                id="uni-course"
                className="form-control"
                placeholder="e.g. Computer Science, Anatomy, Agronomy"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold" htmlFor="uni-sem">Semester</label>
              <input
                id="uni-sem"
                className="form-control"
                placeholder="e.g. Fall 2026"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              />
            </div>

            <div className="col-md-3">
              <label className="form-label small fw-semibold" htmlFor="uni-status">Status</label>
              <select id="uni-status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_OPTIONS[formType].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {formType !== 'video' && (
              <>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold" htmlFor="uni-due">Due / Presentation Date</label>
                  <input id="uni-due" type="date" className="form-control" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold" htmlFor="uni-grade">Grade / Score (optional)</label>
                  <input id="uni-grade" className="form-control" placeholder="e.g. A / 94%" value={grade} onChange={(e) => setGrade(e.target.value)} />
                </div>
                {formType === 'project' && (
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold" htmlFor="uni-prog">Progress (%)</label>
                    <input
                      id="uni-prog"
                      type="number"
                      min={0}
                      max={100}
                      className="form-control"
                      value={progress}
                      onChange={(e) => setProgress(Number(e.target.value))}
                    />
                  </div>
                )}

                <div className="col-12">
                  <label className="form-label small fw-semibold">Upload File (PDF, PPTX, DOCX, ZIP, Image — up to 10 MB)</label>
                  <div className="d-flex flex-wrap align-items-center gap-2 p-3 rounded-3" style={{ background: 'var(--ayuob-soft)', border: '1px dashed var(--ayuob-border)' }}>
                    <input
                      ref={fileRef}
                      type="file"
                      accept={FILE_ACCEPT}
                      className="d-none"
                      onChange={(e) => void handleFileUpload(e)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-accent rounded-pill px-3 fw-semibold"
                      disabled={uploadingFile}
                      onClick={() => fileRef.current?.click()}
                    >
                      <i className={`bi ${uploadingFile ? 'bi-arrow-repeat' : 'bi-cloud-arrow-up-fill'} me-1`} />
                      {uploadingFile ? 'Uploading…' : filePath ? 'Replace File' : 'Upload File'}
                    </button>
                    {fileName ? (
                      <>
                        <span className="small fw-semibold text-truncate" style={{ maxWidth: 260 }}>
                          <i className="bi bi-paperclip me-1" />{fileName}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger rounded-pill"
                          onClick={() => { setFilePath(null); setFileName(null); }}
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span className="small text-muted-ayuob">Attach your slides, assignment doc, or project report.</span>
                    )}
                  </div>
                </div>

                <div className="col-12">
                  <label className="form-label small fw-semibold" htmlFor="uni-link">External Link (Google Slides, Canva, GitHub, Drive)</label>
                  <input
                    id="uni-link"
                    type="url"
                    className="form-control"
                    placeholder="https://..."
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="col-12">
              <label className="form-label small fw-semibold" htmlFor="uni-desc">Notes / Summary</label>
              <textarea
                id="uni-desc"
                rows={3}
                className="form-control"
                placeholder="Instructions, lecturer name, teammates, key topics, or presentation notes…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="col-12">
              <label className="form-label small fw-semibold" htmlFor="uni-tags">Tags (comma separated)</label>
              <input
                id="uni-tags"
                className="form-control"
                placeholder="Midterm, Slides, Group Work, Exam Prep"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
              />
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary rounded-pill px-3" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="proj-lime-btn" disabled={busy || uploadingFile}>
              <i className="bi bi-check-lg" />
              <span>{busy ? 'Saving…' : editingId ? 'Save Changes' : 'Save'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
