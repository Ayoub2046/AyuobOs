import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import type { Skill } from '../../types';
import { useToast } from '../../components/ui/Toast';

const CATEGORIES = [
  'Machine Learning',
  'Deep Learning',
  'Natural Language Processing',
  'Python',
  'Data Science',
  'Software Engineering',
  'Full-Stack Development',
  'Research Methodology',
  'Entrepreneurship',
  'Graphic and UI/UX Design',
];

const TEMPLATES = [
  { id: 'py', label: 'Python', icon: 'bi-filetype-py', color: '#2563eb', name: 'Python & NumPy', category: 'Python', level: 65, target: 95 },
  { id: 'pytorch', label: 'PyTorch / AI', icon: 'bi-cpu-fill', color: '#7c3aed', name: 'PyTorch & Deep Learning', category: 'Deep Learning', level: 45, target: 90 },
  { id: 'ts', label: 'TypeScript', icon: 'bi-code-square', color: '#0284c7', name: 'TypeScript & React', category: 'Full-Stack Development', level: 70, target: 95 },
  { id: 'sql', label: 'SQL & Data', icon: 'bi-database-fill', color: '#16a34a', name: 'PostgreSQL & Analytics', category: 'Data Science', level: 60, target: 90 },
  { id: 'design', label: 'UI/UX Design', icon: 'bi-palette-fill', color: '#f59e0b', name: 'Design Systems & Figma', category: 'Graphic and UI/UX Design', level: 55, target: 90 },
  { id: 'writing', label: 'Research Writing', icon: 'bi-journal-richtext', color: '#0c2444', name: 'Academic Paper Writing', category: 'Research Methodology', level: 50, target: 95 },
];

function masteryTier(level: number): string {
  if (level >= 85) return 'Expert';
  if (level >= 65) return 'Advanced';
  if (level >= 35) return 'Intermediate';
  return 'Beginner';
}

function SkillNewContent() {
  const toast = useToast();
  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Software Engineering');
  const [level, setLevel] = useState(40);
  const [targetLevel, setTargetLevel] = useState(90);
  const [assessedAt, setAssessedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Please enter a skill name.'); return; }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.post<Skill>('/api/learning/skills', {
        name: name.trim(),
        category,
        level: Math.min(100, Math.max(0, Math.round(level))),
        target_level: Math.min(100, Math.max(0, Math.round(targetLevel))),
        notes: notes.trim() || null,
        last_assessed_at: assessedAt || null,
      });
      toast.success(`Skill "${created.name}" added to your tracker!`);
      window.location.href = '/learning';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create skill';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Skill" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-bar-chart-steps" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Track New Skill</h1>
            <p className="text-muted small mb-0">Benchmark your current proficiency and set a clear mastery target.</p>
          </div>
        </div>
        <a href="/learning" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" /><span>Back to Learning</span>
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
              <div className="new-proj-step-head"><span className="new-proj-step-num">1</span><span>Skill Identity</span></div>
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Skill Name <span className="text-danger">*</span></label>
                  <input className="form-control" required maxLength={100} placeholder="e.g. PyTorch & Neural Networks" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Category</label>
                  <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />
              <div className="new-proj-step-head"><span className="new-proj-step-num">2</span><span>Proficiency &amp; Target Mastery</span></div>

              <div className="row g-4 mb-4">
                <div className="col-12 col-md-6">
                  <div className="d-flex justify-content-between small fw-semibold mb-1">
                    <span>Current Level</span>
                    <span className="text-primary">{level}% ({masteryTier(level)})</span>
                  </div>
                  <input type="range" className="form-range" min={0} max={100} value={level} onChange={(e) => setLevel(Number(e.target.value))} />
                </div>
                <div className="col-12 col-md-6">
                  <div className="d-flex justify-content-between small fw-semibold mb-1">
                    <span>Target Level</span>
                    <span className="text-success">{targetLevel}% ({masteryTier(targetLevel)})</span>
                  </div>
                  <input type="range" className="form-range" min={10} max={100} value={targetLevel} onChange={(e) => setTargetLevel(Number(e.target.value))} />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Assessment Date</label>
                  <input type="date" className="form-control" value={assessedAt} onChange={(e) => setAssessedAt(e.target.value)} />
                </div>
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-1">Practice Roadmap / Notes</label>
                  <textarea className="form-control" rows={3} placeholder="Projects, exercises, or benchmarks needed to reach your target..." value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Skill Card Preview</span>
              </div>
              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3"><i className="bi bi-bar-chart-steps" /></div>
                  <h5 className="fw-bold text-white mb-1">{name.trim() || 'Skill Name'}</h5>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill pill-cat">{category}</span>
                    <span className="new-proj-pill" style={{ background: '#a3e635', color: '#0c2444' }}>{masteryTier(level)}</span>
                  </div>
                  <div className="text-start px-2 mb-2">
                    <div className="d-flex justify-content-between small text-white mb-1">
                      <span>Current: {level}%</span>
                      <span style={{ color: '#a3e635' }}>Goal: {targetLevel}%</span>
                    </div>
                    <div className="position-relative rounded-pill overflow-hidden" style={{ height: 9, background: 'rgba(255,255,255,0.16)' }}>
                      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${targetLevel}%`, background: 'rgba(163, 230, 53, 0.25)' }} />
                      <div style={{ position: 'relative', height: '100%', width: `${level}%`, background: 'linear-gradient(90deg, #a3e635, #4ade80)' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2"><i className="bi bi-stars text-primary" /><span className="fw-bold small">Popular Skills</span></div>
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
                        onClick={() => { setSelectedTpl(tpl.id); setName(tpl.name); setCategory(tpl.category); setLevel(tpl.level); setTargetLevel(tpl.target); }}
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
          <a href="/learning" className="new-proj-cancel-btn text-decoration-none"><i className="bi bi-x-lg" /><span>Cancel</span></a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? <><span className="spinner-border spinner-border-sm" /><span>Saving Skill...</span></> : <><i className="bi bi-check-lg fs-5" /><span>Add Skill</span></>}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function SkillNewPage() {
  return <ProtectedRoute><SkillNewContent /></ProtectedRoute>;
}
