import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildYouTubeEmbedUrl,
  connectVideoToEntityApi,
  createEmptyVideoDraft,
  extractYouTubeId,
  fetchUserVideos,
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
import { api } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { resolveLearningTrack } from '../../features/learning/learningTracks';
import { useToast } from '../ui/Toast';
import VideoConnectorPanel from './VideoConnectorPanel';

interface Props {
  entityType: LinkedEntityType;
  entityId: string;
  entityTitle: string;
  courseName?: string;
  defaultSections?: string[];
  /** Optional callback fired whenever video progress or linked entity changes so parent can refresh progress bar */
  onProgressSynced?: (syncedProgress: number | null) => void;
  /** Compact layout inside modals or side panels */
  compact?: boolean;
}

export default function LinkedVideosWidget({
  entityType,
  entityId,
  entityTitle,
  courseName,
  defaultSections = [],
  onProgressSynced,
  compact = false,
}: Props) {
  const toast = useToast();
  const { profile, settings } = useAuth();
  const isTechUser = resolveLearningTrack(profile, settings) === 'tech';
  const [videos, setVideos] = useState<UniversityVideoItem[]>([]);
  const [allVideos, setAllVideos] = useState<UniversityVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [seekState, setSeekState] = useState<{ seconds: number | null; autoplay: boolean; tick: number }>({
    seconds: null,
    autoplay: false,
    tick: 0,
  });

  // Connect new/existing video drawer
  const [connectOpen, setConnectOpen] = useState(false);
  const [draft, setDraft] = useState<VideoDraft>(() => createEmptyVideoDraft());
  const [connecting, setConnecting] = useState(false);

  // Sections inline editor
  const [newSecTitle, setNewSecTitle] = useState('');
  const [newSecTime, setNewSecTime] = useState('');
  const [pasteChaptersOpen, setPasteChaptersOpen] = useState(false);
  const [pasteChaptersText, setPasteChaptersText] = useState('');
  const [savingTrack, setSavingTrack] = useState(false);
  const [trackedTodayMap, setTrackedTodayMap] = useState<Record<string, boolean>>({});

  // Quick notes synced to /notes
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const loadVideos = useCallback(async () => {
    try {
      setLoading(true);
      const all = await fetchUserVideos();
      setAllVideos(all);
      const matched = all.filter((v) => v.linked_entity_type === entityType && v.linked_entity_id === entityId);
      setVideos(matched);
      setActiveId((prev) => (prev && matched.some((m) => m.id === prev) ? prev : matched[0]?.id ?? null));
    } catch {
      setVideos([]);
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  useEffect(() => {
    void loadVideos();
  }, [loadVideos]);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeId) ?? videos[0] ?? null,
    [videos, activeId],
  );

  useEffect(() => {
    setSeekState({ seconds: null, autoplay: false, tick: 0 });
    setNotesDraft(activeVideo?.study_notes ?? '');
  }, [activeVideo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections: VideoSection[] = activeVideo?.video_sections ?? [];
  const doneCount = sections.filter((s) => s.completed).length;

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    if (draft.mode === 'existing' && !draft.existingVideoId) {
      toast.error('Please pick a video from Video Studio');
      return;
    }
    if (draft.mode === 'new' && !extractYouTubeId(draft.youtubeUrl)) {
      toast.error('Please paste a valid YouTube video URL');
      return;
    }
    try {
      setConnecting(true);
      const seededSections =
        draft.sections.length > 0
          ? draft.sections
          : defaultSections.map((title) => ({ title }));

      const res = await connectVideoToEntityApi({
        entity_type: entityType,
        entity_id: entityId,
        entity_title: entityTitle,
        course_name: courseName || entityTitle,
        existing_video_id: draft.mode === 'existing' ? draft.existingVideoId : null,
        youtube_url: draft.mode === 'new' ? draft.youtubeUrl : null,
        video_title: draft.mode === 'new' ? draft.videoTitle || null : null,
        sections: seededSections,
        auto_track_daily: draft.autoTrackDaily,
        ensure_tracker: draft.autoTrackDaily,
      });

      toast.success(
        'Video connected & synced!',
        res.tracker_created
          ? 'Added to Video Studio & created automatic Daily Tracker row.'
          : 'Connected to Video Studio with automatic progress tracking.',
      );
      setDraft(createEmptyVideoDraft());
      setConnectOpen(false);
      await loadVideos();
      setActiveId(res.video.id);
    } catch (err) {
      toast.error('Could not connect video', err instanceof Error ? err.message : undefined);
    } finally {
      setConnecting(false);
    }
  }

  async function applySectionsUpdate(nextSections: VideoSection[], logToday = false) {
    if (!activeVideo) return;
    try {
      setSavingTrack(true);
      const res = await trackVideoProgressApi(activeVideo.id, {
        video_sections: nextSections,
        log_today: logToday,
      });
      setVideos((prev) => prev.map((v) => (v.id === activeVideo.id ? res.item : v)));
      if (res.tracker_checked_today) {
        setTrackedTodayMap((prev) => ({ ...prev, [activeVideo.id]: true }));
        toast.success(
          `Progress ${res.item.progress}% · Auto-tracked today!`,
          'Daily Tracker & section progress updated automatically.',
        );
      }
      onProgressSynced?.(res.synced_entity_progress);
    } catch (err) {
      toast.error('Could not update video progress', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingTrack(false);
    }
  }

  async function toggleSection(secId: string) {
    if (!activeVideo) return;
    const next = sections.map((s) =>
      s.id === secId
        ? { ...s, completed: !s.completed, completed_at: !s.completed ? new Date().toISOString() : null }
        : s,
    );
    const turnedOn = next.find((s) => s.id === secId)?.completed ?? false;
    await applySectionsUpdate(next, turnedOn && activeVideo.auto_track_daily !== false);
  }

  async function addSectionInline(e: React.FormEvent) {
    e.preventDefault();
    const clean = newSecTitle.trim();
    if (!clean || !activeVideo) return;
    const next: VideoSection[] = [
      ...sections,
      {
        id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: clean,
        timestamp: newSecTime.trim() || null,
        completed: false,
      },
    ];
    setNewSecTitle('');
    setNewSecTime('');
    await applySectionsUpdate(next, false);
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
    await applySectionsUpdate([...sections, ...added], false);
    toast.success(`Added ${added.length} video chapter${added.length === 1 ? '' : 's'}`);
  }

  async function removeSection(secId: string) {
    await applySectionsUpdate(
      sections.filter((s) => s.id !== secId),
      false,
    );
  }

  async function handleLogWatchToday() {
    if (!activeVideo) return;
    try {
      setSavingTrack(true);
      const res = await trackVideoProgressApi(activeVideo.id, {
        log_today: true,
        study_minutes: entityType === 'learning_path' ? 30 : undefined,
      });
      setVideos((prev) => prev.map((v) => (v.id === activeVideo.id ? res.item : v)));
      setTrackedTodayMap((prev) => ({ ...prev, [activeVideo.id]: true }));
      toast.success('Watch session logged & ticked in Daily Tracker!', 'Today is now marked complete.');
      onProgressSynced?.(res.synced_entity_progress);
    } catch (err) {
      toast.error('Could not log session', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingTrack(false);
    }
  }

  async function handleToggleWatched() {
    if (!activeVideo) return;
    try {
      setSavingTrack(true);
      const nextWatched = !activeVideo.watched;
      const res = await trackVideoProgressApi(activeVideo.id, {
        watched: nextWatched,
        log_today: nextWatched,
      });
      setVideos((prev) => prev.map((v) => (v.id === activeVideo.id ? res.item : v)));
      if (res.tracker_checked_today) {
        setTrackedTodayMap((prev) => ({ ...prev, [activeVideo.id]: true }));
      }
      toast.success(
        nextWatched ? 'Video marked 100% watched & tracked!' : 'Video reset to To Watch',
        res.tracker_checked_today ? 'Progress & Daily Tracker updated automatically.' : undefined,
      );
      onProgressSynced?.(res.synced_entity_progress);
    } catch (err) {
      toast.error('Could not update watched state', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingTrack(false);
    }
  }

  async function handleUnlinkVideo(vid: UniversityVideoItem) {
    try {
      await api.patch(`/api/university/${vid.id}`, {
        linked_entity_type: null,
        linked_entity_id: null,
        linked_entity_title: null,
      });
      toast.success('Video unlinked from this section', 'The video remains safely in Video Studio.');
      await loadVideos();
    } catch (err) {
      toast.error('Could not unlink video', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveVideoNote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVideo) return;
    try {
      setSavingNotes(true);
      const res = await syncVideoNoteApi(activeVideo.id, notesDraft);
      setVideos((prev) => prev.map((v) => (v.id === activeVideo.id ? res.item : v)));
      toast.success(res.created ? 'Saved directly into Notes!' : 'Updated in Notes!');
    } catch (err) {
      toast.error('Could not save note', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingNotes(false);
    }
  }

  function jumpToTimestamp(ts?: string | null) {
    const secs = parseTimestampToSeconds(ts);
    if (secs === null) return;
    setSeekState((prev) => ({ seconds: secs, autoplay: true, tick: prev.tick + 1 }));
  }

  const contextLabel =
    entityType === 'learning_path' ? 'Learning Path' : entityType === 'project' ? 'Project' : 'University Project';

  if (loading) {
    return (
      <div className="dash-card p-4 text-center text-muted-ayuob small">
        <span className="spinner-border spinner-border-sm me-2" />
        Loading connected videos…
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      {/* Header Bar */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="d-flex align-items-center gap-2">
          <span
            className="rounded-3 d-inline-flex align-items-center justify-content-center"
            style={{ width: 34, height: 34, background: '#fee2e2', color: '#dc2626' }}
          >
            <i className="bi bi-youtube fs-5" />
          </span>
          <div>
            <div className="fw-bold small">
              Connected Videos ({videos.length})
            </div>
            <div className="text-muted-ayuob" style={{ fontSize: '0.73rem' }}>
              Watch right here, check off chapters, and auto-track progress in Daily Tracker.
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {activeVideo && isTechUser && (
            <a
              href={`/learning/code?video=${activeVideo.id}`}
              className="proj-action-pill text-decoration-none"
              title="Practice this video course side-by-side in Code Studio"
            >
              <i className="bi bi-layout-split text-primary" />
              <span>Code Side-by-Side</span>
            </a>
          )}
          {activeVideo && (
            <a
              href={`/university?tab=video&video=${activeVideo.id}`}
              className="proj-action-pill text-decoration-none"
            >
              <i className="bi bi-collection-play-fill text-danger" />
              <span>Video Studio →</span>
            </a>
          )}
          <button
            type="button"
            className="proj-lime-btn"
            onClick={() => setConnectOpen((v) => !v)}
          >
            <i className={`bi ${connectOpen ? 'bi-x-lg' : 'bi-plus-lg'}`} />
            <span>{connectOpen ? 'Close' : 'Connect Video'}</span>
          </button>
        </div>
      </div>

      {/* Connect Video Drawer */}
      {connectOpen && (
        <form onSubmit={handleConnect} className="dash-card p-3">
          <div className="fw-bold small mb-2">
            Connect a YouTube Video to &ldquo;{entityTitle}&rdquo;
          </div>
          <VideoConnectorPanel
            value={draft}
            onChange={setDraft}
            existingVideos={allVideos}
            contextLabel={contextLabel}
            showSectionsEditor
            compact
          />
          <div className="d-flex justify-content-end gap-2 mt-3">
            <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-3" onClick={() => setConnectOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="proj-lime-btn" disabled={connecting}>
              <i className="bi bi-link-45deg" />
              <span>{connecting ? 'Connecting…' : 'Connect & Sync Video'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {videos.length === 0 ? (
        <div className="dash-card">
          <div className="proj-empty-panel py-4">
            <div className="mb-2" style={{ color: '#dc2626', fontSize: '2rem' }}>
              <i className="bi bi-play-btn-fill" />
            </div>
            <h6 className="fw-bold mb-1">No video connected to this {contextLabel.toLowerCase()} yet</h6>
            <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 420 }}>
              Connect a YouTube tutorial, course lecture, or project walkthrough — it will appear in Video Studio and automatically track your sections &amp; Daily Tracker.
            </p>
            {!connectOpen && (
              <button type="button" className="proj-lime-btn" onClick={() => setConnectOpen(true)}>
                <i className="bi bi-youtube" />
                <span>Connect YouTube Video</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        activeVideo && (
          <div className="row g-3 align-items-start">
            {/* Video Player + Sections */}
            <div className={videos.length > 1 && !compact ? 'col-12 col-xl-8 d-flex flex-column gap-3' : 'col-12 d-flex flex-column gap-3'}>
              <div className="dash-card p-0 overflow-hidden">
                {activeVideo.youtube_id && (
                  <div className="yt-player-frame">
                    <iframe
                      key={`${activeVideo.youtube_id}-${seekState.tick}`}
                      src={buildYouTubeEmbedUrl(activeVideo.youtube_id, seekState.seconds, seekState.autoplay)}
                      title={activeVideo.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                )}

                <div className="p-3">
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                    <div className="min-w-0">
                      <h6 className="fw-bold mb-1">{activeVideo.title}</h6>
                      <div className="d-flex flex-wrap align-items-center gap-2 small">
                        <span
                          className="proj-meta-pill"
                          style={{
                            background: activeVideo.watched ? '#dcfce7' : '#dbeafe',
                            color: activeVideo.watched ? '#15803d' : '#1d4ed8',
                            fontSize: '0.7rem',
                            padding: '2px 10px',
                          }}
                        >
                          <i className={`bi ${activeVideo.watched ? 'bi-check-circle-fill' : 'bi-play-circle-fill'}`} />
                          {activeVideo.progress}% Complete
                        </span>
                        {activeVideo.auto_track_daily !== false && (
                          <span
                            className="proj-meta-pill"
                            style={{ background: '#ecfccb', color: '#3f6212', fontSize: '0.7rem', padding: '2px 10px' }}
                          >
                            <i className="bi bi-calendar2-check-fill" />
                            {trackedTodayMap[activeVideo.id] ? 'Tracked Today ✓' : 'Daily Auto-Track ON'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <button
                        type="button"
                        className="proj-soft-lime-btn py-1"
                        disabled={savingTrack}
                        onClick={() => void handleLogWatchToday()}
                      >
                        <i className="bi bi-calendar-check-fill" />
                        <span>{trackedTodayMap[activeVideo.id] ? 'Tracked Today ✓' : 'Log Watch Today'}</span>
                      </button>
                      <button
                        type="button"
                        className={activeVideo.watched ? 'proj-action-pill py-1' : 'proj-lime-btn py-1'}
                        disabled={savingTrack}
                        onClick={() => void handleToggleWatched()}
                      >
                        <i className={`bi ${activeVideo.watched ? 'bi-check-circle-fill text-success' : 'bi-check2-all'}`} />
                        <span>{activeVideo.watched ? 'Watched' : 'Mark 100%'}</span>
                      </button>
                      <button
                        type="button"
                        className="proj-action-pill py-1"
                        onClick={() => setNotesOpen((v) => !v)}
                      >
                        <i className="bi bi-journal-text text-primary" />
                        <span>{notesOpen ? 'Hide Notes' : 'Video Notes'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary rounded-pill px-2"
                        title="Unlink video from this item (keeps video in Video Studio)"
                        onClick={() => void handleUnlinkVideo(activeVideo)}
                      >
                        <i className="bi bi-link-45deg" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="proj-detail-progress-track mb-3" style={{ height: 7 }}>
                    <div className="proj-detail-progress-fill" style={{ width: `${activeVideo.progress}%` }} />
                  </div>

                  {/* Interactive Video Sections / Chapters */}
                  <div className="p-3 rounded-4 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                      <div className="small fw-bold d-flex align-items-center gap-2">
                        <i className="bi bi-list-check text-success" />
                        <span>
                          Video Sections &amp; Auto-Tracker
                          {sections.length > 0 && ` (${doneCount}/${sections.length})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                        style={{ fontSize: '0.74rem' }}
                        onClick={() => setPasteChaptersOpen((v) => !v)}
                      >
                        <i className="bi bi-clipboard-plus me-1" />
                        {pasteChaptersOpen ? 'Close Paste' : 'Paste Chapters'}
                      </button>
                    </div>

                    {sections.length > 0 && (
                      <div className="d-flex flex-column gap-1 mb-2">
                        {sections.map((sec) => {
                          const hasTs = parseTimestampToSeconds(sec.timestamp) !== null;
                          return (
                            <div
                              key={sec.id}
                              className={`yt-section-row ${sec.completed ? 'is-done' : ''}`}
                            >
                              <input
                                type="checkbox"
                                className="form-check-input m-0 flex-shrink-0"
                                checked={sec.completed}
                                disabled={savingTrack}
                                aria-label={`Mark ${sec.title} complete`}
                                onChange={() => void toggleSection(sec.id)}
                              />
                              {sec.timestamp && (
                                <button
                                  type="button"
                                  className="yt-ts-btn"
                                  disabled={!hasTs}
                                  title={hasTs ? `Jump video to ${sec.timestamp}` : sec.timestamp}
                                  onClick={() => jumpToTimestamp(sec.timestamp)}
                                >
                                  <i className="bi bi-play-fill" />
                                  {sec.timestamp}
                                </button>
                              )}
                              <span
                                className={`flex-grow-1 small fw-semibold ${sec.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}
                                style={{ cursor: 'pointer' }}
                                onClick={() => void toggleSection(sec.id)}
                              >
                                {sec.title}
                              </span>
                              <button
                                type="button"
                                className="btn btn-sm p-0 border-0 text-muted-ayuob"
                                aria-label={`Remove ${sec.title}`}
                                onClick={() => void removeSection(sec.id)}
                              >
                                <i className="bi bi-x" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {pasteChaptersOpen ? (
                      <div className="mt-2">
                        <textarea
                          rows={3}
                          className="form-control form-control-sm mb-2"
                          placeholder={'00:00 Intro\n10:15 Core Concept\n24:40 Project Build'}
                          value={pasteChaptersText}
                          onChange={(e) => setPasteChaptersText(e.target.value)}
                        />
                        <div className="d-flex justify-content-end gap-2">
                          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPasteChaptersOpen(false)}>
                            Cancel
                          </button>
                          <button type="button" className="btn btn-sm btn-accent fw-semibold" onClick={() => void importPastedChapters()}>
                            Import Chapters
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={addSectionInline} className="row g-2 mt-1">
                        <div className="col-4 col-sm-3">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="00:00"
                            value={newSecTime}
                            onChange={(e) => setNewSecTime(e.target.value)}
                          />
                        </div>
                        <div className="col-8 col-sm-7">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Add a section or chapter to track..."
                            value={newSecTitle}
                            onChange={(e) => setNewSecTitle(e.target.value)}
                          />
                        </div>
                        <div className="col-12 col-sm-2">
                          <button type="submit" className="btn btn-sm btn-outline-primary w-100 fw-semibold" disabled={savingTrack}>
                            + Add
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Collapsible Video Notes -> Notes */}
                  {notesOpen && (
                    <form onSubmit={handleSaveVideoNote} className="mt-3 p-3 rounded-4 border border-ayuob bg-body">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">
                          <i className="bi bi-journal-check text-primary me-1" />
                          Video Study Notes (Stored Directly in Notes)
                        </span>
                        {activeVideo.linked_note_id && (
                          <a href={`/notes?note=${activeVideo.linked_note_id}`} className="small fw-semibold text-success text-decoration-none">
                            Open in Notes →
                          </a>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        className="form-control form-control-sm mb-2"
                        placeholder="Write key takeaways or timestamps — stored straight into your Notes page..."
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                      />
                      <div className="d-flex justify-content-end">
                        <button type="submit" className="proj-lime-btn py-1" disabled={savingNotes}>
                          <i className="bi bi-journal-check" />
                          <span>{savingNotes ? 'Saving…' : 'Save & Store in Notes'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>

            {/* Secondary Playlist (when > 1 video connected) */}
            {videos.length > 1 && (
              <div className={compact ? 'col-12' : 'col-12 col-xl-4'}>
                <div className="dash-card p-3">
                  <div className="fw-bold small mb-2 d-flex align-items-center gap-2">
                    <i className="bi bi-collection-play-fill text-danger" />
                    <span>{contextLabel} Playlist ({videos.length})</span>
                  </div>
                  <div className="d-flex flex-column gap-2">
                    {videos.map((v) => {
                      const playing = v.id === activeVideo.id;
                      const thumb = v.youtube_id ? youtubeThumbUrl(v.youtube_id) : null;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={`yt-playlist-item text-start w-100 ${playing ? 'is-playing' : ''}`}
                          onClick={() => setActiveId(v.id)}
                        >
                          <div className="yt-thumb-box">
                            {thumb ? <img src={thumb} alt={v.title} /> : <i className="bi bi-play-btn-fill text-danger" />}
                            {playing && (
                              <span className="yt-playing-badge">
                                <i className="bi bi-play-fill" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-grow-1">
                            <div className="fw-bold small text-truncate text-body">{v.title}</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                              {v.progress}% · {(v.video_sections?.length ?? 0) > 0 ? `${v.video_sections!.filter((s) => s.completed).length}/${v.video_sections!.length} sections` : v.status}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
