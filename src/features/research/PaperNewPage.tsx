import { useRef, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { PublicationStatus, ResearchPaper, ResearchProject } from '../../types';
import { useToast } from '../../components/ui/Toast';

interface PaperTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  journal: string;
  status: PublicationStatus;
  abstract: string;
}

const TEMPLATES: PaperTemplate[] = [
  {
    id: 'conference',
    label: 'Conference Paper',
    icon: 'bi-easel2-fill',
    color: '#2563eb',
    journal: 'IEEE / ACM Conference Proceedings',
    status: 'Drafting',
    abstract: 'This paper presents a novel methodology evaluated on real-world benchmarks, demonstrating measurable improvements in accuracy and efficiency.',
  },
  {
    id: 'journal',
    label: 'Journal Article',
    icon: 'bi-journal-richtext',
    color: '#7c3aed',
    journal: 'International Journal of AI Research',
    status: 'In Progress',
    abstract: 'An in-depth empirical study analyzing system behavior, theoretical guarantees, and long-term impact across multiple datasets.',
  },
  {
    id: 'preprint',
    label: 'arXiv Preprint',
    icon: 'bi-cloud-upload-fill',
    color: '#0ea5e9',
    journal: 'arXiv Preprint',
    status: 'Drafting',
    abstract: 'Early technical report sharing reproducible baselines, open datasets, and initial experimental findings with the community.',
  },
  {
    id: 'survey',
    label: 'Literature Survey',
    icon: 'bi-bookmarks-fill',
    color: '#16a34a',
    journal: 'ACM Computing Surveys',
    status: 'Idea',
    abstract: 'A systematic review categorizing state-of-the-art architectures, open challenges, and future research directions.',
  },
  {
    id: 'tech-report',
    label: 'Technical Report',
    icon: 'bi-file-earmark-code-fill',
    color: '#0c2444',
    journal: 'ZUST Research Technical Report',
    status: 'In Progress',
    abstract: 'Detailed system design, implementation metrics, and deployment lessons learned from field trials.',
  },
  {
    id: 'thesis',
    label: 'Thesis Chapter',
    icon: 'bi-mortarboard-fill',
    color: '#f59e0b',
    journal: 'University Thesis Manuscript',
    status: 'Drafting',
    abstract: 'Structured research chapter formulating core research questions, methodology, and empirical validation.',
  },
];

const STATUSES: PublicationStatus[] = ['Idea', 'Drafting', 'In Progress', 'Submitted', 'Under Review', 'Published'];

function statusBadge(s: PublicationStatus): { bg: string; color: string; icon: string } {
  switch (s) {
    case 'Published': return { bg: '#bef264', color: '#1a2e05', icon: 'bi-patch-check-fill' };
    case 'Under Review': return { bg: '#fde68a', color: '#92400e', icon: 'bi-hourglass-split' };
    case 'Submitted': return { bg: '#bae6fd', color: '#0369a1', icon: 'bi-send-check-fill' };
    case 'In Progress': return { bg: '#c7d2fe', color: '#3730a3', icon: 'bi-pencil-square' };
    case 'Drafting': return { bg: '#e9d5ff', color: '#6b21a8', icon: 'bi-file-earmark-text' };
    default: return { bg: '#e2e8f0', color: '#334155', icon: 'bi-lightbulb-fill' };
  }
}

function fmtDate(iso: string): string {
  if (!iso) return 'Not scheduled';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function PaperNewContent() {
  const toast = useToast();
  const projects = useApiList<ResearchProject>('/api/research/projects', { page_size: 100 });
  const abstractRef = useRef<HTMLTextAreaElement>(null);

  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [authors, setAuthors] = useState('');
  const [journal, setJournal] = useState('');
  const [doi, setDoi] = useState('');
  const [status, setStatus] = useState<PublicationStatus>('Drafting');
  const [pubDate, setPubDate] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [abstract, setAbstract] = useState('');
  const [addDeadline, setAddDeadline] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkedProject = projects.items.find((p) => p.id === projectId);
  const st = statusBadge(status);

  const applyTemplate = (tpl: PaperTemplate) => {
    setSelectedTpl(tpl.id);
    setJournal(tpl.journal);
    setStatus(tpl.status);
    if (!abstract.trim()) setAbstract(tpl.abstract);
  };

  const applyFormat = (before: string, after = before, placeholder = 'text') => {
    const el = abstractRef.current;
    if (!el) return;
    const start = el.selectionStart ?? abstract.length;
    const end = el.selectionEnd ?? abstract.length;
    const sel = abstract.slice(start, end) || placeholder;
    setAbstract(`${abstract.slice(0, start)}${before}${sel}${after}${abstract.slice(end)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + sel.length);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a paper title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const created = await api.post<ResearchPaper>('/api/research/papers', {
        research_project_id: projectId || null,
        title: trimmed,
        authors: authors.trim() || null,
        journal: journal.trim() || null,
        doi: doi.trim() || null,
        publication_date: pubDate || null,
        abstract: abstract.trim() || null,
        document_url: documentUrl.trim() || null,
        status,
      });

      if (addDeadline && pubDate) {
        try {
          await api.post('/api/calendar', {
            title: `Paper Target: ${trimmed}`,
            description: `${journal.trim() || 'Research Manuscript'} (${status})`,
            type: 'Research',
            start_at: new Date(`${pubDate}T09:00:00`).toISOString(),
            end_at: new Date(`${pubDate}T10:00:00`).toISOString(),
            all_day: true,
            color: '#7c3aed',
          });
        } catch {
          // non-blocking
        }
      }

      toast.success(`Research paper "${created.title}" created!`);
      window.location.href = '/research';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create research paper';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Research Paper" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-file-earmark-richtext-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>New Research Paper</h1>
            <p className="text-muted small mb-0">
              Draft, organize, and track your academic publications, preprints, and manuscripts.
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
              {/* 1. Paper Metadata */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Manuscript Details</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12">
                  <label className="form-label fw-semibold small mb-1">
                    Paper Title <span className="text-danger">*</span>
                  </label>
                  <input
                    className="form-control"
                    required
                    maxLength={300}
                    placeholder="e.g. Transformer-Based Drought Forecasting for East Africa"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Authors</label>
                  <input
                    className="form-control"
                    maxLength={500}
                    placeholder="Ayuob Adan Abdi, Co-Author Name..."
                    value={authors}
                    onChange={(e) => setAuthors(e.target.value)}
                  />
                </div>

                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Linked Research Project</label>
                  <select className="form-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                    <option value="">Standalone Paper (Optional)</option>
                    {projects.items.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Publication Status & Venue */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Publication Status &amp; Venue</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Manuscript Stage</label>
                <div className="d-flex flex-wrap gap-2">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`creator-choice-pill ${status === s ? 'active' : ''}`}
                      style={{ padding: '7px 14px', fontSize: 12.5 }}
                      onClick={() => setStatus(s)}
                    >
                      <i className={`bi ${statusBadge(s).icon}`} />
                      <span>{s}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Journal / Conference / Venue</label>
                  <input
                    className="form-control"
                    maxLength={300}
                    placeholder="e.g. NeurIPS, IEEE Access, arXiv..."
                    value={journal}
                    onChange={(e) => setJournal(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6 col-md-4">
                  <label className="form-label fw-semibold small mb-1">DOI / Identifier</label>
                  <input
                    className="form-control"
                    maxLength={200}
                    placeholder="10.1109/..."
                    value={doi}
                    onChange={(e) => setDoi(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Target / Pub Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={pubDate}
                    onChange={(e) => setPubDate(e.target.value)}
                  />
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Abstract & Manuscript Link */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Abstract &amp; Document</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">Abstract</label>
                <div className="creator-editor-box position-relative">
                  <div className="creator-editor-toolbar">
                    <button type="button" title="Bold" onClick={() => applyFormat('**', '**', 'term')}><strong>B</strong></button>
                    <button type="button" title="Italic" onClick={() => applyFormat('*', '*', 'emphasis')}><em>I</em></button>
                    <span className="creator-toolbar-sep" />
                    <button type="button" title="Bullets" onClick={() => applyFormat('\n- ', '', 'finding')}><i className="bi bi-list-ul" /></button>
                    <button type="button" title="Code/Formula" onClick={() => applyFormat('`', '`', 'metric')}><i className="bi bi-code-slash" /></button>
                  </div>
                  <textarea
                    ref={abstractRef}
                    className="form-control border-0 shadow-none"
                    rows={5}
                    maxLength={4000}
                    placeholder="Summarize the research problem, methodology, key results, and contribution..."
                    value={abstract}
                    onChange={(e) => setAbstract(e.target.value)}
                    style={{ paddingBottom: 24 }}
                  />
                  <span className="position-absolute text-muted" style={{ right: 12, bottom: 7, fontSize: 11, pointerEvents: 'none' }}>
                    {abstract.length}/4000
                  </span>
                </div>
              </div>

              <div className="row g-3 align-items-center">
                <div className="col-12 col-md-8">
                  <label className="form-label fw-semibold small mb-1">Document / PDF / Overleaf URL</label>
                  <input
                    type="url"
                    className="form-control"
                    placeholder="https://arxiv.org/abs/... or Overleaf / Google Docs URL"
                    value={documentUrl}
                    onChange={(e) => setDocumentUrl(e.target.value)}
                  />
                </div>
                <div className="col-12 col-md-4 pt-md-4">
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={addDeadline} onChange={(e) => setAddDeadline(e.target.checked)} />
                    <span>Add Target to Calendar</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Paper Preview */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Paper Preview</span>
                </div>
                <a href="/research" className="small fw-semibold text-success text-decoration-none">View All →</a>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div className="new-proj-preview-badge mx-auto mb-3">
                    <i className="bi bi-file-earmark-richtext-fill" />
                  </div>
                  <h5 className="fw-bold text-white mb-1 px-2">
                    {title.trim() || 'Untitled Research Paper'}
                  </h5>
                  <div className="small mb-2" style={{ color: '#bae6fd', fontSize: 12 }}>
                    {authors.trim() || 'Author list will appear here'}
                  </div>
                  <p
                    className="small mb-3 px-2"
                    style={{
                      color: 'rgba(226,232,240,0.8)',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      minHeight: 36,
                    }}
                  >
                    {abstract.trim() || 'Your abstract summary will preview live here as you write.'}
                  </p>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill" style={{ background: st.bg, color: st.color }}>
                      <i className={`bi ${st.icon}`} />
                      {status}
                    </span>
                    {journal.trim() && (
                      <span className="new-proj-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0' }}>
                        <i className="bi bi-journal-bookmark" />
                        {journal.trim().slice(0, 22)}
                      </span>
                    )}
                  </div>
                  <div className="new-proj-preview-dates">
                    <span><i className="bi bi-calendar3 me-1" />{fmtDate(pubDate)}</span>
                    {linkedProject && (
                      <>
                        <span className="opacity-50">|</span>
                        <span className="text-truncate" style={{ maxWidth: 140 }}><i className="bi bi-folder2 me-1" />{linkedProject.title}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Paper Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-stars text-primary" />
                  <span className="fw-bold small">Paper Templates</span>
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

            {/* Writing Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Publication Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Link the paper to its parent research project.',
                  'Track DOI and Overleaf / PDF links in one place.',
                  'Set a target date to stay ahead of CFP deadlines.',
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
                <span>Saving Paper...</span>
              </>
            ) : (
              <>
                <i className="bi bi-file-earmark-check-fill" />
                <span>Create Research Paper</span>
                <i className="bi bi-arrow-right" />
              </>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function PaperNewPage() {
  return (
    <ProtectedRoute>
      <PaperNewContent />
    </ProtectedRoute>
  );
}
