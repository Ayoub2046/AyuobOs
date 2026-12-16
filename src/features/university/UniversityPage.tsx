import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import { useAuth } from '../../hooks/useAuth';
import { resolveLearningTrack } from '../learning/learningTracks';
import type { LearningPath, Project } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import PastelStatCard from '../../components/ui/PastelStatCard';
import BulkSelectBar, { useMultiSelect } from '../../components/ui/BulkSelectBar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import VideoConnectorPanel from '../../components/video/VideoConnectorPanel';
import {
  buildYouTubeEmbedUrl,
  connectVideoToEntityApi,
  createEmptyVideoDraft,
  extractYouTubeId,
  linkedEntityMeta,
  parseChapterLines,
  parseTimestampToSeconds,
  syncVideoNoteApi,
  trackVideoProgressApi,
  youtubeThumbUrl,
  type LinkedEntityType,
  type UniversityVideoItem,
  type VideoDraft,
  type VideoSection,
} from '../../services/videoHub';

type UniversityItemType = 'assignment' | 'presentation' | 'project' | 'video';
type VideoSectionFilter = 'all' | 'learning_path' | 'project' | 'university_item' | 'unlinked';

const STATUS_OPTIONS: Record<UniversityItemType, string[]> = {
  assignment: ['Pending', 'In Progress', 'Submitted', 'Graded'],
  presentation: ['Draft', 'Rehearsing', 'Ready', 'Presented'],
  project: ['Planning', 'In Progress', 'Review', 'Submitted', 'Completed'],
  video: ['To Watch', 'Watching', 'Watched'],
};

const FILE_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.rar,.txt,.md,.png,.jpg,.jpeg,.webp';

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
  const { profile, settings } = useAuth();
  const isTechUser = resolveLearningTrack(profile, settings) === 'tech';
  const [tab, setTab] = useState<UniversityItemType>('assignment');
  const [items, setItems] = useState<UniversityVideoItem[]>([]);
  const [learningPaths, setLearningPaths] = useState<LearningPath[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [videoSectionFilter, setVideoSectionFilter] = useState<VideoSectionFilter>('all');

  // Video player active item + chapter seek + live study notes synced with Notes
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [seekState, setSeekState] = useState<{ seconds: number | null; autoplay: boolean; tick: number }>({
    seconds: null,
    autoplay: false,
    tick: 0,
  });
  const [notesDraft, setNotesDraft] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [syncToNotes, setSyncToNotes] = useState(true);
  const [noteCategory, setNoteCategory] = useState<string>('');

  // Inline Video Sections & Quick Connect Section panel inside Video Studio
  const [newSecTitle, setNewSecTitle] = useState('');
  const [newSecTime, setNewSecTime] = useState('');
  const [pasteChaptersOpen, setPasteChaptersOpen] = useState(false);
  const [pasteChaptersText, setPasteChaptersText] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackedTodayMap, setTrackedTodayMap] = useState<Record<string, boolean>>({});
  const [relinkOpen, setRelinkOpen] = useState(false);
  const [relinkType, setRelinkType] = useState<LinkedEntityType | ''>('');
  const [relinkEntityId, setRelinkEntityId] = useState('');

  // Quick Connect Video modal for a University Project / Assignment / Presentation card
  const [connectTarget, setConnectTarget] = useState<UniversityVideoItem | null>(null);
  const [connectDraft, setConnectDraft] = useState<VideoDraft>(() => createEmptyVideoDraft());
  const [connectingBusy, setConnectingBusy] = useState(false);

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
  // Video connection fields inside Add/Edit modal
  const [formLinkedType, setFormLinkedType] = useState<LinkedEntityType | ''>('');
  const [formLinkedEntityId, setFormLinkedEntityId] = useState('');
  const [formAutoTrack, setFormAutoTrack] = useState(true);
  const [formSectionsText, setFormSectionsText] = useState('');
  const [itemVideoDraft, setItemVideoDraft] = useState<VideoDraft>(() => createEmptyVideoDraft());

  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadItems = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [uniRes, lpRes, projRes] = await Promise.all([
        api.get<UniversityVideoItem[]>('/api/university'),
        api.get<LearningPath[]>('/api/learning/paths', { page_size: 100 }).catch(() => []),
        api.get<Project[]>('/api/projects', { page_size: 100 }).catch(() => []),
      ]);
      setItems(Array.isArray(uniRes) ? uniRes : []);
      setLearningPaths(Array.isArray(lpRes) ? lpRes : []);
      setProjects(Array.isArray(projRes) ? projRes : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load University Hub');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  // Read optional ?tab=video&video=<id> query params
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const p = params.get('tab');
    const vid = params.get('video');
    if (p && ['assignment', 'presentation', 'project', 'video'].includes(p)) {
      setTab(p as UniversityItemType);
    }
    if (vid) {
      setTab('video');
      setActiveVideoId(vid);
    }
  }, []);

  const allVideos = useMemo(() => items.filter((i) => i.item_type === 'video'), [items]);
  const nonVideoUniItems = useMemo(() => items.filter((i) => i.item_type !== 'video'), [items]);

  const videosByUniItemId = useMemo(() => {
    const map = new Map<string, UniversityVideoItem[]>();
    for (const v of allVideos) {
      if (v.linked_entity_type === 'university_item' && v.linked_entity_id) {
        const list = map.get(v.linked_entity_id) ?? [];
        list.push(v);
        map.set(v.linked_entity_id, list);
      }
    }
    return map;
  }, [allVideos]);

  const counts = useMemo(() => {
    const assignments = items.filter((i) => i.item_type === 'assignment');
    const presentations = items.filter((i) => i.item_type === 'presentation');
    const uniProjects = items.filter((i) => i.item_type === 'project');
    return {
      assignment: assignments.length,
      assignmentPending: assignments.filter((a) => !['Submitted', 'Graded'].includes(a.status)).length,
      presentation: presentations.length,
      project: uniProjects.length,
      video: allVideos.length,
      videoWatched: allVideos.filter((v) => v.watched || v.status === 'Watched').length,
      videoLearning: allVideos.filter((v) => v.linked_entity_type === 'learning_path').length,
      videoProjects: allVideos.filter((v) => v.linked_entity_type === 'project').length,
      videoUni: allVideos.filter((v) => v.linked_entity_type === 'university_item').length,
      videoUnlinked: allVideos.filter((v) => !v.linked_entity_type).length,
    };
  }, [items, allVideos]);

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
      if (tab === 'video' && videoSectionFilter !== 'all') {
        if (videoSectionFilter === 'unlinked' && i.linked_entity_type) return false;
        if (videoSectionFilter !== 'unlinked' && i.linked_entity_type !== videoSectionFilter) return false;
      }
      if (courseFilter && i.course_name !== courseFilter) return false;
      if (q) {
        const hay = `${i.title} ${i.course_name} ${i.semester ?? ''} ${i.description ?? ''} ${i.linked_entity_title ?? ''} ${i.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, tab, videoSectionFilter, courseFilter, search]);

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
      setSeekState({ seconds: null, autoplay: false, tick: 0 });
      setRelinkOpen(false);
      setRelinkType(activeVideo.linked_entity_type ?? '');
      setRelinkEntityId(activeVideo.linked_entity_id ?? '');
    }
  }, [activeVideo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function resolveEntityTitle(type: LinkedEntityType | '', id: string): string {
    if (!type || !id) return '';
    if (type === 'learning_path') return learningPaths.find((x) => x.id === id)?.title ?? '';
    if (type === 'project') return projects.find((x) => x.id === id)?.name ?? '';
    return nonVideoUniItems.find((x) => x.id === id)?.title ?? '';
  }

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
    setFormLinkedType('');
    setFormLinkedEntityId('');
    setFormAutoTrack(true);
    setFormSectionsText('');
    setItemVideoDraft(createEmptyVideoDraft());
    setModalOpen(true);
  }

  function openEditModal(item: UniversityVideoItem) {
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
    setFormLinkedType(item.linked_entity_type ?? '');
    setFormLinkedEntityId(item.linked_entity_id ?? '');
    setFormAutoTrack(item.auto_track_daily !== false);
    setFormSectionsText(
      (item.video_sections ?? [])
        .map((s) => (s.timestamp ? `${s.timestamp} ${s.title}` : s.title))
        .join('\n'),
    );
    setItemVideoDraft(createEmptyVideoDraft());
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
      if (!youtubeUrl.trim() || !extractYouTubeId(youtubeUrl)) {
        toast.error('Valid YouTube URL required', 'Paste a link like https://www.youtube.com/watch?v=... or https://youtu.be/...');
        return;
      }
    }
    try {
      setBusy(true);
      const linkedTitle = formLinkedType && formLinkedEntityId ? resolveEntityTitle(formLinkedType, formLinkedEntityId) : null;

      // Preserve existing completion state for edited sections by matching title
      const existingItem = editingId ? items.find((x) => x.id === editingId) : null;
      const parsedSections =
        formType === 'video' && formSectionsText.trim()
          ? parseChapterLines(formSectionsText).map((p) => {
              const prev = existingItem?.video_sections?.find(
                (s) => s.title.trim().toLowerCase() === p.title.trim().toLowerCase(),
              );
              return {
                ...(prev?.id ? { id: prev.id } : {}),
                title: p.title,
                timestamp: p.timestamp ?? null,
                completed: prev?.completed ?? false,
                completed_at: prev?.completed_at ?? null,
              };
            })
          : formType === 'video'
            ? []
            : undefined;

      const payload: Record<string, unknown> = {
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
        auto_track_daily: formAutoTrack,
        ...(formType === 'video'
          ? {
              linked_entity_type: formLinkedType && formLinkedEntityId ? formLinkedType : null,
              linked_entity_id: formLinkedType && formLinkedEntityId ? formLinkedEntityId : null,
              linked_entity_title: linkedTitle || null,
              video_sections: parsedSections,
            }
          : {}),
        tags: tagsInput.split(',').map((s) => s.trim()).filter(Boolean),
      };

      let saved: UniversityVideoItem;
      if (editingId) {
        saved = await api.patch<UniversityVideoItem>(`/api/university/${editingId}`, payload);
        if (saved.item_type === 'video') setActiveVideoId(saved.id);
      } else {
        saved = await api.post<UniversityVideoItem>('/api/university', payload);
        setTab(saved.item_type);
        if (saved.item_type === 'video') setActiveVideoId(saved.id);
      }

      // If this is a Video connected to a section + Auto-Track enabled, ensure its Daily Tracker & entity sync!
      if (formType === 'video' && formLinkedType && formLinkedEntityId && formAutoTrack) {
        try {
          await connectVideoToEntityApi({
            entity_type: formLinkedType,
            entity_id: formLinkedEntityId,
            entity_title: linkedTitle || saved.title,
            course_name: saved.course_name,
            existing_video_id: saved.id,
            auto_track_daily: true,
            ensure_tracker: true,
          });
        } catch {
          /* non-blocking */
        }
      }

      // If this is a University Project / Assignment / Presentation and user attached a video, sync into Video Studio!
      let connectedUniVideo = false;
      if (formType !== 'video') {
        const hasNewYt = itemVideoDraft.mode === 'new' && Boolean(extractYouTubeId(itemVideoDraft.youtubeUrl));
        const hasExistingYt = itemVideoDraft.mode === 'existing' && Boolean(itemVideoDraft.existingVideoId);
        if (hasNewYt || hasExistingYt) {
          try {
            await connectVideoToEntityApi({
              entity_type: 'university_item',
              entity_id: saved.id,
              entity_title: saved.title,
              course_name: saved.course_name,
              existing_video_id: hasExistingYt ? itemVideoDraft.existingVideoId : null,
              youtube_url: hasNewYt ? itemVideoDraft.youtubeUrl : null,
              video_title: hasNewYt ? (itemVideoDraft.videoTitle.trim() || `${saved.title} — Video`) : null,
              sections: itemVideoDraft.sections,
              auto_track_daily: itemVideoDraft.autoTrackDaily,
              ensure_tracker: itemVideoDraft.autoTrackDaily,
              tags: saved.tags,
            });
            connectedUniVideo = true;
          } catch {
            /* non-blocking */
          }
        }
      }

      toast.success(
        editingId ? 'Item updated' : 'Added to University Hub',
        connectedUniVideo ? `${saved.title} · Video synced to Video Studio & Daily Tracker!` : saved.title,
      );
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
        const res = await syncVideoNoteApi(activeVideo.id, notesDraft, noteCategory || undefined);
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

  async function applyVideoSections(nextSections: VideoSection[], logToday = false) {
    if (!activeVideo) return;
    try {
      setTrackingBusy(true);
      const res = await trackVideoProgressApi(activeVideo.id, {
        video_sections: nextSections,
        log_today: logToday,
      });
      setItems((prev) => prev.map((it) => (it.id === activeVideo.id ? res.item : it)));
      if (res.tracker_checked_today) {
        setTrackedTodayMap((prev) => ({ ...prev, [activeVideo.id]: true }));
        toast.success(
          `Progress ${res.item.progress}% · Auto-tracked today!`,
          activeVideo.linked_entity_title
            ? `Synced "${activeVideo.linked_entity_title}" & Daily Tracker.`
            : 'Checked off today in Daily Tracker.',
        );
      }
      // Reload if connected to a university_item so University Projects tab progress stays fresh too
      if (activeVideo.linked_entity_type === 'university_item') {
        void loadItems();
      }
    } catch (err) {
      toast.error('Could not update video sections', err instanceof Error ? err.message : undefined);
    } finally {
      setTrackingBusy(false);
    }
  }

  async function toggleVideoSection(secId: string) {
    if (!activeVideo) return;
    const currentSections = activeVideo.video_sections ?? [];
    const next = currentSections.map((s) =>
      s.id === secId
        ? { ...s, completed: !s.completed, completed_at: !s.completed ? new Date().toISOString() : null }
        : s,
    );
    const turnedOn = next.find((s) => s.id === secId)?.completed ?? false;
    await applyVideoSections(next, turnedOn && activeVideo.auto_track_daily !== false);
  }

  async function addVideoSectionInline(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVideo || !newSecTitle.trim()) return;
    const next: VideoSection[] = [
      ...(activeVideo.video_sections ?? []),
      {
        id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: newSecTitle.trim(),
        timestamp: newSecTime.trim() || null,
        completed: false,
      },
    ];
    setNewSecTitle('');
    setNewSecTime('');
    await applyVideoSections(next, false);
  }

  async function importPastedChapters() {
    if (!activeVideo) return;
    const parsed = parseChapterLines(pasteChaptersText);
    if (!parsed.length) return;
    const added: VideoSection[] = parsed.map((p, idx) => ({
      id: `sec-${Date.now()}-${idx}`,
      title: p.title,
      timestamp: p.timestamp ?? null,
      completed: false,
    }));
    setPasteChaptersText('');
    setPasteChaptersOpen(false);
    await applyVideoSections([...(activeVideo.video_sections ?? []), ...added], false);
    toast.success(`Imported ${added.length} video chapter${added.length === 1 ? '' : 's'}`);
  }

  async function removeVideoSection(secId: string) {
    if (!activeVideo) return;
    await applyVideoSections(
      (activeVideo.video_sections ?? []).filter((s) => s.id !== secId),
      false,
    );
  }

  async function toggleWatched(video: UniversityVideoItem) {
    const nextWatched = !video.watched;
    try {
      setTrackingBusy(true);
      const res = await trackVideoProgressApi(video.id, {
        watched: nextWatched,
        log_today: nextWatched,
      });
      setItems((prev) => prev.map((it) => (it.id === video.id ? res.item : it)));
      if (res.tracker_checked_today) {
        setTrackedTodayMap((prev) => ({ ...prev, [video.id]: true }));
      }
      toast.success(
        nextWatched ? 'Marked 100% watched & tracked!' : 'Marked as unwatched',
        res.tracker_checked_today ? 'Connected section & Daily Tracker updated automatically.' : undefined,
      );
      if (video.linked_entity_type === 'university_item') void loadItems();
    } catch (err) {
      toast.error('Could not update video', err instanceof Error ? err.message : undefined);
    } finally {
      setTrackingBusy(false);
    }
  }

  async function handleLogWatchToday(video: UniversityVideoItem) {
    try {
      setTrackingBusy(true);
      const res = await trackVideoProgressApi(video.id, {
        log_today: true,
        study_minutes: video.linked_entity_type === 'learning_path' ? 30 : undefined,
      });
      setItems((prev) => prev.map((it) => (it.id === video.id ? res.item : it)));
      setTrackedTodayMap((prev) => ({ ...prev, [video.id]: true }));
      toast.success('Tracked today in Daily Tracker!', 'Keep the momentum going!');
    } catch (err) {
      toast.error('Could not log today', err instanceof Error ? err.message : undefined);
    } finally {
      setTrackingBusy(false);
    }
  }

  async function handleSaveRelink(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVideo) return;
    try {
      setTrackingBusy(true);
      if (!relinkType || !relinkEntityId) {
        const updated = await api.patch<UniversityVideoItem>(`/api/university/${activeVideo.id}`, {
          linked_entity_type: null,
          linked_entity_id: null,
          linked_entity_title: null,
        });
        setItems((prev) => prev.map((it) => (it.id === activeVideo.id ? updated : it)));
        toast.success('Video set to General (Unlinked)');
      } else {
        const entityTitle = resolveEntityTitle(relinkType, relinkEntityId);
        const res = await connectVideoToEntityApi({
          entity_type: relinkType,
          entity_id: relinkEntityId,
          entity_title: entityTitle || activeVideo.title,
          course_name: activeVideo.course_name,
          existing_video_id: activeVideo.id,
          auto_track_daily: activeVideo.auto_track_daily !== false,
          ensure_tracker: true,
        });
        setItems((prev) => prev.map((it) => (it.id === activeVideo.id ? res.video : it)));
        toast.success(`Connected to "${entityTitle}"!`, 'Progress & Daily Tracker synced automatically.');
      }
      setRelinkOpen(false);
      await loadItems();
    } catch (err) {
      toast.error('Could not update section link', err instanceof Error ? err.message : undefined);
    } finally {
      setTrackingBusy(false);
    }
  }

  async function handleQuickConnectUniItem(e: React.FormEvent) {
    e.preventDefault();
    if (!connectTarget) return;
    const hasNew = connectDraft.mode === 'new' && Boolean(extractYouTubeId(connectDraft.youtubeUrl));
    const hasExisting = connectDraft.mode === 'existing' && Boolean(connectDraft.existingVideoId);
    if (!hasNew && !hasExisting) {
      toast.error('Paste a valid YouTube URL or choose a video from Video Studio');
      return;
    }
    try {
      setConnectingBusy(true);
      const res = await connectVideoToEntityApi({
        entity_type: 'university_item',
        entity_id: connectTarget.id,
        entity_title: connectTarget.title,
        course_name: connectTarget.course_name,
        existing_video_id: hasExisting ? connectDraft.existingVideoId : null,
        youtube_url: hasNew ? connectDraft.youtubeUrl : null,
        video_title: hasNew ? (connectDraft.videoTitle.trim() || `${connectTarget.title} — Video`) : null,
        sections: connectDraft.sections,
        auto_track_daily: connectDraft.autoTrackDaily,
        ensure_tracker: connectDraft.autoTrackDaily,
        tags: connectTarget.tags,
      });
      toast.success('Video connected to University Hub!', 'Ready to watch & auto-track inside Video Studio.');
      setConnectTarget(null);
      setConnectDraft(createEmptyVideoDraft());
      await loadItems();
      setTab('video');
      setActiveVideoId(res.video.id);
    } catch (err) {
      toast.error('Could not connect video', err instanceof Error ? err.message : undefined);
    } finally {
      setConnectingBusy(false);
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

  function jumpVideoToTimestamp(ts?: string | null) {
    const secs = parseTimestampToSeconds(ts);
    if (secs === null) return;
    setSeekState((prev) => ({ seconds: secs, autoplay: true, tick: prev.tick + 1 }));
  }

  const previewYtId = extractYouTubeId(youtubeUrl);
  const activeVideoSections = activeVideo?.video_sections ?? [];
  const activeDoneSections = activeVideoSections.filter((s) => s.completed).length;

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
      subtitle="Store assignments, presentations, university projects, and watch connected YouTube videos with auto-tracking."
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
              Manage assignments, presentations, university projects, and watch connected YouTube videos that auto-track your Learning Paths, Projects &amp; Daily Tracker.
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

        {/* Connected Section Filter Pills for YouTube Video Studio */}
        {tab === 'video' && (
          <div className="d-flex flex-wrap align-items-center gap-2 mt-2 pt-2 border-top border-ayuob">
            <span className="small text-muted-ayuob fw-semibold me-1">Connected Section:</span>
            {([
              { key: 'all', label: 'All Videos', icon: 'bi-collection-play-fill', count: counts.video },
              { key: 'learning_path', label: 'Learning Paths', icon: 'bi-mortarboard-fill', count: counts.videoLearning },
              { key: 'project', label: 'Projects', icon: 'bi-folder-fill', count: counts.videoProjects },
              { key: 'university_item', label: 'University Projects', icon: 'bi-bank2', count: counts.videoUni },
              { key: 'unlinked', label: 'General', icon: 'bi-play-btn-fill', count: counts.videoUnlinked },
            ] as Array<{ key: VideoSectionFilter; label: string; icon: string; count: number }>).map((f) => (
              <button
                key={f.key}
                type="button"
                className={`filter-chip ${videoSectionFilter === f.key ? 'active' : ''}`}
                onClick={() => setVideoSectionFilter(f.key)}
              >
                <i className={`bi ${f.icon} me-1`} />
                {f.label} ({f.count})
              </button>
            ))}
          </div>
        )}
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
           TAB 4: CONNECTED YOUTUBE VIDEO STUDIO + CHAPTER AUTO-TRACKER
           ================================================================ */
        visible.length === 0 ? (
          <div className="dash-card">
            <div className="proj-empty-panel py-5">
              <div className="mb-2" style={{ color: '#dc2626', fontSize: '2.4rem' }}>
                <i className="bi bi-youtube" />
              </div>
              <h5 className="fw-bold mb-1">
                {videoSectionFilter === 'all'
                  ? 'Watch & Auto-Track YouTube videos inside AYUOB OS'
                  : 'No videos in this connected section yet'}
              </h5>
              <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 480 }}>
                Connect any YouTube video to a Learning Path, Project, or University Project — break it into timestamped sections and watch your progress &amp; Daily Tracker update automatically.
              </p>
              <div className="d-flex justify-content-center gap-2">
                {videoSectionFilter !== 'all' && (
                  <button type="button" className="proj-action-pill" onClick={() => setVideoSectionFilter('all')}>
                    Show All Videos
                  </button>
                )}
                <button type="button" className="proj-lime-btn" onClick={() => openNewModal('video')}>
                  <i className="bi bi-plus-lg" />
                  <span>Add YouTube Video</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="row g-3 align-items-start">
            {/* Left 8 Cols: Active Embedded YouTube Theater Player + Sections Auto-Tracker + Notes */}
            <div className="col-12 col-xl-8 d-flex flex-column gap-3">
              {activeVideo && (
                <>
                  <div className="dash-card p-0 overflow-hidden">
                    <div className="yt-player-frame">
                      {activeVideo.youtube_id ? (
                        <iframe
                          key={`${activeVideo.youtube_id}-${seekState.tick}`}
                          src={buildYouTubeEmbedUrl(activeVideo.youtube_id, seekState.seconds, seekState.autoplay)}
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
                      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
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
                              {activeVideo.progress}% · {activeVideo.watched ? 'Watched' : activeVideo.status}
                            </span>
                          </div>
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2">
                          {isTechUser && (
                            <a
                              href={`/learning/code?video=${activeVideo.id}`}
                              className="proj-action-pill text-decoration-none"
                              title="Open this video side-by-side with AYUOB OS Code Studio"
                            >
                              <i className="bi bi-layout-split text-primary" />
                              <span>Code Side-by-Side</span>
                            </a>
                          )}
                          <button
                            type="button"
                            className="proj-soft-lime-btn"
                            disabled={trackingBusy}
                            onClick={() => void handleLogWatchToday(activeVideo)}
                          >
                            <i className="bi bi-calendar2-check-fill" />
                            <span>{trackedTodayMap[activeVideo.id] ? 'Tracked Today ✓' : 'Log Watch Today'}</span>
                          </button>
                          <button
                            type="button"
                            className={activeVideo.watched ? 'proj-action-pill' : 'proj-lime-btn'}
                            disabled={trackingBusy}
                            onClick={() => void toggleWatched(activeVideo)}
                          >
                            <i className={`bi ${activeVideo.watched ? 'bi-check-circle-fill text-success' : 'bi-check2-all'}`} />
                            <span>{activeVideo.watched ? 'Watched' : 'Mark 100%'}</span>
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

                      {/* Connected Section Banner (Learning Path / Project / University Project) */}
                      <div className="yt-connected-banner mb-3">
                        <div className="d-flex flex-wrap align-items-center gap-2 min-w-0">
                          {activeVideo.linked_entity_type && activeVideo.linked_entity_title ? (() => {
                            const meta = linkedEntityMeta(activeVideo.linked_entity_type);
                            const targetHref = meta.hrefFor(activeVideo.linked_entity_id);
                            return (
                              <>
                                <span
                                  className="proj-meta-pill"
                                  style={{ background: meta.bg, color: meta.color, fontSize: '0.73rem' }}
                                >
                                  <i className={`bi ${meta.icon}`} />
                                  {meta.label}
                                </span>
                                {activeVideo.linked_entity_type === 'university_item' ? (
                                  <button
                                    type="button"
                                    className="btn btn-link btn-sm p-0 fw-bold text-decoration-none text-reset"
                                    onClick={() => setTab('project')}
                                  >
                                    {activeVideo.linked_entity_title} →
                                  </button>
                                ) : (
                                  <a href={targetHref} className="fw-bold small text-decoration-none text-reset">
                                    {activeVideo.linked_entity_title} →
                                  </a>
                                )}
                                <span
                                  className="badge rounded-pill"
                                  style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.66rem' }}
                                >
                                  <i className="bi bi-arrow-repeat me-1" />
                                  Auto-Sync ON
                                </span>
                              </>
                            );
                          })() : (
                            <span className="small text-muted-ayuob">
                              <i className="bi bi-link-45deg me-1" />
                              Not connected to a Learning Path, Project, or University Project yet.
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          className="proj-action-pill py-1 px-2"
                          style={{ fontSize: '0.73rem' }}
                          onClick={() => setRelinkOpen((v) => !v)}
                        >
                          <i className="bi bi-diagram-3-fill text-primary" />
                          <span>{relinkOpen ? 'Cancel' : activeVideo.linked_entity_id ? 'Change Section' : 'Connect to Section'}</span>
                        </button>
                      </div>

                      {relinkOpen && (
                        <form onSubmit={handleSaveRelink} className="p-3 rounded-3 border border-ayuob bg-body mb-3">
                          <div className="row g-2 align-items-end">
                            <div className="col-12 col-md-4">
                              <label className="form-label small fw-semibold mb-1">Section Type</label>
                              <select
                                className="form-select form-select-sm"
                                value={relinkType}
                                onChange={(e) => {
                                  setRelinkType(e.target.value as LinkedEntityType | '');
                                  setRelinkEntityId('');
                                }}
                              >
                                <option value="">None (General Video)</option>
                                <option value="learning_path">Learning Path ({learningPaths.length})</option>
                                <option value="project">Project ({projects.length})</option>
                                <option value="university_item">University Project / Item ({nonVideoUniItems.length})</option>
                              </select>
                            </div>
                            <div className="col-12 col-md-5">
                              <label className="form-label small fw-semibold mb-1">Choose Item</label>
                              <select
                                className="form-select form-select-sm"
                                disabled={!relinkType}
                                value={relinkEntityId}
                                onChange={(e) => setRelinkEntityId(e.target.value)}
                              >
                                <option value="">— Select —</option>
                                {relinkType === 'learning_path' &&
                                  learningPaths.map((lp) => (
                                    <option key={lp.id} value={lp.id}>{lp.title} ({lp.category})</option>
                                  ))}
                                {relinkType === 'project' &&
                                  projects.map((pr) => (
                                    <option key={pr.id} value={pr.id}>{pr.name} ({pr.category})</option>
                                  ))}
                                {relinkType === 'university_item' &&
                                  nonVideoUniItems.map((ui) => (
                                    <option key={ui.id} value={ui.id}>
                                      [{ui.item_type}] {ui.title} ({ui.course_name})
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <div className="col-12 col-md-3">
                              <button type="submit" className="proj-lime-btn w-100 justify-content-center py-1" disabled={trackingBusy}>
                                <i className="bi bi-check-lg" />
                                <span>Save Link</span>
                              </button>
                            </div>
                          </div>
                        </form>
                      )}

                      {activeVideo.description && (
                        <p className="small text-muted-ayuob mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                          {activeVideo.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Interactive Video Sections / Chapters & Auto-Tracker */}
                  <div className="dash-card">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                      <div className="d-flex flex-wrap align-items-center gap-2 fw-bold">
                        <i className="bi bi-list-check text-success" />
                        <span>Video Sections &amp; Auto-Tracker</span>
                        {activeVideoSections.length > 0 && (
                          <span className="badge rounded-pill bg-success-subtle text-success-emphasis" style={{ fontSize: '0.72rem' }}>
                            {activeDoneSections} / {activeVideoSections.length} ({activeVideo.progress}%)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                        onClick={() => setPasteChaptersOpen((v) => !v)}
                      >
                        <i className="bi bi-clipboard-plus me-1" />
                        {pasteChaptersOpen ? 'Hide Paste' : 'Paste YouTube Chapters'}
                      </button>
                    </div>

                    <div className="proj-detail-progress-track mb-3" style={{ height: 7 }}>
                      <div className="proj-detail-progress-fill" style={{ width: `${activeVideo.progress}%` }} />
                    </div>

                    {activeVideoSections.length > 0 ? (
                      <div className="d-flex flex-column gap-2 mb-3">
                        {activeVideoSections.map((sec) => {
                          const hasTs = parseTimestampToSeconds(sec.timestamp) !== null;
                          return (
                            <div key={sec.id} className={`yt-section-row ${sec.completed ? 'is-done' : ''}`}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0 flex-shrink-0"
                                checked={sec.completed}
                                disabled={trackingBusy}
                                aria-label={`Complete ${sec.title}`}
                                onChange={() => void toggleVideoSection(sec.id)}
                              />
                              {sec.timestamp && (
                                <button
                                  type="button"
                                  className="yt-ts-btn"
                                  disabled={!hasTs}
                                  title={hasTs ? `Jump video to ${sec.timestamp}` : sec.timestamp}
                                  onClick={() => jumpVideoToTimestamp(sec.timestamp)}
                                >
                                  <i className="bi bi-play-fill" />
                                  {sec.timestamp}
                                </button>
                              )}
                              <span
                                className={`flex-grow-1 small fw-semibold ${sec.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}
                                style={{ cursor: 'pointer' }}
                                onClick={() => void toggleVideoSection(sec.id)}
                              >
                                {sec.title}
                              </span>
                              <button
                                type="button"
                                className="btn btn-sm p-0 border-0 text-muted-ayuob"
                                aria-label={`Remove ${sec.title}`}
                                onClick={() => void removeVideoSection(sec.id)}
                              >
                                <i className="bi bi-x" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="small text-muted-ayuob mb-3">
                        Add timestamped sections (e.g. <code>00:00 Intro</code>, <code>15:20 Functions</code>) to jump straight to any chapter and automatically update your connected section &amp; Daily Tracker when checked off.
                      </p>
                    )}

                    {pasteChaptersOpen ? (
                      <div className="mb-2">
                        <textarea
                          rows={4}
                          className="form-control form-control-sm mb-2"
                          placeholder={'Paste chapters from YouTube description, one per line:\n00:00 Setup & Overview\n12:40 Core Concepts\n29:15 Build Project'}
                          value={pasteChaptersText}
                          onChange={(e) => setPasteChaptersText(e.target.value)}
                        />
                        <div className="d-flex justify-content-end gap-2">
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPasteChaptersOpen(false)}>
                            Cancel
                          </button>
                          <button type="button" className="proj-lime-btn py-1" onClick={() => void importPastedChapters()}>
                            <i className="bi bi-magic" />
                            <span>Import Chapters</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={addVideoSectionInline} className="row g-2">
                        <div className="col-4 col-sm-3 col-md-2">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="00:00"
                            value={newSecTime}
                            onChange={(e) => setNewSecTime(e.target.value)}
                          />
                        </div>
                        <div className="col-8 col-sm-6 col-md-8">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Add video section / chapter title…"
                            value={newSecTitle}
                            onChange={(e) => setNewSecTitle(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-sm-3 col-md-2">
                          <button type="submit" className="btn btn-sm btn-outline-primary w-100 fw-semibold" disabled={trackingBusy}>
                            + Add
                          </button>
                        </div>
                      </form>
                    )}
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

            {/* Right 4 Cols: Video Playlist with Connected Section Badges */}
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

                <div className="d-flex flex-column gap-2" style={{ maxHeight: 680, overflowY: 'auto' }}>
                  {visible.map((vid) => {
                    const isPlaying = activeVideo?.id === vid.id;
                    const isChecked = selection.isSelected(vid.id);
                    const thumb = vid.youtube_id ? youtubeThumbUrl(vid.youtube_id) : null;
                    const entMeta = vid.linked_entity_type ? linkedEntityMeta(vid.linked_entity_type) : null;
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
                          {entMeta && vid.linked_entity_title ? (
                            <div className="d-flex align-items-center gap-1 mt-1">
                              <span
                                className="badge rounded-pill text-truncate"
                                style={{ background: entMeta.bg, color: entMeta.color, fontSize: '0.6rem', maxWidth: '100%' }}
                              >
                                <i className={`bi ${entMeta.icon} me-1`} />
                                {vid.linked_entity_title}
                              </span>
                            </div>
                          ) : (
                            <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>
                              {vid.course_name}
                            </div>
                          )}
                          <div className="d-flex align-items-center gap-2 mt-1">
                            <div className="progress flex-grow-1" style={{ height: 4 }}>
                              <div
                                className="progress-bar"
                                style={{ width: `${vid.progress}%`, backgroundColor: vid.watched ? '#22c55e' : '#3b82f6' }}
                              />
                            </div>
                            <span className="fw-bold text-muted-ayuob" style={{ fontSize: '0.64rem' }}>
                              {vid.progress}%
                            </span>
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
              Store your university {activeSingular.toLowerCase()}s with course names, due dates, grades, files, and connected YouTube videos that auto-track your progress.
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
            const linkedVids = videosByUniItemId.get(item.id) ?? [];
            const primaryVid = linkedVids[0] ?? null;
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

                  {/* Connected Video Mini Strip on University Project / Assignment / Presentation Card */}
                  {primaryVid && primaryVid.youtube_id && (
                    <button
                      type="button"
                      className="yt-playlist-item text-start w-100 mb-3"
                      onClick={() => {
                        setVideoSectionFilter('all');
                        setTab('video');
                        setActiveVideoId(primaryVid.id);
                      }}
                    >
                      <div className="yt-thumb-box" style={{ width: 68, height: 40 }}>
                        <img src={youtubeThumbUrl(primaryVid.youtube_id)} alt={primaryVid.title} />
                        <span className="yt-playing-badge" style={{ fontSize: '1rem' }}>
                          <i className="bi bi-play-fill" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-grow-1">
                        <div className="fw-bold text-truncate text-body" style={{ fontSize: '0.74rem' }}>
                          {primaryVid.title}
                        </div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>
                          {linkedVids.length > 1 ? `${linkedVids.length} videos · ` : ''}
                          {primaryVid.progress}% watched · Watch in Studio →
                        </div>
                      </div>
                    </button>
                  )}

                  {/* Attached File / External Link / Connect Video shortcut */}
                  <div className="d-flex flex-wrap gap-2 mt-auto pt-2 border-top border-ayuob">
                    {item.file_path && (
                      <button
                        type="button"
                        className="proj-soft-lime-btn py-1"
                        onClick={() => void openPrivateFile(item.file_path!, item.file_name)}
                      >
                        <i className="bi bi-file-earmark-arrow-down-fill" />
                        <span className="text-truncate" style={{ maxWidth: 130 }}>{item.file_name || 'Open File'}</span>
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
                        <span>Link</span>
                      </a>
                    )}
                    <button
                      type="button"
                      className="proj-action-pill py-1 px-2"
                      style={{ fontSize: '0.73rem' }}
                      onClick={() => {
                        setConnectTarget(item);
                        setConnectDraft(createEmptyVideoDraft());
                      }}
                    >
                      <i className="bi bi-youtube text-danger" />
                      <span>{primaryVid ? '+ Video' : 'Connect Video'}</span>
                    </button>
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

      {/* Quick Connect Video to University Item Modal */}
      <Modal
        open={Boolean(connectTarget)}
        onClose={() => setConnectTarget(null)}
        title={connectTarget ? `Connect Video to "${connectTarget.title}"` : 'Connect Video'}
        size="lg"
      >
        {connectTarget && (
          <form onSubmit={handleQuickConnectUniItem}>
            <VideoConnectorPanel
              value={connectDraft}
              onChange={setConnectDraft}
              existingVideos={allVideos}
              contextLabel="University Project"
              showSectionsEditor
            />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary rounded-pill px-3" onClick={() => setConnectTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="proj-lime-btn" disabled={connectingBusy}>
                <i className="bi bi-youtube" />
                <span>{connectingBusy ? 'Connecting…' : 'Connect & Open in Studio'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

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
                    ? 'e.g. Learn Python in 60 Minutes — Full Course'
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
              <>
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
                        src={youtubeThumbUrl(previewYtId)}
                        alt="YouTube preview"
                        style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 8 }}
                      />
                      <div className="small">
                        <div className="fw-bold text-success"><i className="bi bi-check-circle-fill me-1" />Valid YouTube Video detected</div>
                        <div className="text-muted-ayuob">Ready to play &amp; auto-track inside AYUOB OS Video Studio.</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Connect Video directly to Learning Path, Project, or University Project */}
                <div className="col-md-5">
                  <label className="form-label small fw-semibold" htmlFor="uni-link-type">Connect to Section</label>
                  <select
                    id="uni-link-type"
                    className="form-select"
                    value={formLinkedType}
                    onChange={(e) => {
                      setFormLinkedType(e.target.value as LinkedEntityType | '');
                      setFormLinkedEntityId('');
                    }}
                  >
                    <option value="">General (Unlinked)</option>
                    <option value="learning_path">Learning Path ({learningPaths.length})</option>
                    <option value="project">Project ({projects.length})</option>
                    <option value="university_item">University Project / Item ({nonVideoUniItems.length})</option>
                  </select>
                </div>

                <div className="col-md-7">
                  <label className="form-label small fw-semibold" htmlFor="uni-link-ent">Choose Connected Item</label>
                  <select
                    id="uni-link-ent"
                    className="form-select"
                    disabled={!formLinkedType}
                    value={formLinkedEntityId}
                    onChange={(e) => setFormLinkedEntityId(e.target.value)}
                  >
                    <option value="">— Select —</option>
                    {formLinkedType === 'learning_path' &&
                      learningPaths.map((lp) => (
                        <option key={lp.id} value={lp.id}>{lp.title} ({lp.category})</option>
                      ))}
                    {formLinkedType === 'project' &&
                      projects.map((pr) => (
                        <option key={pr.id} value={pr.id}>{pr.name} ({pr.category})</option>
                      ))}
                    {formLinkedType === 'university_item' &&
                      nonVideoUniItems.map((ui) => (
                        <option key={ui.id} value={ui.id}>
                          [{ui.item_type}] {ui.title} ({ui.course_name})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="col-12">
                  <label className="form-label small fw-semibold" htmlFor="uni-sections">
                    Video Sections / Chapters <span className="text-muted fw-normal">(Optional — one per line, e.g. 00:00 Intro)</span>
                  </label>
                  <textarea
                    id="uni-sections"
                    rows={3}
                    className="form-control"
                    placeholder={'00:00 Introduction\n12:30 Core Walkthrough\n28:00 Practice Project'}
                    value={formSectionsText}
                    onChange={(e) => setFormSectionsText(e.target.value)}
                  />
                </div>

                <div className="col-12">
                  <label className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0 small fw-semibold" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      checked={formAutoTrack}
                      onChange={(e) => setFormAutoTrack(e.target.checked)}
                    />
                    <span>Auto-track video &amp; sections in Daily Tracker</span>
                  </label>
                </div>
              </>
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

                {/* Connect YouTube Video right inside University Project / Assignment / Presentation Modal */}
                <div className="col-12">
                  <label className="form-label small fw-semibold mb-1">
                    <i className="bi bi-youtube text-danger me-1" />
                    Connect YouTube Video &amp; Auto-Track <span className="text-muted fw-normal">(Optional)</span>
                  </label>
                  <VideoConnectorPanel
                    value={itemVideoDraft}
                    onChange={setItemVideoDraft}
                    existingVideos={allVideos}
                    contextLabel={activeSingular}
                    showSectionsEditor
                    compact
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
