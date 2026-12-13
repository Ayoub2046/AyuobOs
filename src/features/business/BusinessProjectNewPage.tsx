import { useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import UserAvatar from '../../components/ui/UserAvatar';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import type { Client, Priority, Project, ProjectStatus } from '../../types';
import { useToast } from '../../components/ui/Toast';

interface BizTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  service: string;
  priority: Priority;
  status: ProjectStatus;
  technologies: string[];
  description: string;
}

const TEMPLATES: BizTemplate[] = [
  {
    id: 'saas',
    label: 'SaaS Platform',
    icon: 'bi-layers-fill',
    color: '#2563eb',
    service: 'Web Development',
    priority: 'High',
    status: 'Planning',
    technologies: ['React', 'Node.js', 'PostgreSQL', 'SaaS'],
    description: 'Multi-tenant cloud software product with billing, analytics, and role-based access.',
  },
  {
    id: 'website',
    label: 'Client Website',
    icon: 'bi-globe2',
    color: '#0ea5e9',
    service: 'Web Development',
    priority: 'Medium',
    status: 'In Progress',
    technologies: ['Astro', 'SEO', 'Responsive UI'],
    description: 'High-converting corporate website, portfolio, and CMS tailored for brand growth.',
  },
  {
    id: 'mobile-app',
    label: 'Mobile / PWA',
    icon: 'bi-phone-fill',
    color: '#16a34a',
    service: 'App Development',
    priority: 'High',
    status: 'Planning',
    technologies: ['PWA', 'React Native', 'Offline Sync'],
    description: 'Fast mobile-first customer application with push notifications and clean UX.',
  },
  {
    id: 'ui-ux',
    label: 'UI/UX Redesign',
    icon: 'bi-palette-fill',
    color: '#7c3aed',
    service: 'UI/UX Design',
    priority: 'Medium',
    status: 'Planning',
    technologies: ['Figma', 'Design System', 'Prototyping'],
    description: 'Complete visual identity, interactive prototypes, and component design system.',
  },
  {
    id: 'ai-sol',
    label: 'AI Solution',
    icon: 'bi-cpu-fill',
    color: '#0c2444',
    service: 'AI Solutions',
    priority: 'High',
    status: 'Idea',
    technologies: ['Python', 'LLM', 'Automation'],
    description: 'Custom AI workflow, intelligent assistant, or predictive analytics deployment.',
  },
  {
    id: 'consulting',
    label: 'IT Consulting',
    icon: 'bi-headset',
    color: '#f59e0b',
    service: 'IT Consulting',
    priority: 'Medium',
    status: 'In Progress',
    technologies: ['Cloud Strategy', 'Security', 'Training'],
    description: 'Digital transformation roadmap, infrastructure audit, and technical advisory.',
  },
];

const SERVICES = ['Web Development', 'App Development', 'UI/UX Design', 'Digital Marketing', 'AI Solutions', 'IT Consulting'];
const STATUSES: ProjectStatus[] = ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed'];

function fmtDate(iso: string): string {
  if (!iso) return 'TBD';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function BusinessProjectNewContent() {
  const { profile } = useAuth();
  const toast = useToast();
  const clients = useApiList<Client>('/api/business/clients', { page_size: 100 });
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedTpl, setSelectedTpl] = useState<string>('saas');
  const [name, setName] = useState('');
  const [service, setService] = useState('Web Development');
  const [clientId, setClientId] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('High');
  const [status, setStatus] = useState<ProjectStatus>('Planning');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState('');
  const [budget, setBudget] = useState('');
  const [techs, setTechs] = useState<string[]>(['Web', 'Client Delivery']);
  const [techInput, setTechInput] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [memberInput, setMemberInput] = useState('');
  const [addDeadlineEvent, setAddDeadlineEvent] = useState(true);

  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedClient = clients.items.find((c) => c.id === clientId);
  const brandLabel = profile?.is_owner ? 'JSOM TECH' : 'Business Workspace';

  const applyTemplate = (tpl: BizTemplate) => {
    setSelectedTpl(tpl.id);
    setService(tpl.service);
    setPriority(tpl.priority);
    setStatus(tpl.status);
    setTechs([...tpl.technologies]);
    if (!description.trim()) setDescription(tpl.description);
  };

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, SVG, or WebP logo.');
      return;
    }
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  };

  const addTech = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!techs.includes(clean)) setTechs((p) => [...p, clean]);
    setTechInput('');
  };

  const addMember = () => {
    const clean = memberInput.trim();
    if (!clean) return;
    if (!members.includes(clean)) setMembers((p) => [...p, clean]);
    setMemberInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a business project name.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let projectImage: string | null = null;
      if (logoFile) {
        try {
          const ticket = await api.post<{ path: string; token: string }>('/api/projects/logo-upload-url', {
            filename: logoFile.name,
            contentType: logoFile.type,
          });
          const sb = getSupabase();
          if (sb && ticket?.path && ticket?.token) {
            const { error: upErr } = await sb.storage.from('ayuob-files').uploadToSignedUrl(ticket.path, ticket.token, logoFile);
            if (!upErr) projectImage = ticket.path;
          }
        } catch {
          // non-blocking upload fallback
        }
      }

      const notesParts = [
        `Service Line: ${service}`,
        selectedClient ? `Client: ${selectedClient.name}${selectedClient.company ? ` (${selectedClient.company})` : ''}` : '',
        budget.trim() ? `Contract Budget: $${budget.trim()}` : '',
      ].filter(Boolean);

      const created = await api.post<Project>('/api/projects', {
        name: trimmed,
        description: description.trim() || null,
        category: 'Business',
        status,
        priority,
        progress_mode: 'auto_tasks',
        start_date: startDate || null,
        deadline: deadline || null,
        estimated_budget: budget.trim() ? Number(budget) : 0,
        technologies: Array.from(new Set([service, ...techs])),
        team_members: members.map((m) => ({ name: m })),
        project_image: projectImage,
        notes: notesParts.join(' · ') || null,
      });

      if (addDeadlineEvent && deadline) {
        try {
          await api.post('/api/calendar', {
            title: `Delivery Deadline: ${trimmed}`,
            description: notesParts.join(' · '),
            type: 'Project deadline',
            start_at: new Date(`${deadline}T09:00:00`).toISOString(),
            end_at: new Date(`${deadline}T10:00:00`).toISOString(),
            all_day: true,
            project_id: created.id,
            color: '#0c2444',
          });
        } catch {
          // non-blocking
        }
      }

      toast.success(`Business project "${created.name}" created!`);
      window.location.href = '/business';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create business project';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Business Project" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-briefcase-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Business Project</h1>
            <p className="text-muted small mb-0">
              Launch a client deliverable, digital product, or venture project inside {brandLabel}.
            </p>
          </div>
        </div>
        <a href="/business" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back to Business</span>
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
              {/* 1. Project Identity */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Business Project Identity</span>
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
                        <img src={logoPreview} alt="Logo" className="new-proj-upload-thumb" />
                        <span className="small text-muted mt-2" style={{ fontSize: 11 }}>Replace</span>
                      </div>
                    ) : (
                      <>
                        <div className="new-proj-upload-ico"><i className="bi bi-building-add" /></div>
                        <div className="fw-semibold small mt-2">Upload Logo</div>
                        <div className="text-muted" style={{ fontSize: 11 }}>(PNG, JPG, SVG)</div>
                      </>
                    )}
                    <input ref={fileRef} type="file" accept="image/*" className="d-none" onChange={handleLogoPick} />
                  </div>
                </div>

                <div className="col-12 col-sm-8 col-md-9 d-flex flex-column gap-3">
                  <div className="row g-3">
                    <div className="col-12 col-md-7">
                      <label className="form-label fw-semibold small mb-1">
                        Project Name <span className="text-danger">*</span>
                      </label>
                      <input
                        className="form-control"
                        required
                        maxLength={200}
                        placeholder="e.g. E-MADAARIS School SaaS v2.0"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small mb-1">Client (Optional)</label>
                      <select className="form-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                        <option value="">Internal / Product Venture</option>
                        {clients.items.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}{c.company ? ` — ${c.company}` : ''}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label fw-semibold small mb-1">Scope &amp; Deliverables</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      maxLength={1000}
                      placeholder="Outline client requirements, business objectives, and key deliverables..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Service Line & Commercial Details */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Service Line &amp; Commercial Details</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Service Category</label>
                <div className="d-flex flex-wrap gap-2">
                  {SERVICES.map((svc) => (
                    <button
                      key={svc}
                      type="button"
                      className={`creator-choice-pill ${service === svc ? 'active' : ''}`}
                      style={{ padding: '7px 13px', fontSize: 12.5 }}
                      onClick={() => setService(svc)}
                    >
                      <span>{svc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Priority</label>
                  <select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                    {(['Low', 'Medium', 'High', 'Critical'] as Priority[]).map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Status</label>
                  <select className="form-select" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Start Date</label>
                  <input type="date" className="form-control" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Delivery Deadline</label>
                  <input type="date" className="form-control" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Budget / Contract Value</label>
                  <div className="input-group">
                    <span className="input-group-text">$</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="form-control"
                      placeholder="2500"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                    />
                  </div>
                </div>
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-1">Tech Stack &amp; Tags</label>
                  <div className="creator-tags-input">
                    {techs.map((t) => (
                      <span key={t} className="creator-tag-chip">
                        {t}
                        <button type="button" onClick={() => setTechs((p) => p.filter((x) => x !== t))}><i className="bi bi-x" /></button>
                      </span>
                    ))}
                    <input
                      type="text"
                      placeholder="Add tag & Enter..."
                      value={techInput}
                      onChange={(e) => setTechInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTech(techInput); }
                      }}
                    />
                  </div>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Delivery Team & Schedule */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Delivery Team &amp; Options</span>
              </div>

              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-7">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <UserAvatar avatarUrl={profile?.avatar_url} name={profile?.full_name || 'You'} className="new-proj-member-avatar" />
                    {members.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className="new-proj-member-avatar new-proj-member-initials border-0"
                        title={`Remove ${m}`}
                        onClick={() => setMembers((p) => p.filter((x) => x !== m))}
                      >
                        {m.slice(0, 2).toUpperCase()}
                      </button>
                    ))}
                    <button type="button" className="new-proj-add-member-btn" onClick={addMember}><i className="bi bi-plus-lg" /></button>
                    <input
                      className="form-control flex-grow-1"
                      style={{ minWidth: 150 }}
                      placeholder="Add team member..."
                      value={memberInput}
                      onChange={(e) => setMemberInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addMember(); } }}
                    />
                  </div>
                </div>
                <div className="col-12 col-md-5">
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={addDeadlineEvent} onChange={(e) => setAddDeadlineEvent(e.target.checked)} />
                    <span>Add Delivery Deadline to Calendar</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Business Preview */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Business Project Preview</span>
                </div>
                <span className="badge rounded-pill" style={{ background: '#e7f8cf', color: '#14532d' }}>{brandLabel}</span>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3">
                    {logoPreview ? (
                      <img src={logoPreview} alt="" className="w-100 h-100 object-fit-cover rounded-3" />
                    ) : (
                      <i className="bi bi-briefcase-fill" />
                    )}
                  </div>
                  <h5 className="fw-bold text-white mb-1 px-2">{name.trim() || 'Business Project Name'}</h5>
                  <div className="small mb-2" style={{ color: '#a3e635', fontSize: 12 }}>
                    {selectedClient ? `${selectedClient.name}${selectedClient.company ? ` · ${selectedClient.company}` : ''}` : service}
                  </div>
                  <p className="small mb-3 px-2" style={{ color: 'rgba(226,232,240,0.8)', minHeight: 34 }}>
                    {description.trim() || 'Client deliverables, budget, and timeline preview.'}
                  </p>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill pill-cat"><i className="bi bi-briefcase" />{service}</span>
                    <span className="new-proj-pill pill-prio"><i className="bi bi-flag-fill" />{priority}</span>
                    <span className="new-proj-pill pill-status"><i className="bi bi-play-circle-fill" />{status}</span>
                  </div>
                  <div className="new-proj-preview-dates">
                    <span><i className="bi bi-cash-coin me-1 text-success" />{budget ? `$${Number(budget).toLocaleString()}` : 'No budget set'}</span>
                    <span className="opacity-50">|</span>
                    <span><i className="bi bi-calendar3 me-1" />Due: {fmtDate(deadline)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-grid-1x2-fill text-primary" />
                  <span className="fw-bold small">Business Templates</span>
                </div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>
              <div className="row g-2">
                {TEMPLATES.map((tpl) => {
                  const active = selectedTpl === tpl.id;
                  return (
                    <div key={tpl.id} className="col-6 col-sm-4">
                      <button type="button" className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`} onClick={() => applyTemplate(tpl)}>
                        {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                        <div className="new-proj-template-ico" style={{ color: tpl.color }}><i className={`bi ${tpl.icon}`} /></div>
                        <div className="new-proj-template-lbl">{tpl.label}</div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Delivery Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Link a client and contract budget for revenue tracking.',
                  'Break scope into tasks under Business Assignments.',
                  'Track invoices and milestones from the Business hub.',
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

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/business" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" />
            <span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <><span className="spinner-border spinner-border-sm" /><span>Creating Project...</span></>
            ) : (
              <><i className="bi bi-rocket-takeoff-fill" /><span>Create Business Project</span><i className="bi bi-arrow-right" /></>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function BusinessProjectNewPage() {
  return (
    <ProtectedRoute ownerOnly>
      <BusinessProjectNewContent />
    </ProtectedRoute>
  );
}
