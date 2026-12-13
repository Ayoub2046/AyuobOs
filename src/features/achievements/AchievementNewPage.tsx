import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import type { Achievement } from '../../types';
import { useToast } from '../../components/ui/Toast';

const CATEGORIES = [
  { label: 'Completed Projects', icon: 'bi-rocket-takeoff-fill', color: '#2563eb' },
  { label: 'Published Research', icon: 'bi-eyedropper', color: '#7c3aed' },
  { label: 'Completed Courses', icon: 'bi-mortarboard-fill', color: '#16a34a' },
  { label: 'Certificates', icon: 'bi-patch-check-fill', color: '#0ea5e9' },
  { label: 'Awards', icon: 'bi-award-fill', color: '#f59e0b' },
  { label: 'Major Milestones', icon: 'bi-flag-fill', color: '#0c2444' },
  { label: 'Personal Achievements', icon: 'bi-trophy-fill', color: '#65a30d' },
];

const TEMPLATES = [
  { id: 'launch', label: 'Project Launch', icon: 'bi-rocket-takeoff-fill', color: '#2563eb', category: 'Completed Projects', desc: 'Successfully shipped a major production release and verified all user milestones.' },
  { id: 'paper', label: 'Published Paper', icon: 'bi-journal-richtext', color: '#7c3aed', category: 'Published Research', desc: 'Accepted and published peer-reviewed research contributing to the field.' },
  { id: 'cert', label: 'Certification', icon: 'bi-patch-check-fill', color: '#16a34a', category: 'Certificates', desc: 'Completed specialization coursework and earned verified professional certification.' },
  { id: 'award', label: 'Award / Honor', icon: 'bi-award-fill', color: '#f59e0b', category: 'Awards', desc: 'Recognized for excellence, leadership, or innovation in a competitive event.' },
  { id: 'milestone', label: 'Major Milestone', icon: 'bi-flag-fill', color: '#0ea5e9', category: 'Major Milestones', desc: 'Reached a defining goal after consistent daily execution and focus.' },
  { id: 'personal', label: 'Personal Win', icon: 'bi-star-fill', color: '#65a30d', category: 'Personal Achievements', desc: 'Celebrated a meaningful personal growth breakthrough.' },
];

function AchievementNewContent() {
  const toast = useToast();
  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Awards');
  const [earnedDate, setEarnedDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCat = CATEGORIES.find((c) => c.label === category) || CATEGORIES[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Please enter an achievement title.'); return; }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.post<Achievement>('/api/achievements', {
        title: title.trim(),
        category,
        description: description.trim() || null,
        earned_at: earnedDate ? new Date(`${earnedDate}T12:00:00`).toISOString() : undefined,
      });
      toast.success(`Achievement "${created.title}" recorded!`);
      window.location.href = '/achievements';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save achievement';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Achievement" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#fef3c7', color: '#b45309' }}>
            <i className="bi bi-trophy-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Add Achievement</h1>
            <p className="text-muted small mb-0">Celebrate awards, certificates, published papers, and defining life milestones.</p>
          </div>
        </div>
        <a href="/achievements" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" /><span>Back to Achievements</span>
        </a>
      </div>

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
              <div className="new-proj-step-head"><span className="new-proj-step-num">1</span><span>Achievement Details</span></div>
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-1">Achievement Title <span className="text-danger">*</span></label>
                  <input className="form-control" required maxLength={200} placeholder="e.g. Winner — East Africa AI Innovation Challenge" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Date Earned</label>
                  <input type="date" className="form-control" value={earnedDate} onChange={(e) => setEarnedDate(e.target.value)} />
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-semibold small mb-2">Category</label>
                <div className="d-flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      className={`creator-choice-pill ${category === c.label ? 'active' : ''}`}
                      style={{ padding: '7px 13px', fontSize: 12.5 }}
                      onClick={() => setCategory(c.label)}
                    >
                      <i className={`bi ${c.icon}`} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label fw-semibold small mb-1">Story &amp; Impact</label>
                <textarea className="form-control" rows={4} maxLength={3000} placeholder="Share what you accomplished, what it took, and why this milestone matters..." value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Trophy Card Preview</span>
              </div>
              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3" style={{ background: 'rgba(250, 204, 21, 0.2)', borderColor: 'rgba(250, 204, 21, 0.5)', color: '#fde047' }}>
                    <i className={`bi ${selectedCat.icon}`} />
                  </div>
                  <h5 className="fw-bold text-white mb-1 px-2">{title.trim() || 'Your Milestone Title'}</h5>
                  <p className="small mb-3 px-2" style={{ color: 'rgba(226,232,240,0.82)', minHeight: 36 }}>
                    {description.trim() || 'Document your wins so you can look back on how far you’ve come.'}
                  </p>
                  <div className="d-flex justify-content-center mb-3">
                    <span className="new-proj-pill" style={{ background: '#fde047', color: '#422006' }}>
                      <i className={`bi ${selectedCat.icon}`} />{category}
                    </span>
                  </div>
                  <div className="new-proj-preview-dates">
                    <span><i className="bi bi-calendar-check me-1 text-warning" />Earned: {earnedDate}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2"><i className="bi bi-award-fill text-warning" /><span className="fw-bold small">Quick Presets</span></div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>
              <div className="row g-2">
                {TEMPLATES.map((tpl) => {
                  const active = selectedTpl === tpl.id;
                  return (
                    <div key={tpl.id} className="col-6 col-sm-4">
                      <button
                        type="button"
                        className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`}
                        onClick={() => { setSelectedTpl(tpl.id); setCategory(tpl.category); if (!description.trim()) setDescription(tpl.desc); }}
                      >
                        {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                        <div className="new-proj-template-ico" style={{ color: tpl.color }}><i className={`bi ${tpl.icon}`} /></div>
                        <div className="new-proj-template-lbl">{tpl.label}</div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/achievements" className="new-proj-cancel-btn text-decoration-none"><i className="bi bi-x-lg" /><span>Cancel</span></a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? <><span className="spinner-border spinner-border-sm" /><span>Saving Achievement...</span></> : <><i className="bi bi-trophy-fill" /><span>Save Achievement</span></>}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function AchievementNewPage() {
  return <ProtectedRoute><AchievementNewContent /></ProtectedRoute>;
}
