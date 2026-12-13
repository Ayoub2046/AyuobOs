import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import type { LearningTrack } from '../../types';
import { LEARNING_TRACK_OPTIONS } from '../learning/learningTracks';
import { useToast } from '../../components/ui/Toast';

function generatePassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

const ROLE_PRESETS: Array<{ id: string; label: string; icon: string; color: string; role: string; track: LearningTrack }> = [
  { id: 'health', label: 'Health Science', icon: 'bi-heart-pulse-fill', color: '#0d9488', role: 'Health Science Student', track: 'health_science' },
  { id: 'agri', label: 'Agricultural Sci.', icon: 'bi-tree-fill', color: '#16a34a', role: 'Agricultural Science Student', track: 'agricultural_science' },
  { id: 'student', label: 'CS / Tech Student', icon: 'bi-mortarboard-fill', color: '#2563eb', role: 'University Student', track: 'tech' },
  { id: 'dev', label: 'Developer', icon: 'bi-code-slash', color: '#0284c7', role: 'Software Developer', track: 'tech' },
  { id: 'researcher', label: 'Researcher', icon: 'bi-eyedropper', color: '#7c3aed', role: 'AI & Data Researcher', track: 'tech' },
  { id: 'personal', label: 'Daily Planner', icon: 'bi-person-check-fill', color: '#0ea5e9', role: 'Personal Workspace', track: 'tech' },
];

function UserNewContent() {
  const toast = useToast();
  const [selectedPreset, setSelectedPreset] = useState<string>('personal');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(() => generatePassword(12));
  const [showPwd, setShowPwd] = useState(true);
  const [roleTitle, setRoleTitle] = useState('Personal Workspace');
  const [learningTrack, setLearningTrack] = useState<LearningTrack>('tech');
  const [location, setLocation] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string } | null>(null);

  const initials = (fullName.trim() || 'FR')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setError('Full name, valid email, and a password of at least 8 characters are required.');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/api/admin/users', {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        professional_identity: roleTitle.trim() || 'Personal Workspace',
        location: location.trim() || undefined,
        learning_track: learningTrack,
      });
      setCreatedCreds({ name: fullName.trim(), email: email.trim().toLowerCase(), password });
      toast.success('Friend workspace created!', `${fullName.trim()} now has their own isolated AYUOB OS account.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create account';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const copyInvite = async () => {
    if (!createdCreds) return;
    const text = `Welcome to AYUOB OS!\nLogin: ${window.location.origin}/login\nEmail: ${createdCreds.email}\nTemporary Password: ${createdCreds.password}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Login details copied to clipboard');
    } catch {
      toast.info('Copy the credentials shown above.');
    }
  };

  return (
    <AppShell title="Create User Account" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-person-plus-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Create Friend Account</h1>
            <p className="text-muted small mb-0">Provision a 100% isolated personal AYUOB OS workspace — zero data shared with Super Admin.</p>
          </div>
        </div>
        <a href="/users" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" /><span>Back to Users &amp; Friends</span>
        </a>
      </div>

      {createdCreds ? (
        <div className="card border-0 p-4 mb-4 creator-preview-light">
          <div className="d-flex align-items-center gap-3 mb-3">
            <div className="new-proj-hero-icon" style={{ background: '#bbf769', color: '#0c2444' }}>
              <i className="bi bi-check-lg" />
            </div>
            <div>
              <h4 className="fw-bold mb-0">{createdCreds.name}’s Workspace is Ready!</h4>
              <p className="text-muted small mb-0">Share these login details — they can update their password anytime in Settings or Profile.</p>
            </div>
          </div>
          <div className="creator-preview-inner mb-3">
            <div className="row g-2 small">
              <div className="col-12 col-md-4"><strong className="d-block text-muted">Login URL</strong><code>{typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login'}</code></div>
              <div className="col-12 col-md-4"><strong className="d-block text-muted">Email</strong><code>{createdCreds.email}</code></div>
              <div className="col-12 col-md-4"><strong className="d-block text-muted">Temporary Password</strong><code>{createdCreds.password}</code></div>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="new-proj-submit-btn" onClick={() => void copyInvite()}>
              <i className="bi bi-clipboard-check" /><span>Copy Invite Details</span>
            </button>
            <button
              type="button"
              className="new-proj-cancel-btn"
              onClick={() => {
                setCreatedCreds(null);
                setFullName('');
                setEmail('');
                setPassword(generatePassword(12));
              }}
            >
              <i className="bi bi-plus-lg" /><span>Create Another User</span>
            </button>
            <a href="/users" className="new-proj-cancel-btn text-decoration-none">
              <i className="bi bi-people" /><span>View All Users</span>
            </a>
          </div>
        </div>
      ) : (
        <>
          {error && (
            <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 py-2 px-3 small">
              <i className="bi bi-exclamation-triangle-fill" /><span>{error}</span>
              <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="row g-4 align-items-start">
              <div className="col-12 col-xl-8">
                <div className="card border-0 p-3 p-md-4 mb-4">
                  <div className="new-proj-step-head"><span className="new-proj-step-num">1</span><span>User Profile &amp; Credentials</span></div>
                  <div className="row g-3 mb-4">
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small mb-1">Full Name <span className="text-danger">*</span></label>
                      <input className="form-control" required placeholder="e.g. Abdullahi Hassan" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small mb-1">Email Address <span className="text-danger">*</span></label>
                      <input type="email" className="form-control" required placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-7">
                      <label className="form-label fw-semibold small mb-1">Initial Password <span className="text-danger">*</span></label>
                      <div className="input-group">
                        <input
                          type={showPwd ? 'text' : 'password'}
                          className="form-control"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button type="button" className="btn btn-outline-secondary" onClick={() => setShowPwd((v) => !v)} title="Toggle visibility">
                          <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`} />
                        </button>
                        <button type="button" className="btn btn-outline-secondary" onClick={() => setPassword(generatePassword(12))} title="Generate strong password">
                          <i className="bi bi-shuffle" />
                        </button>
                      </div>
                    </div>
                    <div className="col-12 col-md-5">
                      <label className="form-label fw-semibold small mb-1">Role / Workspace Label</label>
                      <input className="form-control" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
                    </div>
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold small mb-1">Location (Optional)</label>
                      <input className="form-control" placeholder="e.g. Baidoa, Somalia" value={location} onChange={(e) => setLocation(e.target.value)} />
                    </div>
                  </div>

                  <hr className="my-3 opacity-10" />

                  <div className="new-proj-step-head"><span className="new-proj-step-num">2</span><span>Learning Dashboard Specialization</span></div>
                  <p className="text-muted small mb-3">
                    Tailors the student’s <strong>Learning Hub</strong> and study templates to their academic field without altering other dashboards.
                  </p>
                  <div className="row g-2">
                    {LEARNING_TRACK_OPTIONS.map((opt) => {
                      const active = learningTrack === opt.id;
                      return (
                        <div key={opt.id} className="col-12 col-md-4">
                          <button
                            type="button"
                            className={`new-proj-template-tile w-100 h-100 p-3 text-start align-items-start ${active ? 'active' : ''}`}
                            onClick={() => {
                              setLearningTrack(opt.id);
                              if (!roleTitle || roleTitle === 'Personal Workspace' || roleTitle.includes('Student')) {
                                setRoleTitle(opt.defaultRole);
                              }
                            }}
                          >
                            {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                            <div className="d-flex align-items-center gap-2 mb-1">
                              <i className={`bi ${opt.icon} fs-5`} style={{ color: opt.color }} />
                              <span className="fw-bold small">{opt.shortLabel}</span>
                            </div>
                            <div className="text-muted" style={{ fontSize: 11.5, lineHeight: 1.35 }}>{opt.desc}</div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="col-12 col-xl-4 d-flex flex-column gap-4">
                <div className="card border-0 p-3">
                  <div className="d-flex align-items-center gap-2 mb-3">
                    <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                    <span className="fw-bold small">Workspace Card Preview</span>
                  </div>
                  <div className="new-proj-preview-stage">
                    <div className="new-proj-preview-waves" />
                    <div className="position-relative z-1 text-center">
                      <div className="new-proj-preview-badge mx-auto mb-3 fw-bold" style={{ fontSize: 22 }}>
                        {initials}
                      </div>
                      <h5 className="fw-bold text-white mb-1">{fullName.trim() || 'Friend Name'}</h5>
                      <div className="small mb-3" style={{ color: '#bae6fd' }}>{email.trim() || 'friend@example.com'}</div>
                      <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                        <span className="new-proj-pill" style={{ background: '#a3e635', color: '#0c2444' }}>
                          <i className="bi bi-shield-lock-fill" />Isolated Data
                        </span>
                        <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0' }}>
                          {LEARNING_TRACK_OPTIONS.find((t) => t.id === learningTrack)?.shortLabel || 'Tech & General'}
                        </span>
                      </div>
                      <div className="new-proj-preview-dates">
                        <span><i className="bi bi-geo-alt me-1" />{location.trim() || 'Private Personal OS'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card border-0 p-3">
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <div className="d-flex align-items-center gap-2"><i className="bi bi-person-badge text-primary" /><span className="fw-bold small">Role Presets</span></div>
                    <span className="small fw-semibold text-success">Click to apply</span>
                  </div>
                  <div className="row g-2">
                    {ROLE_PRESETS.map((p) => {
                      const active = selectedPreset === p.id;
                      return (
                        <div key={p.id} className="col-6 col-sm-4">
                          <button
                            type="button"
                            className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`}
                            onClick={() => { setSelectedPreset(p.id); setRoleTitle(p.role); setLearningTrack(p.track); }}
                          >
                            {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                            <div className="new-proj-template-ico" style={{ color: p.color }}><i className={`bi ${p.icon}`} /></div>
                            <div className="new-proj-template-lbl">{p.label}</div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
              <a href="/users" className="new-proj-cancel-btn text-decoration-none"><i className="bi bi-x-lg" /><span>Cancel</span></a>
              <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
                {submitting ? <><span className="spinner-border spinner-border-sm" /><span>Creating Account...</span></> : <><i className="bi bi-person-check-fill" /><span>Create Friend Account</span></>}
              </button>
            </div>
          </form>
        </>
      )}
    </AppShell>
  );
}

export default function UserNewPage() {
  return <ProtectedRoute ownerOnly><UserNewContent /></ProtectedRoute>;
}
