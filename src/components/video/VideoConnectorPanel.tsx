import { useEffect, useMemo, useState } from 'react';
import {
  extractYouTubeId,
  fetchUserVideos,
  linkedEntityMeta,
  parseChapterLines,
  youtubeThumbUrl,
  type UniversityVideoItem,
  type VideoDraft,
} from '../../services/videoHub';

interface Props {
  value: VideoDraft;
  onChange: (next: VideoDraft) => void;
  existingVideos?: UniversityVideoItem[];
  contextLabel?: string;
  showSectionsEditor?: boolean;
  showSyncCoursesToggle?: boolean;
  compact?: boolean;
}

export default function VideoConnectorPanel({
  value,
  onChange,
  existingVideos,
  contextLabel = 'Section',
  showSectionsEditor = true,
  showSyncCoursesToggle = false,
  compact = false,
}: Props) {
  const [loadedVideos, setLoadedVideos] = useState<UniversityVideoItem[]>(existingVideos ?? []);
  const [loadingList, setLoadingList] = useState(false);
  const [sectionTitle, setSectionTitle] = useState('');
  const [sectionTime, setSectionTime] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  useEffect(() => {
    if (existingVideos) {
      setLoadedVideos(existingVideos);
      return;
    }
    let mounted = true;
    setLoadingList(true);
    fetchUserVideos()
      .then((list) => {
        if (mounted) setLoadedVideos(list);
      })
      .catch(() => {
        if (mounted) setLoadedVideos([]);
      })
      .finally(() => {
        if (mounted) setLoadingList(false);
      });
    return () => {
      mounted = false;
    };
  }, [existingVideos]);

  const previewYtId = useMemo(() => extractYouTubeId(value.youtubeUrl), [value.youtubeUrl]);
  const selectedExisting = useMemo(
    () => loadedVideos.find((v) => v.id === value.existingVideoId) ?? null,
    [loadedVideos, value.existingVideoId],
  );

  function addSingleSection() {
    const clean = sectionTitle.trim();
    if (!clean) return;
    onChange({
      ...value,
      sections: [...value.sections, { title: clean, timestamp: sectionTime.trim() || undefined }],
    });
    setSectionTitle('');
    setSectionTime('');
  }

  function applyBulkChapters() {
    const parsed = parseChapterLines(bulkText);
    if (!parsed.length) return;
    onChange({
      ...value,
      sections: [...value.sections, ...parsed],
    });
    setBulkText('');
    setBulkOpen(false);
  }

  function removeSection(idx: number) {
    onChange({
      ...value,
      sections: value.sections.filter((_, i) => i !== idx),
    });
  }

  return (
    <div
      className={`rounded-4 border border-ayuob ${compact ? 'p-3' : 'p-3 p-md-4'}`}
      style={{ background: 'var(--ayuob-soft)' }}
    >
      {/* Mode Switcher */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className={`filter-chip ${value.mode === 'new' ? 'active' : ''}`}
            onClick={() => onChange({ ...value, mode: 'new' })}
          >
            <i className="bi bi-youtube text-danger me-1" />
            Paste YouTube Link
          </button>
          <button
            type="button"
            className={`filter-chip ${value.mode === 'existing' ? 'active' : ''}`}
            onClick={() => onChange({ ...value, mode: 'existing' })}
          >
            <i className="bi bi-collection-play-fill text-primary me-1" />
            Pick from Video Studio ({loadedVideos.length})
          </button>
        </div>

        {(previewYtId || selectedExisting) && (
          <span
            className="proj-meta-pill"
            style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.7rem', padding: '3px 10px' }}
          >
            <i className="bi bi-check-circle-fill" />
            Video Ready to Connect
          </span>
        )}
      </div>

      {value.mode === 'new' ? (
        <div className="row g-2 mb-3">
          <div className="col-12 col-md-7">
            <label className="form-label small fw-semibold mb-1">
              YouTube Video URL <span className="text-muted fw-normal">(Optional)</span>
            </label>
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-body border-ayuob text-danger">
                <i className="bi bi-youtube" />
              </span>
              <input
                type="url"
                className="form-control border-ayuob"
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                value={value.youtubeUrl}
                onChange={(e) => onChange({ ...value, youtubeUrl: e.target.value })}
              />
              {value.youtubeUrl && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  aria-label="Clear URL"
                  onClick={() => onChange({ ...value, youtubeUrl: '' })}
                >
                  <i className="bi bi-x" />
                </button>
              )}
            </div>
          </div>

          <div className="col-12 col-md-5">
            <label className="form-label small fw-semibold mb-1">
              Video Title <span className="text-muted fw-normal">(Auto-filled if blank)</span>
            </label>
            <input
              type="text"
              className="form-control form-control-sm border-ayuob"
              placeholder={`e.g. ${contextLabel} Full Course Video`}
              value={value.videoTitle}
              onChange={(e) => onChange({ ...value, videoTitle: e.target.value })}
            />
          </div>

          {previewYtId && (
            <div className="col-12">
              <div
                className="d-flex align-items-center gap-3 p-2 rounded-3 bg-body border border-ayuob"
                style={{ transition: 'all 0.15s ease' }}
              >
                <img
                  src={youtubeThumbUrl(previewYtId)}
                  alt="YouTube thumbnail preview"
                  style={{ width: 98, height: 56, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                />
                <div className="min-w-0 flex-grow-1">
                  <div className="fw-bold small text-success d-flex align-items-center gap-1">
                    <i className="bi bi-check-circle-fill" />
                    <span>YouTube video detected — will appear in Video Studio &amp; {contextLabel}</span>
                  </div>
                  <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.73rem' }}>
                    {value.videoTitle.trim() || `Automatically linked to this ${contextLabel.toLowerCase()} with embedded playback.`}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mb-3">
          <label className="form-label small fw-semibold mb-1">Select an existing video from Video Studio</label>
          {loadingList ? (
            <div className="small text-muted-ayuob py-2">Loading your Video Studio library…</div>
          ) : loadedVideos.length === 0 ? (
            <div className="small text-muted-ayuob p-2 rounded-3 bg-body border border-ayuob">
              No videos in Video Studio yet. Switch to <strong>Paste YouTube Link</strong> above to add one now!
            </div>
          ) : (
            <>
              <select
                className="form-select form-select-sm border-ayuob mb-2"
                value={value.existingVideoId}
                onChange={(e) => onChange({ ...value, existingVideoId: e.target.value })}
              >
                <option value="">— Choose a video from Video Studio —</option>
                {loadedVideos.map((v) => {
                  const meta = linkedEntityMeta(v.linked_entity_type);
                  const linkedNote = v.linked_entity_title ? ` [${meta.shortLabel}: ${v.linked_entity_title}]` : '';
                  return (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.course_name}){linkedNote}
                    </option>
                  );
                })}
              </select>

              {selectedExisting && selectedExisting.youtube_id && (
                <div className="d-flex align-items-center gap-3 p-2 rounded-3 bg-body border border-ayuob">
                  <img
                    src={youtubeThumbUrl(selectedExisting.youtube_id)}
                    alt={selectedExisting.title}
                    style={{ width: 92, height: 52, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                  />
                  <div className="min-w-0 flex-grow-1">
                    <div className="fw-bold small text-truncate">{selectedExisting.title}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                      {selectedExisting.course_name} · {selectedExisting.progress}% watched
                      {(selectedExisting.video_sections?.length ?? 0) > 0
                        ? ` · ${selectedExisting.video_sections!.length} sections`
                        : ''}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Optional Video Chapters / Sections Editor */}
      {showSectionsEditor && (
        <div className="mb-3 p-2 p-md-3 rounded-3 bg-body border border-ayuob">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div className="small fw-bold d-flex align-items-center gap-1">
              <i className="bi bi-list-check text-success" />
              <span>Video Sections / Timestamps</span>
              <span className="text-muted-ayuob fw-normal">(Optional — clickable to jump &amp; auto-track)</span>
            </div>
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
              style={{ fontSize: '0.74rem' }}
              onClick={() => setBulkOpen((v) => !v)}
            >
              <i className="bi bi-clipboard-plus me-1" />
              {bulkOpen ? 'Hide Paste Box' : 'Paste YouTube Chapters'}
            </button>
          </div>

          {bulkOpen ? (
            <div className="mb-2">
              <textarea
                rows={3}
                className="form-control form-control-sm mb-2"
                placeholder={'Paste chapters from YouTube description, one per line:\n00:00 Introduction & Setup\n12:30 Variables & Data Types\n28:15 Loops & Functions'}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
              />
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setBulkOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-sm btn-accent fw-semibold" onClick={applyBulkChapters}>
                  <i className="bi bi-magic me-1" />
                  Import Chapters
                </button>
              </div>
            </div>
          ) : (
            <div className="row g-2 mb-2">
              <div className="col-4 col-sm-3">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="00:00"
                  value={sectionTime}
                  onChange={(e) => setSectionTime(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSingleSection();
                    }
                  }}
                />
              </div>
              <div className="col-8 col-sm-7">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Section / chapter title (e.g. Variables & Loops)..."
                  value={sectionTitle}
                  onChange={(e) => setSectionTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSingleSection();
                    }
                  }}
                />
              </div>
              <div className="col-12 col-sm-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary w-100 fw-semibold"
                  onClick={addSingleSection}
                >
                  + Add
                </button>
              </div>
            </div>
          )}

          {value.sections.length > 0 ? (
            <div className="d-flex flex-wrap gap-1">
              {value.sections.map((sec, idx) => (
                <span key={`${sec.title}-${idx}`} className="creator-tag-chip">
                  {sec.timestamp && (
                    <span className="badge rounded-pill bg-dark text-white me-1" style={{ fontSize: '0.62rem' }}>
                      {sec.timestamp}
                    </span>
                  )}
                  <span>{sec.title}</span>
                  <button type="button" onClick={() => removeSection(idx)} aria-label={`Remove ${sec.title}`}>
                    <i className="bi bi-x" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <div className="text-muted-ayuob" style={{ fontSize: '0.73rem' }}>
              {showSyncCoursesToggle && value.syncCoursesAsSections
                ? 'Your courses & modules above will automatically become trackable sections on this video.'
                : 'Add timestamped sections now or anytime inside Video Studio.'}
            </div>
          )}
        </div>
      )}

      {/* Auto-Track Toggles */}
      <div className="d-flex flex-column gap-2">
        <label
          className="d-flex align-items-center justify-content-between gap-3 p-2 px-3 rounded-3 bg-body border border-ayuob mb-0"
          style={{ cursor: 'pointer' }}
        >
          <div className="d-flex align-items-center gap-2 min-w-0">
            <span
              className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 30, height: 30, background: '#dcfce7', color: '#15803d' }}
            >
              <i className="bi bi-calendar2-check-fill" />
            </span>
            <div className="min-w-0">
              <div className="small fw-bold">Auto-Track Section &amp; Video in Daily Tracker</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                Watching or checking off video sections automatically updates {contextLabel.toLowerCase()} progress &amp; ticks today in Daily Tracker.
              </div>
            </div>
          </div>
          <span className="form-check form-switch m-0 flex-shrink-0">
            <input
              type="checkbox"
              className="form-check-input notif-switch"
              checked={value.autoTrackDaily}
              onChange={(e) => onChange({ ...value, autoTrackDaily: e.target.checked })}
            />
          </span>
        </label>

        {showSyncCoursesToggle && (
          <label
            className="d-flex align-items-center justify-content-between gap-3 p-2 px-3 rounded-3 bg-body border border-ayuob mb-0"
            style={{ cursor: 'pointer' }}
          >
            <div className="d-flex align-items-center gap-2 min-w-0">
              <span
                className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: 30, height: 30, background: '#eff6ff', color: '#1d4ed8' }}
              >
                <i className="bi bi-diagram-3-fill" />
              </span>
              <div className="min-w-0">
                <div className="small fw-bold">Use Courses &amp; Modules as Trackable Video Sections</div>
                <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                  Automatically syncs every course/module into your video checklist so checking them updates both!
                </div>
              </div>
            </div>
            <span className="form-check form-switch m-0 flex-shrink-0">
              <input
                type="checkbox"
                className="form-check-input notif-switch"
                checked={value.syncCoursesAsSections}
                onChange={(e) => onChange({ ...value, syncCoursesAsSections: e.target.checked })}
              />
            </span>
          </label>
        )}
      </div>
    </div>
  );
}
