import { useEffect, useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { ResearchExperiment, ResearchProject } from '../../types';
import { useToast } from '../../components/ui/Toast';

type ExperimentStatus = 'Planned' | 'Running' | 'Completed' | 'Failed' | 'Archived';

interface ExperimentTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  status: ExperimentStatus;
  hypothesis: string;
  method: string;
}

const TEMPLATES: ExperimentTemplate[] = [
  {
    id: 'ml-benchmark',
    label: 'ML Benchmark',
    icon: 'bi-cpu-fill',
    color: '#2563eb',
    status: 'Planned',
    hypothesis: 'Fine-tuning the target model on domain-specific data will reduce validation error by >10% over baseline.',
    method: '1. Split dataset (80/10/10 stratified).\n2. Train baseline vs proposed architecture with identical seeds.\n3. Evaluate F1, RMSE, and latency.',
  },
  {
    id: 'ablation',
    label: 'Ablation Study',
    icon: 'bi-sliders2',
    color: '#7c3aed',
    status: 'Running',
    hypothesis: 'Removing individual feature blocks will isolate each component’s contribution to overall accuracy.',
    method: '1. Fix hyperparameters.\n2. Run controlled trials disabling one module at a time.\n3. Compare delta across 5 runs.',
  },
  {
    id: 'ab-eval',
    label: 'A/B Evaluation',
    icon: 'bi-layout-split',
    color: '#16a34a',
    status: 'Planned',
    hypothesis: 'Variant B improves completion speed and user comprehension compared to Variant A.',
    method: '1. Randomize participant cohorts.\n2. Measure task completion time and accuracy.\n3. Run significance test (p < 0.05).',
  },
  {
    id: 'simulation',
    label: 'Simulation Run',
    icon: 'bi-activity',
    color: '#0ea5e9',
    status: 'Running',
    hypothesis: 'Monte Carlo simulations across 1,000 scenarios reveal edge-case stability boundaries.',
    method: '1. Define parameter ranges.\n2. Execute batch simulations.\n3. Aggregate 95% confidence intervals.',
  },
  {
    id: 'dataset',
    label: 'Dataset Audit',
    icon: 'bi-database-check',
    color: '#0c2444',
    status: 'Planned',
    hypothesis: 'Data cleaning and class balancing will eliminate label drift and improve generalization.',
    method: '1. Inspect missingness & outliers.\n2. Deduplicate and normalize fields.\n3. Re-benchmark model fairness.',
  },
  {
    id: 'field',
    label: 'Field Trial',
    icon: 'bi-compass-fill',
    color: '#f59e0b',
    status: 'Planned',
    hypothesis: 'Real-world deployment validates lab assumptions under noisy network/device conditions.',
    method: '1. Deploy pilot build.\n2. Capture telemetry & structured feedback.\n3. Document anomalies and fixes.',
  },
];

const STATUSES: ExperimentStatus[] = ['Planned', 'Running', 'Completed', 'Failed', 'Archived'];

function statusColor(s: ExperimentStatus): { bg: string; color: string; icon: string } {
  switch (s) {
    case 'Completed': return { bg: '#bef264', color: '#1a2e05', icon: 'bi-check-circle-fill' };
    case 'Running': return { bg: '#bae6fd', color: '#0369a1', icon: 'bi-play-circle-fill' };
    case 'Failed': return { bg: '#fecaca', color: '#991b1b', icon: 'bi-x-octagon-fill' };
    case 'Archived': return { bg: '#e2e8f0', color: '#334155', icon: 'bi-archive-fill' };
    default: return { bg: '#fde68a', color: '#92400e', icon: 'bi-calendar2-event-fill' };
  }
}

function ExperimentNewContent() {
  const toast = useToast();
  const projects = useApiList<ResearchProject>('/api/research/projects', { page_size: 100 });
  const methodRef = useRef<HTMLTextAreaElement>(null);

  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<ExperimentStatus>('Planned');
  const [runAt, setRunAt] = useState(new Date().toISOString().slice(0, 10));
  const [hypothesis, setHypothesis] = useState('');
  const [method, setMethod] = useState('');
  const [results, setResults] = useState('');
  const [logCalendar, setLogCalendar] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId && projects.items.length > 0) {
      setProjectId(projects.items[0].id);
    }
  }, [projects.items, projectId]);

  const linkedProject = projects.items.find((p) => p.id === projectId);
  const st = statusColor(status);

  const applyTemplate = (tpl: ExperimentTemplate) => {
    setSelectedTpl(tpl.id);
    setStatus(tpl.status);
    setHypothesis(tpl.hypothesis);
    setMethod(tpl.method);
  };

  const applyFormat = (before: string, after = before, placeholder = 'step') => {
    const el = methodRef.current;
    if (!el) return;
    const start = el.selectionStart ?? method.length;
    const end = el.selectionEnd ?? method.length;
    const sel = method.slice(start, end) || placeholder;
    setMethod(`${method.slice(0, start)}${before}${sel}${after}${method.slice(end)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + sel.length);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter an experiment title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let targetProjectId = projectId;
      if (!targetProjectId) {
        // Auto-create a default research project if the user has none yet so they're never blocked
        const fallback = await api.post<ResearchProject>('/api/research/projects', {
          title: `${trimmed} — Research Study`,
          description: hypothesis.trim() || null,
          status: 'Active',
        });
        targetProjectId = fallback.id;
      }

      const created = await api.post<ResearchExperiment>('/api/research/experiments', {
        research_project_id: targetProjectId,
        title: trimmed,
        hypothesis: hypothesis.trim() || null,
        method: method.trim() || null,
        results: results.trim() || null,
        status,
        run_at: runAt || null,
      });

      if (logCalendar && runAt) {
        try {
          await api.post('/api/calendar', {
            title: `Experiment: ${trimmed}`,
            description: hypothesis.trim() || `Research experiment (${status})`,
            type: 'Research',
            start_at: new Date(`${runAt}T10:00:00`).toISOString(),
            end_at: new Date(`${runAt}T12:00:00`).toISOString(),
            all_day: false,
            color: '#2563eb',
          });
        } catch {
          // non-blocking
        }
      }

      toast.success(`Experiment "${created.title}" logged!`);
      window.location.href = '/research';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create experiment';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Experiment" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-eyedropper" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Experiment</h1>
            <p className="text-muted small mb-0">
              Design controlled trials, record hypotheses, and capture reproducible experimental outcomes.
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
              {/* 1. Experiment Setup */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Experiment Setup</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-semibold small mb-1">
                    Experiment Title <span className="text-danger">*</span>
                  </label>
                  <input
                    className="form-control"
                    required
                    maxLength={200}
                    placeholder="e.g. Run #04 — Attention Layer Ablation on Climate Dataset"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Research Project</label>
                  <select className="form-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                    {projects.items.length === 0 ? (
                      <option value="">Auto-create linked Research Project</option>
                    ) : (
                      projects.items.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)
                    )}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Status & Run Schedule */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Status &amp; Schedule</span>
              </div>

              <div className="row g-3 align-items-end mb-4">
                <div className="col-12 col-lg-8">
                  <label className="form-label fw-semibold small mb-2">Experiment Status</label>
                  <div className="d-flex flex-wrap gap-2">
                    {STATUSES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`creator-choice-pill ${status === s ? 'active' : ''}`}
                        style={{ padding: '7px 14px', fontSize: 12.5 }}
                        onClick={() => setStatus(s)}
                      >
                        <i className={`bi ${statusColor(s).icon}`} />
                        <span>{s}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="col-12 col-lg-4">
                  <label className="form-label fw-semibold small mb-1">Run Date</label>
                  <input type="date" className="form-control" value={runAt} onChange={(e) => setRunAt(e.target.value)} />
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Hypothesis, Method & Results */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Hypothesis, Protocol &amp; Observations</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">Hypothesis</label>
                <textarea
                  className="form-control"
                  rows={2}
                  maxLength={2000}
                  placeholder="What measurable outcome do you expect to test or disprove?"
                  value={hypothesis}
                  onChange={(e) => setHypothesis(e.target.value)}
                />
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">Method / Protocol</label>
                <div className="creator-editor-box">
                  <div className="creator-editor-toolbar">
                    <button type="button" title="Bold" onClick={() => applyFormat('**', '**', 'param')}><strong>B</strong></button>
                    <button type="button" title="Numbered step" onClick={() => applyFormat('\n1. ', '', 'step')}><i className="bi bi-list-ol" /></button>
                    <button type="button" title="Bullet" onClick={() => applyFormat('\n- ', '', 'variable')}><i className="bi bi-list-ul" /></button>
                    <button type="button" title="Code / CLI" onClick={() => applyFormat('`', '`', 'python train.py')}><i className="bi bi-code-slash" /></button>
                  </div>
                  <textarea
                    ref={methodRef}
                    className="form-control border-0 shadow-none"
                    rows={4}
                    placeholder="Document variables, hyperparameters, controls, and step-by-step protocol..."
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">Results &amp; Metrics (Optional)</label>
                <textarea
                  className="form-control"
                  rows={3}
                  placeholder="Record observed metrics, tables, or initial findings..."
                  value={results}
                  onChange={(e) => setResults(e.target.value)}
                />
              </div>

              <label className="creator-inline-switch">
                <input type="checkbox" className="notif-switch" checked={logCalendar} onChange={(e) => setLogCalendar(e.target.checked)} />
                <i className="bi bi-calendar-plus text-primary" />
                <span>Schedule Experiment Run on Calendar</span>
              </label>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Experiment Preview */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Experiment Preview</span>
                </div>
                <span className="small fw-semibold text-success">Lab Log</span>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3">
                    <i className="bi bi-eyedropper" />
                  </div>
                  <h5 className="fw-bold text-white mb-1 px-2">
                    {title.trim() || 'Experiment Run Title'}
                  </h5>
                  <p
                    className="small mb-3 px-2"
                    style={{
                      color: 'rgba(226,232,240,0.82)',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      minHeight: 36,
                    }}
                  >
                    {hypothesis.trim() || 'Define your testable hypothesis and experimental parameters.'}
                  </p>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill" style={{ background: st.bg, color: st.color }}>
                      <i className={`bi ${st.icon}`} />
                      {status}
                    </span>
                    <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0' }}>
                      <i className="bi bi-calendar3" />
                      {runAt || 'Unscheduled'}
                    </span>
                  </div>
                  <div className="new-proj-preview-dates">
                    <span className="text-truncate">
                      <i className="bi bi-diagram-3-fill me-1 text-info" />
                      {linkedProject ? linkedProject.title : 'Auto-linked Research Study'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Experiment Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-lightning-charge-fill text-primary" />
                  <span className="fw-bold small">Experiment Templates</span>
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

            {/* Lab Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Reproducibility Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'State a falsifiable hypothesis before running.',
                  'Record random seeds, dataset version, and parameters.',
                  'Log failed runs too — they save hours later.',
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
                <span>Logging Experiment...</span>
              </>
            ) : (
              <>
                <i className="bi bi-check2-circle" />
                <span>Create Experiment</span>
                <i className="bi bi-arrow-right" />
              </>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function ExperimentNewPage() {
  return (
    <ProtectedRoute>
      <ExperimentNewContent />
    </ProtectedRoute>
  );
}
