import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import type { LearningPath } from '../../types';
import { useToast } from '../../components/ui/Toast';
import { resolveLearningTrack, TRACK_CONFIGS, type TrackTemplatePath } from './learningTracks';
import VideoConnectorPanel from '../../components/video/VideoConnectorPanel';
import {
  connectVideoToEntityApi,
  createEmptyVideoDraft,
  extractYouTubeId,
  type VideoDraft,
} from '../../services/videoHub';

type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';
type PathMode = 'Structured' | 'Self-Paced';

const DURATIONS = ['2–4 weeks', '4–6 weeks', '6–8 weeks', '8–12 weeks', '3–6 months', '6+ months'];
const VISIBILITIES = ['Public', 'Private', 'Team Only'];

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function LearningNewContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const trackCfg = TRACK_CONFIGS[track];
  const TEMPLATES = trackCfg.pathTemplates;
  const CATEGORIES = trackCfg.categories;

  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  const [activeStep, setActiveStep] = useState<number>(1);
  const [selectedTemplate, setSelectedTemplate] = useState<string>(TEMPLATES[0].id);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [iconPreview, setIconPreview] = useState<string | null>(null);

  const [difficulty, setDifficulty] = useState<Difficulty>('Beginner');
  const [duration, setDuration] = useState('8–12 weeks');

  const [courses, setCourses] = useState<string[]>(() => [...TEMPLATES[0].courses]);

  useEffect(() => {
    const paramCat = new URLSearchParams(window.location.search).get('category');
    if (paramCat && trackCfg.categories.includes(paramCat)) {
      setCategory(paramCat);
    } else {
      setCategory(trackCfg.categories[0]);
    }
    setSelectedTemplate(trackCfg.pathTemplates[0].id);
    setCourses([...trackCfg.pathTemplates[0].courses]);
  }, [track]);
  const [courseInput, setCourseInput] = useState('');
  const [showModuleInput, setShowModuleInput] = useState(false);
  const [moduleInput, setModuleInput] = useState('');
  const [pathType, setPathType] = useState<PathMode>('Structured');

  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [targetDate, setTargetDate] = useState(addMonthsIso(3));
  const [setReminders, setSetReminders] = useState(true);
  const [enableCertificate, setEnableCertificate] = useState(true);
  const [visibility, setVisibility] = useState('Public');
  const [videoDraft, setVideoDraft] = useState<VideoDraft>(() => createEmptyVideoDraft());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyTemplate = (tpl: TrackTemplatePath) => {
    setSelectedTemplate(tpl.id);
    setTitle(tpl.title);
    setCategory(tpl.category);
    setDifficulty(tpl.difficulty);
    setDuration(tpl.duration);
    setCourses([...tpl.courses]);
    setDescription(tpl.description);
  };

  const handleIconPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setIconPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const applyFormat = (before: string, after = before, placeholder = 'text') => {
    const el = descRef.current;
    if (!el) return;
    const start = el.selectionStart ?? description.length;
    const end = el.selectionEnd ?? description.length;
    const selected = description.slice(start, end) || placeholder;
    const next = `${description.slice(0, start)}${before}${selected}${after}${description.slice(end)}`.slice(0, 500);
    setDescription(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const addCourse = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!courses.includes(clean)) setCourses((prev) => [...prev, clean]);
    setCourseInput('');
  };

  const addModule = () => {
    const clean = moduleInput.trim();
    if (!clean) return;
    const label = clean.startsWith('Module:') ? clean : `Module: ${clean}`;
    if (!courses.includes(label)) setCourses((prev) => [...prev, label]);
    setModuleInput('');
    setShowModuleInput(false);
  };

  const removeCourse = (name: string) => setCourses((prev) => prev.filter((c) => c !== name));

  const scrollToSection = (step: number, id: string) => {
    setActiveStep(step);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a learning path title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const meta = [
        `Difficulty: ${difficulty}`,
        `Duration: ${duration}`,
        `Mode: ${pathType}`,
        `Visibility: ${visibility}`,
        enableCertificate ? 'Certificate Enabled' : '',
        startDate ? `Start: ${startDate}` : '',
      ].filter(Boolean).join(' · ');

      const fullDescription = [description.trim(), meta].filter(Boolean).join('\n\n');

      const created = await api.post<LearningPath>('/api/learning/paths', {
        title: trimmed,
        description: fullDescription || null,
        category,
        status: 'In Progress',
        progress: 0,
        target_date: targetDate || null,
      });

      // Persist all added courses/modules into Supabase courses linked to this path
      for (const courseTitle of courses) {
        try {
          await api.post('/api/learning/courses', {
            learning_path_id: created.id,
            title: courseTitle,
            category,
            status: 'Not Started',
            progress: 0,
            hours_total: 10,
            hours_completed: 0,
            started_at: startDate || null,
          });
        } catch {
          // non-blocking for individual course items
        }
      }

      if (setReminders && targetDate) {
        try {
          await api.post('/api/calendar', {
            title: `Learning Milestone: ${trimmed}`,
            description: `Target completion for ${trimmed} (${courses.length} courses · ${difficulty})`,
            type: 'Learning',
            start_at: new Date(`${targetDate}T09:00:00`).toISOString(),
            end_at: new Date(`${targetDate}T10:00:00`).toISOString(),
            all_day: true,
            color: '#65a30d',
          });
        } catch {
          // non-blocking
        }
      }

      // Connect optional YouTube video into Video Studio + auto-track sections & Daily Tracker
      const hasNewYt = videoDraft.mode === 'new' && Boolean(extractYouTubeId(videoDraft.youtubeUrl));
      const hasExistingYt = videoDraft.mode === 'existing' && Boolean(videoDraft.existingVideoId);
      let connectedVideo = false;
      if (hasNewYt || hasExistingYt) {
        try {
          const videoSections =
            videoDraft.sections.length > 0
              ? videoDraft.sections
              : videoDraft.syncCoursesAsSections
                ? courses.map((c) => ({ title: c }))
                : [];
          await connectVideoToEntityApi({
            entity_type: 'learning_path',
            entity_id: created.id,
            entity_title: created.title,
            course_name: category,
            existing_video_id: hasExistingYt ? videoDraft.existingVideoId : null,
            youtube_url: hasNewYt ? videoDraft.youtubeUrl : null,
            video_title: hasNewYt ? (videoDraft.videoTitle.trim() || created.title) : null,
            sections: videoSections,
            auto_track_daily: videoDraft.autoTrackDaily,
            ensure_tracker: videoDraft.autoTrackDaily,
            tags: [category, difficulty],
          });
          connectedVideo = true;
        } catch {
          // non-blocking — user can always connect from Learning page
        }
      }

      toast.success(
        connectedVideo
          ? `Learning path "${created.title}" created & video auto-tracking synced!`
          : `Learning path "${created.title}" created with ${courses.length} course(s)!`,
      );
      window.location.href = '/learning';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create learning path';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Learning Path" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-book-half" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Learning Path</h1>
            <p className="text-muted small mb-0">
              Create a structured learning path to achieve your skills and knowledge goals.
            </p>
          </div>
        </div>
        <a href="/learning" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back to Learning</span>
        </a>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-3 py-2 px-3 small">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
          <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="row g-4 align-items-start">
          {/* LEFT COLUMN */}
          <div className="col-12 col-xl-8">
            {/* Step Progress Indicator */}
            <div className="card border-0 p-3 mb-3">
              <div className="creator-stepper">
                {[
                  { num: 1, label: 'Basic Info', target: 'lp-step-1' },
                  { num: 2, label: 'Courses & Modules', target: 'lp-step-3' },
                  { num: 3, label: 'Video & Auto-Track', target: 'lp-step-video' },
                  { num: 4, label: 'Schedule', target: 'lp-step-4' },
                ].map((s, idx) => (
                  <div key={s.num} className="d-flex align-items-center flex-grow-1" style={{ minWidth: 0 }}>
                    <button
                      type="button"
                      className={`creator-step-btn ${activeStep === s.num ? 'active' : ''}`}
                      onClick={() => scrollToSection(s.num, s.target)}
                    >
                      <span className="creator-step-dot">{s.num}</span>
                      <span className="text-truncate">{s.label}</span>
                    </button>
                    {idx < 3 && <div className="creator-step-line d-none d-sm-block" />}
                  </div>
                ))}
              </div>
            </div>

            <div className="card border-0 p-3 p-md-4 mb-4">
              {/* 1. Basic Information */}
              <div id="lp-step-1" className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Basic Information</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-sm-4 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Path Icon</label>
                  <div
                    className="new-proj-upload-box"
                    onClick={() => fileRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
                  >
                    {iconPreview ? (
                      <div className="d-flex flex-column align-items-center">
                        <img src={iconPreview} alt="Path icon" className="new-proj-upload-thumb" />
                        <span className="small text-muted mt-2" style={{ fontSize: 11 }}>Click to replace</span>
                      </div>
                    ) : (
                      <>
                        <div className="new-proj-upload-ico" style={{ background: 'rgba(12, 36, 68, 0.08)', color: '#0c2444' }}>
                          <i className="bi bi-mortarboard-fill" />
                        </div>
                        <div className="fw-semibold small mt-2">Upload Icon</div>
                        <div className="text-muted" style={{ fontSize: 11 }}>(PNG, JPG, SVG)</div>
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
                        Path Title <span className="text-danger">*</span>
                      </label>
                      <input
                        className="form-control"
                        required
                        maxLength={200}
                        placeholder={TEMPLATES[0].title}
                        value={title}
                        onFocus={() => setActiveStep(1)}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small mb-1">Category</label>
                      <select
                        className="form-select"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label fw-semibold small mb-1">Description</label>
                    <div className="creator-editor-box position-relative">
                      <div className="creator-editor-toolbar">
                        <button type="button" title="Bold" onClick={() => applyFormat('**', '**', 'bold')}><strong>B</strong></button>
                        <button type="button" title="Italic" onClick={() => applyFormat('*', '*', 'italic')}><em>I</em></button>
                        <button type="button" title="Underline" onClick={() => applyFormat('__', '__', 'underline')}><u>U</u></button>
                        <span className="creator-toolbar-sep" />
                        <button type="button" title="Bullet list" onClick={() => applyFormat('\n- ', '', 'module')}><i className="bi bi-list-ul" /></button>
                        <button type="button" title="Numbered list" onClick={() => applyFormat('\n1. ', '', 'step')}><i className="bi bi-list-ol" /></button>
                        <button type="button" title="Link" onClick={() => applyFormat('[', '](https://)', 'resource')}><i className="bi bi-link-45deg" /></button>
                        <button type="button" title="Code" onClick={() => applyFormat('`', '`', 'code')}><i className="bi bi-code-slash" /></button>
                      </div>
                      <textarea
                        ref={descRef}
                        className="form-control border-0 shadow-none"
                        rows={3}
                        maxLength={500}
                        placeholder="A comprehensive learning path to master AI and Machine Learning from basics to advanced concepts."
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

              {/* 2. Path Details */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Path Details</span>
              </div>

              <div className="row g-3 mb-4 align-items-end">
                <div className="col-12 col-lg-5">
                  <label className="form-label fw-semibold small mb-2">Difficulty Level</label>
                  <div className="d-flex flex-wrap gap-2">
                    {([
                      { id: 'Beginner', icon: 'bi-bar-chart-fill' },
                      { id: 'Intermediate', icon: 'bi-reception-3' },
                      { id: 'Advanced', icon: 'bi-star-fill' },
                    ] as const).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={`creator-choice-pill flex-grow-1 ${difficulty === d.id ? 'active' : ''}`}
                        style={{ padding: '7px 10px', fontSize: 12 }}
                        onClick={() => setDifficulty(d.id)}
                      >
                        <i className={`bi ${d.icon}`} />
                        <span>{d.id}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="col-12 col-sm-6 col-lg-4">
                  <label className="form-label fw-semibold small mb-1">Estimated Duration</label>
                  <select className="form-select" value={duration} onChange={(e) => setDuration(e.target.value)}>
                    {DURATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>

                <div className="col-12 col-sm-6 col-lg-3">
                  <label className="form-label fw-semibold small mb-1">Total Courses</label>
                  <div className="form-control d-flex align-items-center gap-2 bg-light-subtle fw-semibold">
                    <i className="bi bi-mortarboard-fill text-primary" />
                    <span>{courses.length} {courses.length === 1 ? 'Course' : 'Courses'}</span>
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Learning Content */}
              <div id="lp-step-3" className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Learning Content</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Select Courses</label>
                  <div className="input-group mb-2">
                    <span className="input-group-text bg-transparent"><i className="bi bi-search text-muted" /></span>
                    <input
                      className="form-control"
                      placeholder="Add course & press Enter..."
                      value={courseInput}
                      onFocus={() => setActiveStep(2)}
                      onChange={(e) => setCourseInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addCourse(courseInput);
                        }
                      }}
                    />
                  </div>
                  <div className="d-flex flex-wrap gap-1">
                    {courses.map((c) => (
                      <span key={c} className="creator-tag-chip">
                        {c}
                        <button type="button" onClick={() => removeCourse(c)} aria-label={`Remove ${c}`}>
                          <i className="bi bi-x" />
                        </button>
                      </span>
                    ))}
                    {courses.length === 0 && <span className="text-muted small">No courses added yet.</span>}
                  </div>
                </div>

                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">
                    Add Modules <span className="text-muted fw-normal">(Optional)</span>
                  </label>
                  {showModuleInput ? (
                    <div className="d-flex gap-1">
                      <input
                        className="form-control form-control-sm"
                        placeholder="Module title..."
                        value={moduleInput}
                        autoFocus
                        onChange={(e) => setModuleInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addModule();
                          }
                        }}
                      />
                      <button type="button" className="btn btn-sm btn-primary" onClick={addModule}>Add</button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline-secondary w-100 d-flex align-items-center justify-content-center gap-2 rounded-3"
                      style={{ height: 40, fontSize: 13 }}
                      onClick={() => {
                        setActiveStep(2);
                        setShowModuleInput(true);
                      }}
                    >
                      <i className="bi bi-plus-lg text-primary" />
                      <span>Add Module</span>
                    </button>
                  )}
                </div>

                <div className="col-12 col-sm-6 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Learning Path Type</label>
                  <div className="row g-2">
                    {([
                      { id: 'Structured', icon: 'bi-diagram-3-fill' },
                      { id: 'Self-Paced', icon: 'bi-play-circle-fill' },
                    ] as const).map((m) => (
                      <div key={m.id} className="col-6">
                        <button
                          type="button"
                          className={`new-proj-template-tile w-100 py-2 ${pathType === m.id ? 'active' : ''}`}
                          onClick={() => setPathType(m.id)}
                        >
                          <i className={`bi ${m.icon} fs-6`} style={{ color: pathType === m.id ? '#15803d' : '#0c2444' }} />
                          <span className="new-proj-template-lbl">{m.id}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 4. Connect YouTube Video & Auto-Tracking */}
              <div id="lp-step-video" className="new-proj-step-head">
                <span className="new-proj-step-num">4</span>
                <span>Connect Video &amp; Auto-Tracking</span>
                <span className="badge rounded-pill ms-2 fw-semibold" style={{ background: '#fee2e2', color: '#dc2626', fontSize: '0.68rem' }}>
                  <i className="bi bi-youtube me-1" />
                  Video Studio Sync
                </span>
              </div>
              <p className="text-muted small mb-3">
                Connect a YouTube video (or pick one already in Video Studio) so watching &amp; checking off chapters automatically tracks this Learning Path and checks off your Daily Tracker.
              </p>
              <div className="mb-4" onFocus={() => setActiveStep(3)}>
                <VideoConnectorPanel
                  value={videoDraft}
                  onChange={setVideoDraft}
                  contextLabel="Learning Path"
                  showSectionsEditor
                  showSyncCoursesToggle
                />
              </div>

              <hr className="my-3 opacity-10" />

              {/* 5. Schedule & Options */}
              <div id="lp-step-4" className="new-proj-step-head">
                <span className="new-proj-step-num">5</span>
                <span>Schedule &amp; Options</span>
              </div>

              <div className="row g-3 align-items-center">
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Start Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={startDate}
                    onFocus={() => setActiveStep(3)}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Target Completion</label>
                  <input
                    type="date"
                    className="form-control"
                    value={targetDate}
                    onFocus={() => setActiveStep(3)}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6 col-md-3 d-flex flex-column gap-2 pt-md-3">
                  <label className="creator-inline-switch justify-content-between">
                    <span>Set Reminders</span>
                    <input type="checkbox" className="notif-switch" checked={setReminders} onChange={(e) => setSetReminders(e.target.checked)} />
                  </label>
                  <label className="creator-inline-switch justify-content-between">
                    <span>Enable Certificate</span>
                    <input type="checkbox" className="notif-switch" checked={enableCertificate} onChange={(e) => setEnableCertificate(e.target.checked)} />
                  </label>
                </div>
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Visibility</label>
                  <select className="form-select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                    {VISIBILITIES.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div id="lp-preview" className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Learning Path Preview */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Learning Path Preview</span>
                </div>
                <a href="/learning" className="small fw-semibold text-success text-decoration-none">
                  View Live →
                </a>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3" style={{ background: 'linear-gradient(135deg, #a3e635, #84cc16)', color: '#0c2444' }}>
                    {iconPreview ? (
                      <img src={iconPreview} alt="" className="w-100 h-100 object-fit-cover rounded-3" />
                    ) : (
                      <i className="bi bi-cpu-fill" />
                    )}
                  </div>

                  <h5 className="fw-bold text-white mb-1 text-truncate px-2">
                    {title.trim() || TEMPLATES[0].title}
                  </h5>
                  <p
                    className="small mb-3 px-2"
                    style={{
                      color: 'rgba(226, 232, 240, 0.8)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      minHeight: 34,
                    }}
                  >
                    {description.trim() || 'A structured roadmap to master new skills and track your progress.'}
                  </p>

                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill" style={{ background: 'rgba(132, 204, 22, 0.25)', color: '#bef264' }}>
                      <i className="bi bi-bar-chart-fill" />
                      {difficulty}
                    </span>
                    <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0' }}>
                      <i className="bi bi-clock" />
                      {duration}
                    </span>
                    <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0' }}>
                      <i className="bi bi-mortarboard-fill" />
                      {courses.length} Courses
                    </span>
                    {((videoDraft.mode === 'new' && extractYouTubeId(videoDraft.youtubeUrl)) ||
                      (videoDraft.mode === 'existing' && videoDraft.existingVideoId)) && (
                      <span className="new-proj-pill" style={{ background: 'rgba(239, 68, 68, 0.28)', color: '#fecaca' }}>
                        <i className="bi bi-youtube" />
                        Video Auto-Track
                      </span>
                    )}
                  </div>

                  <div className="d-flex align-items-center gap-2 px-1">
                    <div className="flex-grow-1 rounded-pill overflow-hidden" style={{ height: 7, background: 'rgba(255,255,255,0.16)' }}>
                      <div style={{ width: '8%', height: '100%', background: 'linear-gradient(90deg, #a3e635, #4ade80)' }} />
                    </div>
                    <span className="small fw-bold text-white" style={{ fontSize: 12 }}>0%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Learning Path Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-mortarboard-fill text-primary" />
                  <span className="fw-bold small">Learning Path Templates</span>
                </div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>

              <div className="row g-2">
                {TEMPLATES.map((tpl) => {
                  const active = selectedTemplate === tpl.id;
                  return (
                    <div key={tpl.id} className="col-6 col-sm-4">
                      <button
                        type="button"
                        className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`}
                        onClick={() => applyTemplate(tpl)}
                      >
                        {active && (
                          <span className="new-proj-template-check">
                            <i className="bi bi-check" />
                          </span>
                        )}
                        <div className="new-proj-template-ico" style={{ color: tpl.color }}>
                          <i className={`bi ${tpl.icon}`} />
                        </div>
                        <div className="new-proj-template-lbl">{tpl.label}</div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Why Create a Learning Path? */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Why Create a Learning Path?</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Organize your learning journey.',
                  'Track your progress easily.',
                  'Achieve your skills goals faster.',
                ].map((tip) => (
                  <li key={tip} className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill" style={{ color: '#65a30d' }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <i className="bi bi-rocket-takeoff-fill new-proj-tips-watermark" />
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/learning" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" />
            <span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner-border spinner-border-sm" />
                <span>Creating Learning Path...</span>
              </>
            ) : (
              <>
                <span>Create Learning Path</span>
                <i className="bi bi-arrow-right" />
              </>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function LearningNewPage() {
  return (
    <ProtectedRoute>
      <LearningNewContent />
    </ProtectedRoute>
  );
}
