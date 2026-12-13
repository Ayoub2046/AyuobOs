import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import UserAvatar from '../../components/ui/UserAvatar';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import type { Priority, ResearchProject, ResearchProjectStatus } from '../../types';
import { useToast } from '../../components/ui/Toast';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE, type TrackResearchTemplate } from '../learning/trackWorkspaceConfig';

type ResearchType = 'Research Study' | 'Research Paper' | 'Research Tool' | 'Innovation';
type ResearchTemplate = TrackResearchTemplate;

const TEMPLATES: ResearchTemplate[] = [
  {
    id: 'ai',
    label: 'AI Research',
    icon: 'bi-cpu-fill',
    color: '#6366f1',
    title: 'Applied Deep Learning Systems',
    area: 'Artificial Intelligence',
    type: 'Research Study',
    methodology: 'Machine Learning Modeling',
    keywords: ['AI', 'Deep Learning', 'Benchmarks'],
    abstract: 'Investigating efficient neural architectures and evaluation frameworks for low-resource real-world deployment.',
  },
  {
    id: 'climate',
    label: 'Climate Research',
    icon: 'bi-leaf-fill',
    color: '#16a34a',
    title: 'AI Climate Risk Prediction for Somalia',
    area: 'Climate & Environment',
    type: 'Research Study',
    methodology: 'Simulation & Forecasting',
    keywords: ['AI', 'Climate', 'Somalia'],
    abstract: 'Research on AI-driven climate risk prediction for drought and extreme weather in Somalia.',
  },
  {
    id: 'data-science',
    label: 'Data Science',
    icon: 'bi-bar-chart-fill',
    color: '#2563eb',
    title: 'Predictive Socioeconomic Analytics',
    area: 'Data Science',
    type: 'Research Tool',
    methodology: 'Experimental / Empirical',
    keywords: ['Data', 'Analytics', 'Forecasting'],
    abstract: 'Building reproducible data pipelines and statistical models to analyze regional growth trends.',
  },
  {
    id: 'nlp',
    label: 'NLP Research',
    icon: 'bi-chat-square-text-fill',
    color: '#0284c7',
    title: 'Somali Natural Language Understanding',
    area: 'Natural Language Processing',
    type: 'Research Paper',
    methodology: 'Machine Learning Modeling',
    keywords: ['NLP', 'Somali', 'LLM'],
    abstract: 'Developing high-quality datasets, tokenizers, and language models tailored for Somali NLP benchmarks.',
  },
  {
    id: 'health',
    label: 'Health Research',
    icon: 'bi-heart-fill',
    color: '#ec4899',
    title: 'Digital Public Health Early Warning',
    area: 'Healthcare & Medicine',
    type: 'Innovation',
    methodology: 'Mixed Methods',
    keywords: ['Health', 'Diagnostics', 'Epidemiology'],
    abstract: 'Designing mobile-first diagnostic triage and early disease surveillance tools for community clinics.',
  },
  {
    id: 'social',
    label: 'Social Impact',
    icon: 'bi-globe-americas',
    color: '#0ea5e9',
    title: 'Digital Literacy & EdTech Access',
    area: 'Social Impact',
    type: 'Research Study',
    methodology: 'Qualitative Study',
    keywords: ['Education', 'Access', 'Community'],
    abstract: 'Measuring the impact of offline-capable learning tools on university and secondary student outcomes.',
  },
];

const RESEARCH_AREAS = [
  'Artificial Intelligence',
  'Climate & Environment',
  'Data Science',
  'Natural Language Processing',
  'Healthcare & Medicine',
  'Education Technology',
  'Social Impact',
  'Systems Engineering',
];

const STATUSES: ResearchProjectStatus[] = ['Idea', 'Active', 'On Hold', 'Completed', 'Published'];
const DURATIONS = ['1–3 months', '3–6 months', '6–12 months', '1+ year'];
const METHODOLOGIES = [
  'Experimental / Empirical',
  'Machine Learning Modeling',
  'Simulation & Forecasting',
  'Systematic Literature Review',
  'Qualitative Study',
  'Mixed Methods',
  'Design Science & Prototyping',
];
const COLLAB_TYPES = ['Public Project', 'Private Team', 'Academic Partnership', 'Open Source'];

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  if (!iso) return 'TBD';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function ResearchNewContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeAreas = ws.researchAreas;
  const activeTemplates = ws.researchTemplates;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState(activeAreas[0]);
  const [abstract, setAbstract] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const [projectType, setProjectType] = useState<ResearchType>('Research Study');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<ResearchProjectStatus>('Active');
  const [duration, setDuration] = useState('3–6 months');
  const [budget, setBudget] = useState('');

  const [keywords, setKeywords] = useState<string[]>(() => [...ws.researchDefaultKeywords]);

  useEffect(() => {
    setArea(ws.researchAreas[0]);
    setKeywords([...ws.researchDefaultKeywords]);
  }, [track]);
  const [keywordInput, setKeywordInput] = useState('');
  const [methodology, setMethodology] = useState('Machine Learning Modeling');

  const [collaborators, setCollaborators] = useState<string[]>([]);
  const [collabInput, setCollabInput] = useState('');
  const [collabType, setCollabType] = useState('Public Project');

  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(addMonthsIso(6));
  const [setMilestones, setSetMilestones] = useState(true);
  const [allowComments, setAllowComments] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyTemplate = (tpl: ResearchTemplate) => {
    setSelectedTemplate(tpl.id);
    setTitle(tpl.title);
    setArea(tpl.area);
    setProjectType(tpl.type);
    setMethodology(tpl.methodology);
    setKeywords([...tpl.keywords]);
    setAbstract(tpl.abstract);
  };

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP logo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const addKeyword = (raw: string) => {
    const clean = raw.trim().replace(/^#/, '');
    if (!clean) return;
    if (!keywords.includes(clean)) setKeywords((prev) => [...prev, clean]);
    setKeywordInput('');
  };

  const removeKeyword = (k: string) => setKeywords((prev) => prev.filter((x) => x !== k));

  const addCollaborator = () => {
    const clean = collabInput.trim();
    if (!clean) return;
    if (!collaborators.includes(clean)) setCollaborators((prev) => [...prev, clean]);
    setCollabInput('');
  };

  const removeCollaborator = (name: string) => setCollaborators((prev) => prev.filter((x) => x !== name));

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a research project title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const meta = [
        `Area: ${area}`,
        `Type: ${projectType}`,
        `Priority: ${priority}`,
        `Duration: ${duration}`,
        `Collaboration: ${collabType}`,
        budget.trim() ? `Budget: $${budget.trim()}` : '',
        collaborators.length ? `Team: ${collaborators.join(', ')}` : '',
      ].filter(Boolean).join(' · ');

      const created = await api.post<ResearchProject>('/api/research/projects', {
        title: trimmed,
        description: abstract.trim() || null,
        research_questions: keywords.map((k) => `Focus: ${k}`),
        hypothesis: `Methodology: ${methodology}\n${meta}`,
        literature_review: null,
        datasets: keywords,
        status,
        start_date: startDate || null,
        target_date: endDate || null,
      });

      if (setMilestones && endDate) {
        try {
          await api.post('/api/calendar', {
            title: `Research Milestone: ${trimmed}`,
            description: `${projectType} (${area}) — ${methodology}`,
            type: 'Research',
            start_at: new Date(`${endDate}T09:00:00`).toISOString(),
            end_at: new Date(`${endDate}T10:00:00`).toISOString(),
            all_day: true,
            color: '#6366f1',
          });
        } catch {
          // non-blocking
        }
      }

      toast.success(`Research project "${created.title}" created!`);
      window.location.href = '/research';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create research project';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  const memberCount = 1 + collaborators.length;

  return (
    <AppShell title="New Research Project" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M9 3v2h1v4.6L5.1 17.8A2 2 0 0 0 6.8 21h10.4a2 2 0 0 0 1.7-3.2L14 9.6V5h1V3H9zm3 8.2 3.2 5.3H8.8L12 11.2z" />
            </svg>
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Research Project</h1>
            <p className="text-muted small mb-0">
              Start a new research project and contribute to knowledge and innovation.
            </p>
          </div>
        </div>
        <a href="/research" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back to Research</span>
        </a>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 py-2 px-3 small">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
          <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="row g-4 align-items-start">
          {/* LEFT COLUMN */}
          <div className="col-12 col-xl-8">
            <div className="card border-0 p-3 p-md-4 mb-4">
              {/* 1. Project Information */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Project Information</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-sm-4 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Project Logo</label>
                  <div
                    className="new-proj-upload-box"
                    onClick={() => fileRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
                  >
                    {logoPreview ? (
                      <div className="d-flex flex-column align-items-center">
                        <img src={logoPreview} alt="Research logo" className="new-proj-upload-thumb" />
                        <span className="small text-muted mt-2" style={{ fontSize: 11 }}>Click to replace</span>
                      </div>
                    ) : (
                      <>
                        <div className="new-proj-upload-ico">
                          <i className="bi bi-image" />
                        </div>
                        <div className="fw-semibold small mt-2">Upload Logo</div>
                        <div className="text-muted" style={{ fontSize: 11 }}>(PNG, JPG, SVG)</div>
                      </>
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="d-none"
                      onChange={handleLogoPick}
                    />
                  </div>
                </div>

                <div className="col-12 col-sm-8 col-md-9 d-flex flex-column gap-3">
                  <div className="row g-3">
                    <div className="col-12 col-md-7">
                      <label className="form-label fw-semibold small mb-1">
                        Project Title <span className="text-danger">*</span>
                      </label>
                      <input
                        className="form-control"
                        required
                        maxLength={300}
                        placeholder="Enter research project title..."
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small mb-1">Research Area</label>
                      <select className="form-select" value={area} onChange={(e) => setArea(e.target.value)}>
                        {activeAreas.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label fw-semibold small mb-1">
                      Abstract / Description <span className="text-danger">*</span>
                    </label>
                    <div className="position-relative">
                      <textarea
                        className="form-control"
                        rows={3}
                        maxLength={1000}
                        placeholder="Describe your research project, objectives, and expected outcomes..."
                        value={abstract}
                        onChange={(e) => setAbstract(e.target.value)}
                        style={{ paddingBottom: 24 }}
                      />
                      <span
                        className="position-absolute text-muted"
                        style={{ right: 12, bottom: 7, fontSize: 11, pointerEvents: 'none' }}
                      >
                        {abstract.length}/1000
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Research Details */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Research Details</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Project Type</label>
                <div className="row g-2">
                  {([
                    { id: 'Research Study', icon: 'bi-search' },
                    { id: 'Research Paper', icon: 'bi-file-earmark-text' },
                    { id: 'Research Tool', icon: 'bi-code-slash' },
                    { id: 'Innovation', icon: 'bi-lightbulb' },
                  ] as const).map((item) => (
                    <div key={item.id} className="col-6 col-md-3">
                      <button
                        type="button"
                        className={`creator-choice-pill w-100 ${projectType === item.id ? 'active' : ''}`}
                        style={{ padding: '8px 10px', fontSize: 12.5 }}
                        onClick={() => setProjectType(item.id)}
                      >
                        <i className={`bi ${item.icon}`} />
                        <span className="text-truncate">{item.id}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Priority</label>
                  <select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                    {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Status</label>
                  <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as ResearchProjectStatus)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Estimated Duration</label>
                  <select className="form-select" value={duration} onChange={(e) => setDuration(e.target.value)}>
                    {DURATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">
                    Budget <span className="text-muted fw-normal">(Optional)</span>
                  </label>
                  <div className="input-group">
                    <span className="input-group-text">$</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-control"
                      placeholder="Enter budget..."
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Research Focus & Methodology */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Research Focus &amp; Methodology</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Focus Keywords</label>
                  <div className="creator-tags-input">
                    {keywords.map((kw) => (
                      <span key={kw} className="creator-tag-chip">
                        {kw}
                        <button type="button" onClick={() => removeKeyword(kw)} aria-label={`Remove ${kw}`}>
                          <i className="bi bi-x" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      placeholder="Add keyword..."
                      value={keywordInput}
                      onChange={(e) => setKeywordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addKeyword(keywordInput);
                        }
                      }}
                      onBlur={() => keywordInput.trim() && addKeyword(keywordInput)}
                    />
                  </div>
                </div>

                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Methodology</label>
                  <select className="form-select" value={methodology} onChange={(e) => setMethodology(e.target.value)}>
                    {METHODOLOGIES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 4. Team & Collaboration */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">4</span>
                <span>Team &amp; Collaboration</span>
              </div>

              <div className="row g-3 mb-4 align-items-end">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-semibold small mb-1">Research Team</label>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="d-flex align-items-center" style={{ marginLeft: 4 }}>
                      <div title={`${profile?.full_name || 'You'} (Lead)`}>
                        <UserAvatar
                          avatarUrl={profile?.avatar_url}
                          name={profile?.full_name || 'You'}
                          className="new-proj-member-avatar"
                        />
                      </div>
                      {collaborators.map((name) => (
                        <button
                          key={name}
                          type="button"
                          className="new-proj-member-avatar new-proj-member-initials border-0"
                          title={`Remove ${name}`}
                          onClick={() => removeCollaborator(name)}
                        >
                          {name.slice(0, 2).toUpperCase()}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="new-proj-add-member-btn"
                        title="Add collaborator"
                        onClick={addCollaborator}
                      >
                        <i className="bi bi-plus-lg" />
                      </button>
                    </div>
                    <input
                      className="form-control flex-grow-1"
                      style={{ minWidth: 160 }}
                      placeholder="Add collaborators..."
                      value={collabInput}
                      onChange={(e) => setCollabInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCollaborator();
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Collaboration Type</label>
                  <select className="form-select" value={collabType} onChange={(e) => setCollabType(e.target.value)}>
                    {COLLAB_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 5. Timeline & Additional Options */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">5</span>
                <span>Timeline &amp; Additional Options</span>
              </div>

              <div className="row g-3 align-items-center">
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Start Date</label>
                  <input type="date" className="form-control" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">End Date</label>
                  <input type="date" className="form-control" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div className="col-12 col-md-6 d-flex flex-wrap align-items-center gap-4 pt-md-3">
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={setMilestones} onChange={(e) => setSetMilestones(e.target.checked)} />
                    <span>Set Milestones</span>
                  </label>
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} />
                    <span>Allow Comments</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Project Preview */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Project Preview</span>
                </div>
                <a href="/research" className="small fw-semibold text-success text-decoration-none">
                  View Live →
                </a>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3" style={{ background: 'rgba(163, 230, 53, 0.14)', border: '1px solid rgba(163, 230, 53, 0.35)' }}>
                    {logoPreview ? (
                      <img src={logoPreview} alt="" className="w-100 h-100 object-fit-cover rounded-3" />
                    ) : (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#a3e635" strokeWidth="1.8" aria-hidden="true">
                        <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)" />
                        <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)" />
                        <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(90 12 12)" />
                        <circle cx="12" cy="12" r="2" fill="#a3e635" />
                      </svg>
                    )}
                  </div>

                  <h5 className="fw-bold text-white mb-1 px-2">
                    {title.trim() || ws.researchPreviewTitle}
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
                    {abstract.trim() || 'Research on innovative methodologies, experiments, and actionable outcomes.'}
                  </p>

                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill" style={{ background: '#c7d2fe', color: '#3730a3' }}>
                      <i className="bi bi-code-slash" />
                      Research
                    </span>
                    <span className="new-proj-pill" style={{ background: '#fde68a', color: '#92400e' }}>
                      <i className="bi bi-flag-fill" />
                      {priority}
                    </span>
                    <span className="new-proj-pill" style={{ background: '#bef264', color: '#1a2e05' }}>
                      <i className="bi bi-play-circle-fill" />
                      {status}
                    </span>
                  </div>

                  <div className="new-proj-preview-dates mb-3">
                    <span>
                      <i className="bi bi-calendar3 me-1" />
                      {formatShortDate(startDate)} – {formatShortDate(endDate)}
                    </span>
                    <span className="opacity-50">|</span>
                    <span>
                      <i className="bi bi-people-fill me-1" />
                      {memberCount} {memberCount === 1 ? 'Member' : 'Members'}
                    </span>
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

            {/* Research Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-journal-bookmark-fill text-primary" />
                  <span className="fw-bold small">Research Templates</span>
                </div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>

              <div className="row g-2">
                {activeTemplates.map((tpl) => {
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

            {/* Research Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Research Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Choose a clear research topic.',
                  'Set realistic timeline and goals.',
                  'Track progress regularly.',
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
          <a href="/research" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" />
            <span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner-border spinner-border-sm" />
                <span>Creating Research Project...</span>
              </>
            ) : (
              <>
                <i className="bi bi-rocket-takeoff-fill" />
                <span>Create Research Project</span>
                <i className="bi bi-arrow-right" />
              </>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function ResearchNewPage() {
  return (
    <ProtectedRoute>
      <ResearchNewContent />
    </ProtectedRoute>
  );
}
