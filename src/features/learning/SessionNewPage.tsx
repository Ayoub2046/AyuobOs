import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Course, LearningPath, LearningSession } from '../../types';
import { useToast } from '../../components/ui/Toast';

const DURATION_PILLS = [25, 45, 60, 90, 120];

const TEMPLATES = [
  { id: 'lecture', label: 'Video Lecture', icon: 'bi-play-btn-fill', color: '#2563eb', duration: 45, notes: 'Key lecture takeaways:\n- \nQuestions to review:\n- ' },
  { id: 'coding', label: 'Coding Lab', icon: 'bi-terminal-fill', color: '#16a34a', duration: 90, notes: 'Built / practiced:\n- \nBugs solved:\n- ' },
  { id: 'reading', label: 'Paper Reading', icon: 'bi-journal-text', color: '#7c3aed', duration: 60, notes: 'Paper summary:\n- Main idea:\n- Methodology:\n- Critique:' },
  { id: 'exam', label: 'Exam Prep', icon: 'bi-pencil-square', color: '#f59e0b', duration: 60, notes: 'Practice problems solved:\n- \nWeak areas to revisit:\n- ' },
  { id: 'project', label: 'Project Build', icon: 'bi-rocket-takeoff-fill', color: '#0ea5e9', duration: 120, notes: 'Milestone shipped:\n- \nNext step:\n- ' },
  { id: 'review', label: 'Quick Review', icon: 'bi-lightning-charge-fill', color: '#0c2444', duration: 25, notes: 'Spaced repetition review & flashcards completed.' },
];

function SessionNewContent() {
  const toast = useToast();
  const paths = useApiList<LearningPath>('/api/learning/paths', { page_size: 100 });
  const courses = useApiList<Course>('/api/learning/courses', { page_size: 100 });

  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [pathId, setPathId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().slice(0, 10));
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [resourceUrl, setResourceUrl] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkedPath = paths.items.find((p) => p.id === pathId);
  const linkedCourse = courses.items.find((c) => c.id === courseId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Please enter a study session title.'); return; }
    if (!durationMinutes || durationMinutes < 1) { setError('Duration must be at least 1 minute.'); return; }

    setSubmitting(true);
    setError(null);
    try {
      const created = await api.post<LearningSession>('/api/learning/sessions', {
        learning_path_id: pathId || null,
        course_id: courseId || null,
        title: title.trim(),
        session_date: sessionDate,
        duration_minutes: Math.min(1440, Math.round(durationMinutes)),
        notes: notes.trim() || null,
        resource_url: resourceUrl.trim() || null,
      });
      toast.success(`Logged ${created.duration_minutes}m study session!`);
      window.location.href = '/learning';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to log session';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Log Study Session" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-clock-history" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Log Study Session</h1>
            <p className="text-muted small mb-0">Record focused study time to build your daily learning streak and analytics.</p>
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
              <div className="new-proj-step-head"><span className="new-proj-step-num">1</span><span>Session Details</span></div>
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-1">Session Title <span className="text-danger">*</span></label>
                  <input className="form-control" required maxLength={200} placeholder="e.g. Backpropagation & Gradient Descent Lab" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Session Date</label>
                  <input type="date" className="form-control" required value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Learning Path (Optional)</label>
                  <select className="form-select" value={pathId} onChange={(e) => setPathId(e.target.value)}>
                    <option value="">General Study</option>
                    {paths.items.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Course (Optional)</label>
                  <select className="form-select" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                    <option value="">None</option>
                    {courses.items.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />
              <div className="new-proj-step-head"><span className="new-proj-step-num">2</span><span>Duration &amp; Key Takeaways</span></div>

              <div className="row g-3 align-items-end mb-3">
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-2">Quick Duration</label>
                  <div className="d-flex flex-wrap gap-2">
                    {DURATION_PILLS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`creator-choice-pill ${durationMinutes === m ? 'active' : ''}`}
                        style={{ padding: '7px 14px', fontSize: 12.5 }}
                        onClick={() => setDurationMinutes(m)}
                      >
                        <span>{m} min</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Exact Minutes</label>
                  <input type="number" min={1} max={1440} className="form-control" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">Resource Link (Optional)</label>
                <input type="url" className="form-control" placeholder="https://..." value={resourceUrl} onChange={(e) => setResourceUrl(e.target.value)} />
              </div>

              <div>
                <label className="form-label fw-semibold small mb-1">Study Notes &amp; Reflection</label>
                <textarea className="form-control" rows={4} placeholder="What concepts clicked today? What should you revisit next?" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3 creator-preview-light">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Session Preview</span>
              </div>
              <div className="creator-preview-inner">
                <div className="d-flex align-items-center gap-3 mb-3">
                  <div className="creator-preview-circle-ico" style={{ background: '#e7f8cf', color: '#15803d' }}>
                    <i className="bi bi-fire" />
                  </div>
                  <div className="min-w-0 flex-grow-1">
                    <div className="fw-bold text-truncate">{title.trim() || 'Study Session Title'}</div>
                    <div className="small text-muted">{sessionDate}</div>
                  </div>
                  <span className="badge rounded-pill px-3 py-2 fw-bold" style={{ background: '#0c2444', color: '#97f827' }}>
                    {durationMinutes}m
                  </span>
                </div>
                {(linkedPath || linkedCourse) && (
                  <div className="d-flex flex-wrap gap-2 small text-muted mb-2">
                    {linkedPath && <span className="badge bg-primary-subtle text-primary">{linkedPath.title}</span>}
                    {linkedCourse && <span className="badge bg-success-subtle text-success">{linkedCourse.title}</span>}
                  </div>
                )}
                <div className="small text-muted border-top pt-2" style={{ whiteSpace: 'pre-line' }}>
                  {notes.trim() || 'Your session notes and reflection appear here.'}
                </div>
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2"><i className="bi bi-lightning-charge-fill text-primary" /><span className="fw-bold small">Session Templates</span></div>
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
                        onClick={() => { setSelectedTpl(tpl.id); setDurationMinutes(tpl.duration); if (!notes.trim()) setNotes(tpl.notes); }}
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
            {submitting ? <><span className="spinner-border spinner-border-sm" /><span>Logging Session...</span></> : <><i className="bi bi-check-lg fs-5" /><span>Log Study Session</span></>}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function SessionNewPage() {
  return <ProtectedRoute><SessionNewContent /></ProtectedRoute>;
}
