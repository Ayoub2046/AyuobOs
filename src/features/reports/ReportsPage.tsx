import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import PastelStatCard from '../../components/ui/PastelStatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../hooks/useAuth';

interface Report {
  type: string;
  title: string;
  generated_at: string;
  period: { from: string; to: string };
  columns: { key: string; label: string }[];
  rows: Record<string, unknown>[];
  summary: { label: string; value: string | number }[];
}

interface ExportLog {
  id: string;
  name: string;
  type: string;
  format: string;
  generated_at: string;
  rows: number;
}

const reportTypes: { value: string; title: string; subtitle: string; icon: string; color: string; bg: string }[] = [
  { value: 'tasks', title: 'Productivity Report', subtitle: 'Track your tasks & output', icon: 'bi-bar-chart-fill', color: '#2563eb', bg: 'rgba(37,99,235,0.12)' },
  { value: 'learning', title: 'Learning Report', subtitle: 'Monitor study progress', icon: 'bi-mortarboard-fill', color: '#16a34a', bg: 'rgba(22,163,74,0.14)' },
  { value: 'projects', title: 'Projects Report', subtitle: 'Track active deliverables', icon: 'bi-kanban-fill', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)' },
  { value: 'business', title: 'Business Report', subtitle: 'Revenue, expenses & clients', icon: 'bi-briefcase-fill', color: '#0284c7', bg: 'rgba(2,132,199,0.12)' },
  { value: 'goals', title: 'Goals Report', subtitle: 'Check goal progress', icon: 'bi-check-circle-fill', color: '#15803d', bg: 'rgba(34,197,94,0.14)' },
  { value: 'focus', title: 'Focus Report', subtitle: 'Deep work & sessions', icon: 'bi-stopwatch-fill', color: '#d97706', bg: 'rgba(245,158,11,0.15)' },
  { value: 'achievements', title: 'Achievements Report', subtitle: 'Verified milestones', icon: 'bi-trophy-fill', color: '#0c2444', bg: 'rgba(12,36,68,0.1)' },
];

type PresetRange = '7' | '30' | '90' | '180' | '365';

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export default function ReportsPage() {
  return (
    <ProtectedRoute>
      <ReportsPageContent />
    </ProtectedRoute>
  );
}

function ReportsPageContent() {
  const [type, setType] = useState('tasks');
  const [preset, setPreset] = useState<PresetRange>('30');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [customModal, setCustomModal] = useState(false);
  const [tableTab, setTableTab] = useState<'preview' | 'history'>('preview');
  const [history, setHistory] = useState<ExportLog[]>([]);
  const toast = useToast();

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.get<ExportLog[]>('/api/reports/history'));
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => { void loadHistory(); }, [loadHistory]);

  function applyPreset(p: PresetRange) {
    setPreset(p);
    const days = Number(p);
    setFrom(new Date(Date.now() - days * 864e5).toISOString().slice(0, 10));
    setTo(new Date().toISOString().slice(0, 10));
  }

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params: Record<string, string> = {};
      if (from) params.from = new Date(from).toISOString();
      if (to) params.to = new Date(`${to}T23:59:59`).toISOString();
      setReport(await api.get<Report>(`/api/reports/${type}`, params));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate report');
    } finally {
      setLoading(false);
    }
  }, [type, from, to]);

  useEffect(() => { void load(); }, [load]);

  function recordExport(format: string) {
    if (!report) return;
    const payload = {
      name: report.title,
      type: report.type,
      format,
      rows: report.rows.length,
    };
    void api.post<ExportLog>('/api/reports/history', payload)
      .then((saved) => setHistory((prev) => [saved, ...prev].slice(0, 25)))
      .catch(() => undefined);
  }

  function download(name: string, content: string, mime: string) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    if (!report) return;
    const header = report.columns.map((c) => csvCell(c.label)).join(',');
    const rows = report.rows.map((r) => report.columns.map((c) => csvCell(r[c.key])).join(',')).join('\n');
    download(`ayuob-${report.type}-${new Date().toISOString().slice(0, 10)}.csv`, `${header}\n${rows}`, 'text/csv;charset=utf-8');
    recordExport('CSV');
    toast.success('CSV exported');
  }

  function exportJson() {
    if (!report) return;
    download(`ayuob-${report.type}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(report, null, 2), 'application/json');
    recordExport('JSON');
    toast.success('JSON exported');
  }

  async function exportPdf() {
    if (!report) return;
    try {
      setExporting(true);
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(14);
      doc.text(report.title, 14, 18);
      doc.setFontSize(9);
      doc.text(`Generated ${new Date(report.generated_at).toLocaleString()} · AYUOB OS`, 14, 25);
      let y = 34;
      for (const s of report.summary) {
        doc.text(`${s.label}: ${s.value}`, 14, y);
        y += 5;
      }
      y += 4;
      const header = report.columns.map((c) => c.label).join(' | ');
      doc.text(header.slice(0, 180), 14, y);
      y += 6;
      for (const row of report.rows.slice(0, 80)) {
        if (y > 190) { doc.addPage(); y = 18; }
        const line = report.columns.map((c) => String(row[c.key] ?? '')).join(' | ').slice(0, 180);
        doc.text(line, 14, y);
        y += 5;
      }
      doc.save(`ayuob-${report.type}-${new Date().toISOString().slice(0, 10)}.pdf`);
      recordExport('PDF');
      toast.success('PDF exported');
    } catch (err) {
      toast.error('Could not export PDF', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(false);
    }
  }

  const activeMeta = reportTypes.find((r) => r.value === type) ?? reportTypes[0];

  return (
    <AppShell title="Reports" subtitle="Generate, view, and manage your reports and insights." breadcrumbs={['Reports']} hideHeader>
        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-lime" aria-hidden="true">
              <i className="bi bi-bar-chart-fill" />
            </span>
            <div>
              <h1 className="page-title fw-bold">Reports</h1>
              <p className="page-subtitle mb-0">Generate, view, and manage your reports and insights.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className="view-switcher" role="group" aria-label="Report period">
              {([['7', '7D'], ['30', '30D'], ['90', '3M'], ['180', '6M'], ['365', '1Y']] as [PresetRange, string][]).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className={`view-switcher-btn ${preset === val ? 'active' : ''}`}
                  style={preset === val ? { background: '#97f827', color: '#08172b' } : undefined}
                  onClick={() => applyPreset(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary-ayuob rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 fw-semibold"
              onClick={() => setCustomModal(true)}
            >
              <i className="bi bi-plus-lg" />
              <span>Generate Report</span>
            </button>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon="bi-file-earmark-bar-graph-fill"
              value={loading ? '…' : report?.rows.length ?? 0}
              label="Records in Report"
              badge={activeMeta.title.split(' ')[0]}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-download"
              value={history.length}
              label="Downloads"
              badge="Saved locally"
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-layers-fill"
              value={reportTypes.length}
              label="Report Modules"
              badge="Real-time"
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-trophy-fill"
              value={loading ? '…' : (report?.summary[0]?.value ?? '—')}
              label={report?.summary[0]?.label ?? 'Report Metric'}
              badge="Live"
            />
          </div>
        </div>

        {/* Row 3: Report Types + Generate Custom Report Card */}
        <div className="row g-3 mb-3 align-items-stretch">
          <div className="col-12 col-xl-8">
            <div className="dash-card">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-grid-fill text-primary" />
                  Report Types
                </h3>
                <span className="small text-muted-ayuob">Select a report module to generate</span>
              </div>
              <div className="row g-2">
                {reportTypes.map((rt) => (
                  <div className="col-6 col-sm-4 col-md-3" key={rt.value}>
                    <button
                      type="button"
                      className={`report-type-tile ${type === rt.value ? 'active' : ''}`}
                      onClick={() => { setType(rt.value); setTableTab('preview'); }}
                    >
                      <span
                        className="rounded-3 d-inline-flex align-items-center justify-content-center"
                        style={{ width: 38, height: 38, background: rt.bg, color: rt.color, fontSize: '1.1rem' }}
                      >
                        <i className={`bi ${rt.icon}`} />
                      </span>
                      <span className="fw-bold" style={{ fontSize: '0.78rem', lineHeight: 1.2 }}>{rt.title}</span>
                      <span className="text-muted-ayuob" style={{ fontSize: '0.67rem', lineHeight: 1.2 }}>{rt.subtitle}</span>
                    </button>
                  </div>
                ))}
                <div className="col-6 col-sm-4 col-md-3">
                  <button type="button" className="report-type-tile" onClick={() => setCustomModal(true)}>
                    <span
                      className="rounded-3 d-inline-flex align-items-center justify-content-center"
                      style={{ width: 38, height: 38, background: 'rgba(15,23,42,0.08)', color: 'var(--ayuob-text)', fontSize: '1.1rem' }}
                    >
                      <i className="bi bi-calendar-range-fill" />
                    </span>
                    <span className="fw-bold" style={{ fontSize: '0.78rem', lineHeight: 1.2 }}>Custom Range</span>
                    <span className="text-muted-ayuob" style={{ fontSize: '0.67rem', lineHeight: 1.2 }}>Pick exact dates</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4">
            <div className="promo-dark-card h-100 d-flex flex-column align-items-center justify-content-center text-center">
              <span
                className="rounded-4 d-inline-flex align-items-center justify-content-center mb-3"
                style={{ width: 56, height: 56, background: 'rgba(255,255,255,0.12)', color: '#97f827', fontSize: '1.65rem' }}
              >
                <i className="bi bi-file-earmark-arrow-down-fill" />
              </span>
              <h4 className="fw-bold mb-1" style={{ fontSize: '1.1rem', color: '#fff' }}>Generate Custom Report</h4>
              <p className="promo-sub mb-3" style={{ maxWidth: 260 }}>
                Choose a type, custom date range, and export your real AYUOB OS data.
              </p>
              <button
                type="button"
                className="btn btn-accent rounded-pill px-4 fw-semibold"
                onClick={() => setCustomModal(true)}
              >
                Create Report →
              </button>
            </div>
          </div>
        </div>

        <ErrorBanner error={error} onRetry={() => void load()} />

        {/* Row 4: Report Preview / Recent Exports + Export Formats & Quick Insights */}
        <div className="row g-3 align-items-start">
          <div className="col-12 col-xl-8">
            <div className="dash-card">
              <div className="dash-card-head">
                <div className="d-flex align-items-center gap-2">
                  <h3 className="dash-card-title">
                    <i className="bi bi-clock-history text-primary" />
                    {tableTab === 'preview' ? (report?.title ?? 'Report Preview') : 'Recent Exports'}
                  </h3>
                  {report && tableTab === 'preview' && (
                    <span className="small text-muted-ayuob">
                      · {report.rows.length} rows ({new Date(report.period.from).toLocaleDateString()} — {new Date(report.period.to).toLocaleDateString()})
                    </span>
                  )}
                </div>
                <div className="view-switcher">
                  <button type="button" className={`view-switcher-btn ${tableTab === 'preview' ? 'active' : ''}`} onClick={() => setTableTab('preview')}>
                    Preview
                  </button>
                  <button type="button" className={`view-switcher-btn ${tableTab === 'history' ? 'active' : ''}`} onClick={() => setTableTab('history')}>
                    Exports ({history.length})
                  </button>
                </div>
              </div>

              {tableTab === 'preview' ? (
                loading ? (
                  <LoadingSkeleton rows={6} />
                ) : !report ? (
                  <EmptyState icon="bi-file-earmark-bar-graph" title="No report generated" />
                ) : (
                  <>
                    {report.summary.length > 0 && (
                      <div className="d-flex flex-wrap gap-2 mb-3">
                        {report.summary.map((s) => (
                          <div key={s.label} className="px-3 py-2 rounded-3 bg-body-tertiary border border-ayuob small">
                            <span className="text-muted-ayuob me-2">{s.label}:</span>
                            <strong>{s.value}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                    {report.rows.length === 0 ? (
                      <EmptyState icon="bi-inbox" title="No records in this range" message="Change the date range or switch report module." />
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-ayuob table-hover align-middle mb-0">
                          <thead>
                            <tr>{report.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr>
                          </thead>
                          <tbody>
                            {report.rows.slice(0, 50).map((row, i) => (
                              <tr key={i}>
                                {report.columns.map((c) => (
                                  <td key={c.key} className="small">{String(row[c.key] ?? '—').slice(0, 140)}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )
              ) : history.length === 0 ? (
                <EmptyState icon="bi-download" title="No exports yet" message="Export a report to PDF, CSV, or JSON to see your export log here." />
              ) : (
                <div className="table-responsive">
                  <table className="table table-ayuob table-hover align-middle mb-0">
                    <thead>
                      <tr><th>Report Name</th><th>Type</th><th>Generated</th><th>Format</th><th>Rows</th></tr>
                    </thead>
                    <tbody>
                      {history.map((h) => (
                        <tr key={h.id}>
                          <td className="fw-semibold small">{h.name}</td>
                          <td><span className="badge rounded-pill bg-primary-subtle text-primary text-capitalize">{h.type}</span></td>
                          <td className="small text-muted-ayuob">{new Date(h.generated_at).toLocaleString()}</td>
                          <td><span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{h.format}</span></td>
                          <td className="small">{h.rows}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            {/* Export Formats */}
            <div className="dash-card">
              <div className="dash-card-head mb-3">
                <h3 className="dash-card-title">
                  <i className="bi bi-download text-primary" />
                  Export Formats
                </h3>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" disabled={!report || exporting} onClick={() => void exportPdf()}>
                    <i className="bi bi-file-earmark-pdf-fill text-danger fs-3" />
                    <span>{exporting ? 'Exporting…' : 'PDF'}</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.65rem' }}>Best for sharing</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" disabled={!report} onClick={exportCsv}>
                    <i className="bi bi-file-earmark-spreadsheet-fill text-success fs-3" />
                    <span>Excel / CSV</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.65rem' }}>For analysis</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" disabled={!report} onClick={exportJson}>
                    <i className="bi bi-filetype-json text-primary fs-3" />
                    <span>JSON</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.65rem' }}>Structured data</span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button" className="cal-quick-tile" disabled={!report} onClick={() => window.print()}>
                    <i className="bi bi-printer-fill text-purple fs-3" />
                    <span>Print View</span>
                    <span className="text-muted-ayuob fw-normal" style={{ fontSize: '0.65rem' }}>Clean layout</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Insights */}
            <div
              className="rounded-4 p-3 d-flex align-items-center justify-content-between gap-2"
              style={{ background: 'rgba(132, 230, 31, 0.16)', border: '1px solid rgba(34, 197, 94, 0.25)', color: '#14532d' }}
            >
              <div className="d-flex align-items-start gap-2">
                <i className="bi bi-lightbulb-fill text-success fs-4 flex-shrink-0" />
                <div>
                  <div className="fw-bold small">Quick Insights</div>
                  <div style={{ fontSize: '0.74rem' }}>
                    {report
                      ? `${report.title}: ${report.summary.map((s) => `${s.label} ${s.value}`).join(' · ') || `${report.rows.length} records ready to export.`}`
                      : 'Select any report module to compute live insights.'}
                  </div>
                </div>
              </div>
              <i className="bi bi-graph-up-arrow fs-4 text-success flex-shrink-0" />
            </div>
          </div>
        </div>

        {/* Custom Report Modal */}
        <Modal open={customModal} onClose={() => setCustomModal(false)} title="Generate Custom Report">
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label small fw-semibold" htmlFor="modal-report-type">Report module</label>
              <select id="modal-report-type" className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                {reportTypes.map((rt) => <option key={rt.value} value={rt.value}>{rt.title}</option>)}
              </select>
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold" htmlFor="modal-report-from">From</label>
              <input id="modal-report-from" type="date" className="form-control" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="col-6">
              <label className="form-label small fw-semibold" htmlFor="modal-report-to">To</label>
              <input id="modal-report-to" type="date" className="form-control" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCustomModal(false)}>Cancel</button>
            <button type="button" className="btn btn-accent btn-sm" onClick={() => { setCustomModal(false); setTableTab('preview'); void load(); }}>
              Generate Report
            </button>
          </div>
        </Modal>
    </AppShell>
  );
}
