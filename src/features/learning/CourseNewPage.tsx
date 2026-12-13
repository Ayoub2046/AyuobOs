import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Course, LearningPath } from '../../types';
import { useToast } from '../../components/ui/Toast';

type CourseStatus = 'Not Started' | 'In Progress' | 'Completed';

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

const PROVIDERS = ['Coursera', 'MIT OpenCourseWare', 'Stanford Online', 'DeepLearning.AI', 'Udemy', 'University / ZUST', 'YouTube / Self-Study'];

const TEMPLATES = [
  { id: 'dl', label: 'Deep Learning', icon: 'bi-cpu-fill', color: '#2563eb', provider: 'DeepLearning.AI', category: 'Deep Learning', hours: '35' },
  { id: 'web', label: 'Full-Stack Web', icon: 'bi-laptop', color: '#0ea5e9', provider: 'Coursera', category: 'Full-Stack Development', hours: '40' },
  { id: 'py', label: 'Python Mastery', icon: 'bi-code-slash', color: '#16a34a', provider: 'MIT OpenCourseWare', category: 'Python', hours: '25' },
  { id: 'ds', label: 'Data Science', icon: 'bi-bar-chart-fill', color: '#7c3aed', provider: 'Coursera', category: 'Data Science', hours: '30' },
  { id: 'nlp', label: 'NLP & LLMs', icon: 'bi-chat-square-text-fill', color: '#0c2444', provider: 'Stanford Online', category: 'Natural Language Processing', hours: '28' },
  { id: 'ux', label: 'UI/UX Systems', icon: 'bi-palette-fill', color: '#f59e0b', provider: 'Udemy', category: 'Graphic and UI/UX Design', hours: '18' },
];

function CourseNewContent() {
  const toast = useToast();
  const paths = useApiList<LearningPath>('/api/learning/paths', { page_size: 100 });

  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('Coursera');
  const [pathId, setPathId] = useState('');
  const [category, setCategory] = useState('Machine Learning');
  const [status, setStatus] = useState<CourseStatus>('In Progress');
  const [hoursTotal, setHoursTotal] = useState('20');
  const [hoursCompleted, setHoursCompleted] = useState('0');
  const [url, setUrl] = useState('');
  const [certificateName, setCertificateName] = useState('');
  const [startedAt, setStartedAt] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalH = Math.max(0, Number(hoursTotal) || 0);
  const doneH = Math.max(0, Number(hoursCompleted) || 0);
  const computedProgress = status === 'Completed' ? 100 : totalH > 0 ? Math.min(100, Math.round((doneH / totalH) * 100)) : 0;
  const linkedPath = paths.items.find((p) => p.id === pathId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a course title.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.post<Course>('/api/learning/courses', {
        learning_path_id: pathId || null,
        title: title.trim(),
        provider: provider.trim() || null,
        category,
        description: description.trim() || null,
        url: url.trim() || null,
        status,
        progress: computedProgress,
        hours_total: totalH,
        hours_completed: status === 'Completed' ? totalH : doneH,
        certificate_name: certificateName.trim() || null,
        started_at: startedAt || null,
        completed_at: status === 'Completed' ? new Date().toISOString().slice(0, 10) : null,
      });
      toast.success(`Course "${created.title}" added!`);
      window.location.href = '/learning';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create course';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Course" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-mortarboard-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Add New Course</h1>
            <p className="text-muted small mb-0">Enroll in a course, track hours completed, and link it to a learning path.</p>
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
              <div className="new-proj-step-head"><span className="new-proj-step-num">1</span><span>Course Information</span></div>
              <div className="row g-3 mb-4">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-semibold small mb-1">Course Title <span className="text-danger">*</span></label>
                  <input className="form-control" required maxLength={200} placeholder="e.g. Deep Learning Specialization" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Provider / Platform</label>
                  <input className="form-control" list="course-providers" placeholder="Coursera, MIT OCW..." value={provider} onChange={(e) => setProvider(e.target.value)} />
                  <datalist id="course-providers">{PROVIDERS.map((p) => <option key={p} value={p} />)}</datalist>
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Category</label>
                  <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Learning Path (Optional)</label>
                  <select className="form-select" value={pathId} onChange={(e) => setPathId(e.target.value)}>
                    <option value="">Standalone Course</option>
                    {paths.items.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label fw-semibold small mb-1">Syllabus / Description</label>
                  <textarea className="form-control" rows={3} placeholder="Key modules, projects, and outcomes you want to master..." value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
              </div>

              <hr className="my-3 opacity-10" />
              <div className="new-proj-step-head"><span className="new-proj-step-num">2</span><span>Progress, Hours &amp; Resources</span></div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Course Status</label>
                <div className="d-flex flex-wrap gap-2">
                  {(['Not Started', 'In Progress', 'Completed'] as CourseStatus[]).map((s) => (
                    <button key={s} type="button" className={`creator-choice-pill ${status === s ? 'active' : ''}`} style={{ padding: '7px 16px', fontSize: 12.5 }} onClick={() => setStatus(s)}>
                      <span>{s}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-3">
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Total Hours</label>
                  <input type="number" min="0" step="0.5" className="form-control" value={hoursTotal} onChange={(e) => setHoursTotal(e.target.value)} />
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Completed Hours</label>
                  <input type="number" min="0" step="0.5" className="form-control" value={hoursCompleted} onChange={(e) => setHoursCompleted(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Start Date</label>
                  <input type="date" className="form-control" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Course URL (Optional)</label>
                  <input type="url" className="form-control" placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Certificate Title (Optional)</label>
                  <input className="form-control" placeholder="e.g. Verified Specialization Certificate" value={certificateName} onChange={(e) => setCertificateName(e.target.value)} />
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Course Preview</span>
              </div>
              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3"><i className="bi bi-mortarboard-fill" /></div>
                  <h5 className="fw-bold text-white mb-1 px-2">{title.trim() || 'Course Title'}</h5>
                  <div className="small mb-3" style={{ color: '#bae6fd' }}>{provider || 'Self-Paced'}</div>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill pill-cat">{category}</span>
                    <span className="new-proj-pill pill-status">{status}</span>
                    <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}>{totalH}h</span>
                  </div>
                  <div className="d-flex align-items-center gap-2 px-1 mb-2">
                    <div className="flex-grow-1 rounded-pill overflow-hidden" style={{ height: 7, background: 'rgba(255,255,255,0.16)' }}>
                      <div style={{ width: `${Math.max(computedProgress, 6)}%`, height: '100%', background: 'linear-gradient(90deg, #a3e635, #4ade80)' }} />
                    </div>
                    <span className="small fw-bold text-white">{computedProgress}%</span>
                  </div>
                  {linkedPath && <div className="new-proj-preview-dates"><span><i className="bi bi-signpost-split me-1" />{linkedPath.title}</span></div>}
                </div>
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2"><i className="bi bi-book-half text-primary" /><span className="fw-bold small">Course Presets</span></div>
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
                        onClick={() => { setSelectedTpl(tpl.id); setProvider(tpl.provider); setCategory(tpl.category); setHoursTotal(tpl.hours); }}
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
            {submitting ? <><span className="spinner-border spinner-border-sm" /><span>Adding Course...</span></> : <><i className="bi bi-check-lg fs-5" /><span>Add Course</span></>}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function CourseNewPage() {
  return <ProtectedRoute><CourseNewContent /></ProtectedRoute>;
}
