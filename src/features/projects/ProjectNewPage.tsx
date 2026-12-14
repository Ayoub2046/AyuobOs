import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import UserAvatar from '../../components/ui/UserAvatar';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import type { Priority, Project, ProjectStatus } from '../../types';
import { useToast } from '../../components/ui/Toast';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE, type TrackProjectTemplate } from '../learning/trackWorkspaceConfig';
import VideoConnectorPanel from '../../components/video/VideoConnectorPanel';
import {
  connectVideoToEntityApi,
  createEmptyVideoDraft,
  extractYouTubeId,
  type VideoDraft,
} from '../../services/videoHub';

type TemplateDef = TrackProjectTemplate;

const TEMPLATES: TemplateDef[] = [
  {
    id: 'web-app',
    label: 'Web App Development',
    icon: 'bi-laptop',
    color: '#2563eb',
    category: 'Development',
    priority: 'Medium',
    status: 'Planning',
    technologies: 'React, TypeScript, Node.js, Supabase',
    description: 'Modern full-stack web application with clean UI and scalable API.',
  },
  {
    id: 'research',
    label: 'Research Project',
    icon: 'bi-eyedropper',
    color: '#7c3aed',
    category: 'Research',
    priority: 'High',
    status: 'Planning',
    technologies: 'Python, PyTorch, LaTeX, Data Analysis',
    description: 'Structured research study covering literature review, experiments, and publication.',
  },
  {
    id: 'learning',
    label: 'Learning Plan',
    icon: 'bi-mortarboard-fill',
    color: '#16a34a',
    category: 'Learning',
    priority: 'Medium',
    status: 'In Progress',
    technologies: 'Coursework, Practice Projects, Notes',
    description: 'Focused skill-building roadmap with hands-on milestones and weekly reviews.',
  },
  {
    id: 'business',
    label: 'Business Project',
    icon: 'bi-briefcase-fill',
    color: '#0c2444',
    category: 'Business',
    priority: 'High',
    status: 'Planning',
    technologies: 'Strategy, Client Delivery, Analytics',
    description: 'Client deliverable or venture initiative with clear goals, budget, and timeline.',
  },
  {
    id: 'ai-ml',
    label: 'AI / ML System',
    icon: 'bi-cpu-fill',
    color: '#0ea5e9',
    category: 'AI / ML',
    priority: 'High',
    status: 'Idea',
    technologies: 'Python, Transformers, FastAPI, Evaluation',
    description: 'End-to-end machine learning pipeline from dataset curation to deployment.',
  },
  {
    id: 'mobile',
    label: 'Mobile / PWA App',
    icon: 'bi-phone-fill',
    color: '#f59e0b',
    category: 'Development',
    priority: 'Medium',
    status: 'Planning',
    technologies: 'PWA, TypeScript, Responsive UI',
    description: 'Mobile-first responsive application optimized for iOS and Android devices.',
  },
];

const CATEGORIES = [
  'Development',
  'AI / ML',
  'Research',
  'Business',
  'Learning',
  'Education',
  'Design',
  'Personal',
  'General',
];

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES: ProjectStatus[] = ['Planning', 'Idea', 'In Progress', 'On Hold', 'In Review', 'Completed'];

function slugify(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
}

function fmtShortDate(iso: string): string {
  if (!iso) return 'Not set';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function categoryIcon(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('dev')) return 'bi-code-slash';
  if (c.includes('ai') || c.includes('ml')) return 'bi-cpu';
  if (c.includes('research')) return 'bi-eyedropper';
  if (c.includes('business')) return 'bi-briefcase';
  if (c.includes('learn') || c.includes('edu')) return 'bi-mortarboard';
  if (c.includes('design')) return 'bi-palette';
  return 'bi-folder';
}

export default function ProjectNewPage() {
  return (
    <ProtectedRoute>
      <ProjectNewPageContent />
    </ProtectedRoute>
  );
}

function ProjectNewPageContent() {
  const { profile, settings, updateSettings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeTemplates = ws.projectTemplates;
  const activeCategories = profile?.is_owner ? ws.projectCategories : ws.projectCategories.filter((c) => c !== 'Business');
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [selectedTemplate, setSelectedTemplate] = useState<string>(activeTemplates[0].id);
  const [showAllTemplates, setShowAllTemplates] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(activeCategories[0]);

  useEffect(() => {
    setSelectedTemplate(ws.projectTemplates[0].id);
    setCategory(ws.projectCategories[0]);
  }, [track]);
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<ProjectStatus>('Planning');
  const [startDate, setStartDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [budget, setBudget] = useState('');

  const [memberInput, setMemberInput] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<'private' | 'team'>('private');

  const [isFavorite, setIsFavorite] = useState(true);
  const [trackProgress, setTrackProgress] = useState(true);
  const [videoDraft, setVideoDraft] = useState<VideoDraft>(() => createEmptyVideoDraft());

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [repoUrl, setRepoUrl] = useState('');
  const [deployUrl, setDeployUrl] = useState('');
  const [docsUrl, setDocsUrl] = useState('');
  const [technologies, setTechnologies] = useState('');
  const [notes, setNotes] = useState('');

  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyTemplate(t: TemplateDef) {
    setSelectedTemplate(t.id);
    setCategory(t.category);
    setPriority(t.priority);
    setStatus(t.status);
    setTechnologies(t.technologies);
    if (!description.trim()) setDescription(t.description);
    toast.info('Template applied', t.label);
  }

  function addMember() {
    const cleaned = memberInput.trim();
    if (!cleaned) return;
    if (!members.includes(cleaned)) setMembers((prev) => [...prev, cleaned]);
    setMemberInput('');
  }

  async function handleLogoFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Logo too large', 'Maximum upload size is 5 MB.');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/avif'].includes(file.type)) {
      toast.error('Unsupported file type', 'Please select a PNG, JPG, WebP, or SVG image.');
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setLogoPreview(localUrl);

    try {
      setUploadingLogo(true);
      const signed = await api.post<{ path: string; signedUrl?: string; signedUploadUrl?: string; token?: string }>(
        '/api/projects/logo-upload-url',
        {},
      );
      const supabase = getSupabase();
      if (supabase && signed.token) {
        const { error: upErr } = await supabase.storage
          .from('ayuob-files')
          .uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
        if (upErr) throw upErr;
      } else {
        const target = signed.signedUrl || signed.signedUploadUrl;
        if (!target) throw new Error('Could not obtain signed upload URL');
        const resp = await fetch(target, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!resp.ok) throw new Error(`Upload failed (${resp.status})`);
      }
      setLogoPath(signed.path);
      toast.success('Project logo uploaded');
    } catch (err) {
      setLogoPath(null);
      setLogoPreview(null);
      toast.error('Could not upload logo', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Project name is required.');
      return;
    }
    if (uploadingLogo) {
      setError('Please wait for the project logo upload to finish.');
      return;
    }

    // Build structured notes preserving budget, team members, visibility, and extra notes
    const noteParts: string[] = [];
    if (notes.trim()) noteParts.push(notes.trim());
    const metaLines: string[] = [];
    if (budget.trim()) metaLines.push(`Budget: $${budget.trim().replace(/^\$/, '')}`);
    if (members.length > 0) metaLines.push(`Team: ${members.join(', ')}`);
    metaLines.push(`Visibility: ${visibility === 'private' ? 'Private (Only you)' : 'Team (Invited members)'}`);
    if (metaLines.length) noteParts.push(metaLines.join(' · '));

    try {
      setBusy(true);
      const payload: Record<string, unknown> = {
        name: trimmedName,
        slug: slugify(trimmedName) || `project-${Date.now()}`,
        description: description.trim() || null,
        category: category.trim() || 'General',
        status,
        priority,
        progress_mode: trackProgress ? 'auto_tasks' : 'manual',
        start_date: startDate || null,
        deadline: deadline || null,
        project_image: logoPath || null,
        repository_url: repoUrl.trim() || null,
        deployment_url: deployUrl.trim() || null,
        documentation_url: docsUrl.trim() || null,
        technologies: technologies.split(',').map((s) => s.trim()).filter(Boolean),
        notes: noteParts.join('\n\n') || null,
      };
      if (!trackProgress) payload.progress = 0;

      const project = await api.post<Project>('/api/projects', payload);

      // Persist "Set as Favorite" directly in Supabase user_settings (no localStorage)
      if (isFavorite) {
        const existingStarred = settings?.ui_preferences?.starred_projects ?? [];
        const nextStarred = [...new Set([...existingStarred, project.id])];
        await updateSettings({ ui_preferences: { starred_projects: nextStarred } }).catch(() => undefined);
      }

      // Connect optional YouTube video into Video Studio & Daily Tracker
      const hasNewYt = videoDraft.mode === 'new' && Boolean(extractYouTubeId(videoDraft.youtubeUrl));
      const hasExistingYt = videoDraft.mode === 'existing' && Boolean(videoDraft.existingVideoId);
      if (hasNewYt || hasExistingYt) {
        try {
          await connectVideoToEntityApi({
            entity_type: 'project',
            entity_id: project.id,
            entity_title: project.name,
            course_name: project.category || 'Project',
            existing_video_id: hasExistingYt ? videoDraft.existingVideoId : null,
            youtube_url: hasNewYt ? videoDraft.youtubeUrl : null,
            video_title: hasNewYt ? (videoDraft.videoTitle.trim() || `${project.name} — Project Video`) : null,
            sections: videoDraft.sections,
            auto_track_daily: videoDraft.autoTrackDaily,
            ensure_tracker: videoDraft.autoTrackDaily,
            tags: [project.category || 'Project'],
          });
        } catch {
          // non-blocking — user can connect anytime from Project Detail
        }
      }

      toast.success('Project created', project.name);
      window.location.replace(`/projects/${project.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create project';
      setError(msg);
      toast.error('Could not create project', msg);
    } finally {
      setBusy(false);
    }
  }

  const visibleTemplates = showAllTemplates ? activeTemplates : activeTemplates.slice(0, 4);

  return (
    <AppShell title="New Project" subtitle="Start a new project and organize your work efficiently." breadcrumbs={['Projects', 'New']} hideHeader>
      {/* Top Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex flex-wrap align-items-center gap-3">
          <a href="/projects" className="new-proj-back-btn text-decoration-none">
            <i className="bi bi-arrow-left" />
            <span>Back</span>
          </a>
          <span className="new-proj-hero-icon" aria-hidden="true">
            <i className="bi bi-folder-plus" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">New Project</h1>
            <p className="page-subtitle mb-0">Start a new project and organize your work efficiently.</p>
          </div>
        </div>

        <div className="new-proj-motto-pill">
          <i className="bi bi-lightbulb-fill" />
          <span>Plan. Build. Achieve.</span>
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
          {/* Left Column: 4 Numbered Form Cards */}
          <div className="col-12 col-xl-8 d-flex flex-column gap-3">
            {/* Step 1: Project Basic Info */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">1</span>
                <h2 className="h6 fw-bold mb-0">Project Basic Info</h2>
              </div>

              <div className="row g-3 align-items-stretch">
                <div className="col-12 col-sm-4 col-md-4">
                  <div className="form-label small fw-semibold mb-2">Project Logo</div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif"
                    className="visually-hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleLogoFile(f);
                    }}
                  />
                  <button
                    type="button"
                    className="new-proj-upload-box w-100"
                    disabled={uploadingLogo}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleLogoFile(e.dataTransfer.files?.[0]);
                    }}
                  >
                    {logoPreview ? (
                      <div className="d-flex flex-column align-items-center gap-2">
                        <img src={logoPreview} alt="Project logo preview" className="new-proj-upload-thumb" />
                        <span className="small fw-semibold text-success">
                          {uploadingLogo ? 'Uploading…' : 'Change Logo'}
                        </span>
                      </div>
                    ) : (
                      <>
                        <span className="new-proj-upload-ico">
                          <i className="bi bi-image-fill" />
                        </span>
                        <span className="fw-semibold small text-reset mt-1">
                          {uploadingLogo ? 'Uploading…' : 'Upload Logo'}
                        </span>
                        <span className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                          (PNG, JPG, SVG)
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="col-12 col-sm-8 col-md-8 d-flex flex-column gap-3">
                  <div>
                    <label className="form-label small fw-semibold mb-1" htmlFor="np-name">
                      Project Name <span className="text-danger">*</span>
                    </label>
                    <input
                      id="np-name"
                      type="text"
                      className="form-control rounded-3"
                      placeholder="Enter project name..."
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex-grow-1 d-flex flex-column">
                    <label className="form-label small fw-semibold mb-1" htmlFor="np-desc">
                      Description
                    </label>
                    <textarea
                      id="np-desc"
                      rows={3}
                      className="form-control rounded-3 flex-grow-1"
                      placeholder="Describe your project in a few words..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Project Details */}
            <section className="dash-card p-4">
              <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
                <div className="new-proj-step-head">
                  <span className="new-proj-step-num">2</span>
                  <h2 className="h6 fw-bold mb-0">Project Details</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-link btn-sm text-decoration-none p-0 fw-semibold"
                  style={{ color: '#2563eb', fontSize: '0.78rem' }}
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <i className={`bi ${showAdvanced ? 'bi-chevron-up' : 'bi-sliders'} me-1`} />
                  {showAdvanced ? 'Hide Links & Tech' : 'Links & Tech Stack'}
                </button>
              </div>

              <div className="row g-3">
                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-cat">
                    Category <span className="text-danger">*</span>
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-primary">
                      <i className={`bi ${categoryIcon(category)}`} />
                    </span>
                    <select
                      id="np-cat"
                      className="form-select border-ayuob"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {activeCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-prio">
                    Priority
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-warning">
                      <i className="bi bi-flag-fill" />
                    </span>
                    <select
                      id="np-prio"
                      className="form-select border-ayuob"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                    >
                      {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-status">
                    Status
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-success">
                      <i className="bi bi-play-circle-fill" />
                    </span>
                    <select
                      id="np-status"
                      className="form-select border-ayuob"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    >
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-start">
                    Start Date
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-muted-ayuob">
                      <i className="bi bi-calendar3" />
                    </span>
                    <input
                      id="np-start"
                      type="date"
                      className="form-control border-ayuob"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-end">
                    End Date
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-muted-ayuob">
                      <i className="bi bi-calendar-check" />
                    </span>
                    <input
                      id="np-end"
                      type="date"
                      className="form-control border-ayuob"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                    />
                  </div>
                </div>

                <div className="col-12 col-md-4">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-budget">
                    Budget (Optional)
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-muted-ayuob fw-semibold">$</span>
                    <input
                      id="np-budget"
                      type="text"
                      inputMode="decimal"
                      className="form-control border-ayuob"
                      placeholder="Enter budget..."
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </div>
                </div>

                {showAdvanced && (
                  <>
                    <div className="col-12">
                      <hr className="my-1 border-ayuob" />
                    </div>
                    <div className="col-12 col-md-4">
                      <label className="form-label small fw-semibold mb-1" htmlFor="np-repo">Repository URL</label>
                      <input id="np-repo" type="url" className="form-control form-control-sm rounded-3" placeholder="https://github.com/..." value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-4">
                      <label className="form-label small fw-semibold mb-1" htmlFor="np-deploy">Deployment URL</label>
                      <input id="np-deploy" type="url" className="form-control form-control-sm rounded-3" placeholder="https://..." value={deployUrl} onChange={(e) => setDeployUrl(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-4">
                      <label className="form-label small fw-semibold mb-1" htmlFor="np-docs">Documentation URL</label>
                      <input id="np-docs" type="url" className="form-control form-control-sm rounded-3" placeholder="https://..." value={docsUrl} onChange={(e) => setDocsUrl(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="np-tech">Technologies (comma separated)</label>
                      <input id="np-tech" className="form-control form-control-sm rounded-3" placeholder="React, TypeScript, Python" value={technologies} onChange={(e) => setTechnologies(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-semibold mb-1" htmlFor="np-notes">Extra Notes</label>
                      <input id="np-notes" className="form-control form-control-sm rounded-3" placeholder="Key objectives or references..." value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Step 3: Team & Access */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">3</span>
                <h2 className="h6 fw-bold mb-0">Team &amp; Access</h2>
              </div>

              <div className="row g-3 align-items-end">
                <div className="col-12 col-md-7">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-member">Assign Members</label>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="input-group flex-grow-1" style={{ minWidth: 190 }}>
                      <span className="input-group-text bg-body border-ayuob text-muted-ayuob">
                        <i className="bi bi-people-fill" />
                      </span>
                      <input
                        id="np-member"
                        type="text"
                        className="form-control border-ayuob"
                        placeholder="Add collaborator name..."
                        value={memberInput}
                        onChange={(e) => setMemberInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } }}
                      />
                    </div>

                    <div className="d-inline-flex align-items-center gap-1 flex-shrink-0">
                      <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="new-proj-member-avatar" />
                      {members.slice(0, 3).map((m) => (
                        <span key={m} className="new-proj-member-avatar new-proj-member-initials" title={m}>
                          {m.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}
                        </span>
                      ))}
                      <button
                        type="button"
                        className="new-proj-add-member-btn"
                        onClick={addMember}
                        aria-label="Add member"
                        title="Add collaborator"
                      >
                        <i className="bi bi-plus-lg" />
                      </button>
                    </div>
                  </div>
                  {members.length > 0 && (
                    <div className="d-flex flex-wrap gap-1 mt-2">
                      {members.map((m) => (
                        <span key={m} className="badge rounded-pill bg-body-tertiary border border-ayuob text-reset d-inline-flex align-items-center gap-1 px-2 py-1">
                          {m}
                          <button
                            type="button"
                            className="btn-close"
                            style={{ fontSize: '0.52rem' }}
                            aria-label={`Remove ${m}`}
                            onClick={() => setMembers((prev) => prev.filter((x) => x !== m))}
                          />
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="col-12 col-md-5">
                  <label className="form-label small fw-semibold mb-1" htmlFor="np-vis">Visibility</label>
                  <div className="input-group">
                    <span className="input-group-text bg-body border-ayuob text-primary">
                      <i className={`bi ${visibility === 'private' ? 'bi-lock-fill' : 'bi-people-fill'}`} />
                    </span>
                    <select
                      id="np-vis"
                      className="form-select border-ayuob"
                      value={visibility}
                      onChange={(e) => setVisibility(e.target.value as 'private' | 'team')}
                    >
                      <option value="private">Private – Only you</option>
                      <option value="team">Team – Invited members</option>
                    </select>
                  </div>
                </div>
              </div>
            </section>

            {/* Step 4: Connect Project Video */}
            <section className="dash-card p-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <div className="new-proj-step-head">
                  <span className="new-proj-step-num">4</span>
                  <h2 className="h6 fw-bold mb-0">Connect Project Video</h2>
                  <span className="badge rounded-pill fw-semibold" style={{ background: '#fee2e2', color: '#dc2626', fontSize: '0.68rem' }}>
                    <i className="bi bi-youtube me-1" />
                    Video Studio Sync
                  </span>
                </div>
                <span className="small text-muted-ayuob">Optional</span>
              </div>
              <p className="small text-muted-ayuob mb-3">
                Link a YouTube walkthrough, tutorial, or demo video to this project — it automatically syncs to your Video Studio &amp; Daily Tracker.
              </p>
              <VideoConnectorPanel
                value={videoDraft}
                onChange={setVideoDraft}
                contextLabel="Project"
                showSectionsEditor
                compact
              />
            </section>

            {/* Step 5: Project Settings */}
            <section className="dash-card p-4">
              <div className="new-proj-step-head mb-3">
                <span className="new-proj-step-num">5</span>
                <h2 className="h6 fw-bold mb-0">Project Settings</h2>
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label className="new-proj-setting-row" htmlFor="np-fav">
                    <span className="d-inline-flex align-items-center gap-2 fw-semibold small">
                      <i className="bi bi-heart-fill text-primary" />
                      <span>Set as Favorite</span>
                    </span>
                    <span className="form-check form-switch m-0">
                      <input
                        id="np-fav"
                        className="form-check-input notif-switch"
                        type="checkbox"
                        checked={isFavorite}
                        onChange={(e) => setIsFavorite(e.target.checked)}
                      />
                    </span>
                  </label>
                </div>

                <div className="col-12 col-sm-6">
                  <label className="new-proj-setting-row" htmlFor="np-track">
                    <span className="d-inline-flex align-items-center gap-2 fw-semibold small">
                      <i className="bi bi-bar-chart-fill text-primary" />
                      <span>Track Progress</span>
                    </span>
                    <span className="form-check form-switch m-0">
                      <input
                        id="np-track"
                        className="form-check-input notif-switch"
                        type="checkbox"
                        checked={trackProgress}
                        onChange={(e) => setTrackProgress(e.target.checked)}
                      />
                    </span>
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Live Project Preview + Templates + Quick Tips + Actions */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            {/* Live Project Preview Card */}
            <div className="dash-card p-3">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill text-primary" />
                <h2 className="h6 fw-bold mb-0">Project Preview</h2>
              </div>

              <div className="new-proj-preview-stage">
                <svg className="new-proj-preview-waves" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="np-glow-l" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#97f827" stopOpacity="0.85" />
                      <stop offset="50%" stopColor="#22c55e" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M-20 150 C 40 70, 120 20, 180 -10" fill="none" stroke="url(#np-glow-l)" strokeWidth="26" opacity="0.28" />
                  <path d="M260 230 C 310 170, 360 130, 420 75" fill="none" stroke="#97f827" strokeWidth="18" opacity="0.22" />
                  <path d="M-10 140 C 45 75, 110 35, 175 0" fill="none" stroke="#97f827" strokeWidth="2.5" opacity="0.7" />
                  <path d="M285 225 C 330 175, 375 135, 415 95" fill="none" stroke="#97f827" strokeWidth="2.5" opacity="0.75" />
                </svg>

                <div className="position-relative text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3">
                    {logoPreview ? (
                      <img src={logoPreview} alt="Logo" className="w-100 h-100 object-fit-cover rounded-3" />
                    ) : (
                      <i className="bi bi-folder-fill" />
                    )}
                  </div>

                  <div className="fw-bold text-white fs-5 text-truncate px-2">
                    {name.trim() || 'Project Name'}
                  </div>
                  <p className="mb-3 px-2" style={{ fontSize: '0.8rem', color: 'rgba(226,232,240,0.82)', minHeight: 36 }}>
                    {description.trim()
                      ? (description.trim().length > 90 ? `${description.trim().slice(0, 90)}…` : description.trim())
                      : 'A brief description of your project...'}
                  </p>

                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill pill-cat">
                      <i className={`bi ${categoryIcon(category)}`} />
                      {category}
                    </span>
                    <span className="new-proj-pill pill-prio">
                      <i className="bi bi-flag-fill text-warning" />
                      {priority}
                    </span>
                    <span className="new-proj-pill pill-status">
                      <i className="bi bi-play-circle-fill text-success" />
                      {status}
                    </span>
                    {((videoDraft.mode === 'new' && extractYouTubeId(videoDraft.youtubeUrl)) ||
                      (videoDraft.mode === 'existing' && videoDraft.existingVideoId)) && (
                      <span className="new-proj-pill" style={{ background: 'rgba(239, 68, 68, 0.28)', color: '#fecaca' }}>
                        <i className="bi bi-youtube" />
                        Video Linked
                      </span>
                    )}
                  </div>

                  <div className="new-proj-preview-dates">
                    <span><i className="bi bi-calendar3 me-1" />Start: {fmtShortDate(startDate)}</span>
                    <span className="opacity-50">|</span>
                    <span><i className="bi bi-calendar-check me-1" />End: {fmtShortDate(deadline)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Templates Card */}
            <div className="dash-card p-3">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-grid-fill text-primary" />
                  <h2 className="h6 fw-bold mb-0">Templates</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  style={{ color: '#4ea818', fontSize: '0.78rem' }}
                  onClick={() => setShowAllTemplates((v) => !v)}
                >
                  {showAllTemplates ? 'Show Less' : 'View All →'}
                </button>
              </div>

              <div className="row g-2">
                {visibleTemplates.map((t) => {
                  const active = selectedTemplate === t.id;
                  return (
                    <div className="col-6 col-sm-3" key={t.id}>
                      <button
                        type="button"
                        className={`new-proj-template-tile ${active ? 'active' : ''}`}
                        onClick={() => applyTemplate(t)}
                      >
                        {active && (
                          <span className="new-proj-template-check" aria-hidden="true">
                            <i className="bi bi-check-lg" />
                          </span>
                        )}
                        <i className={`bi ${t.icon} new-proj-template-ico`} style={{ color: t.color }} />
                        <span className="new-proj-template-lbl">{t.label}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Tips Card */}
            <div className="new-proj-tips-card">
              <i className="bi bi-rocket-takeoff-fill new-proj-tips-watermark" aria-hidden="true" />
              <div className="d-flex align-items-center gap-2 mb-2 position-relative">
                <i className="bi bi-lightbulb-fill" style={{ color: '#22c55e', fontSize: '1.15rem' }} />
                <h3 className="h6 fw-bold mb-0" style={{ color: '#0c2444' }}>Quick Tips</h3>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 position-relative small" style={{ color: '#1e293b' }}>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Choose a clear and descriptive name.</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Set a realistic timeline.</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Add team members for collaboration.</span>
                </li>
                <li className="d-flex align-items-center gap-2">
                  <i className="bi bi-check-circle-fill" style={{ color: '#65c914' }} />
                  <span>Track progress regularly.</span>
                </li>
              </ul>
            </div>

            {/* Bottom Submit / Cancel Actions */}
            <div className="d-flex justify-content-end align-items-center gap-2 pt-1">
              <a href="/projects" className="new-proj-cancel-btn text-decoration-none">
                <i className="bi bi-x-lg" />
                <span>Cancel</span>
              </a>
              <button
                type="submit"
                className="new-proj-submit-btn flex-grow-1 flex-sm-grow-0"
                disabled={busy || uploadingLogo}
              >
                <i className="bi bi-rocket-takeoff-fill" />
                <span>{busy ? 'Creating…' : 'Create Project →'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
