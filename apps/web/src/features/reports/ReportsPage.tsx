import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import { useToast } from '../../components/ui/Toast';

interface Report {
  type: string;
  title: string;
  generated_at: string;
  period: { from: string; to: string };
  columns: { key: string; label: string }[];
  rows: Record<string, unknown>[];
  summary: { label: string; value: string | number }[];
}

const types = [
  ['tasks', 'Tasks'], ['projects', 'Projects'], ['goals', 'Goals'], ['learning', 'Learning sessions'],
  ['focus', 'Focus sessions'], ['business', 'Business finances (private)'], ['achievements', 'Achievements'],
];

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export default function ReportsPage() {
  const [type, setType] = useState('tasks');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const params: Record<string, string> = {};
      if (from) params.from = new Date(from).toISOString();
      if (to) params.to = new Date(to).toISOString();
      setReport(await api.get<Report>(`/api/reports/${type}`, params));
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not generate report'); }
    finally { setLoading(false); }
  }, [type, from, to]);

  useEffect(() => { void load(); }, [load]);

  function download(name: string, content: string, mime: string) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    if (!report) return;
    const header = report.columns.map((c) => csvCell(c.label)).join(',');
    const rows = report.rows.map((r) => report.columns.map((c) => csvCell(r[c.key])).join(',')).join('\n');
    download(`ayuob-${report.type}-${new Date().toISOString().slice(0, 10)}.csv`, `${header}\n${rows}`, 'text/csv;charset=utf-8');
    toast.success('CSV exported');
  }

  async function exportPdf() {
    if (!report) return;
    try {
      setExporting(true);
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(14); doc.text(report.title, 14, 18);
      doc.setFontSize(9); doc.text(`Generated ${new Date(report.generated_at).toLocaleString()} · AYUOB OS`, 14, 25);
      let y = 34;
      for (const s of report.summary) { doc.text(`${s.label}: ${s.value}`, 14, y); y += 5; }
      y += 4;
      const header = report.columns.map((c) => c.label).join(' | ');
      doc.text(header.slice(0, 180), 14, y); y += 6;
      for (const row of report.rows.slice(0, 80)) {
        if (y > 190) { doc.addPage(); y = 18; }
        const line = report.columns.map((c) => String(row[c.key] ?? '')).join(' | ').slice(0, 180);
        doc.text(line, 14, y); y += 5;
      }
      doc.save(`ayuob-${report.type}-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success('PDF exported');
    } catch (err) { toast.error('Could not export PDF', err instanceof Error ? err.message : undefined); }
    finally { setExporting(false); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="Reports" subtitle="Export real data to CSV or PDF" breadcrumbs={['Reports']}>
        <div className="card-ayuob p-3 mb-3 d-flex flex-wrap align-items-end gap-3">
          <div><label className="form-label small mb-1" htmlFor="report-type">Report</label><select id="report-type" className="form-select form-select-sm" value={type} onChange={(e) => setType(e.target.value)}>{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div><label className="form-label small mb-1" htmlFor="report-from">From</label><input id="report-from" type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="form-label small mb-1" htmlFor="report-to">To</label><input id="report-to" type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <button className="btn btn-primary-ayuob btn-sm" onClick={() => void load()}>Generate</button>
          <div className="ms-auto d-flex gap-2"><button className="btn btn-outline-secondary btn-sm" onClick={exportCsv} disabled={!report}><i className="bi bi-filetype-csv me-1" />CSV</button><button className="btn btn-outline-secondary btn-sm" onClick={() => void exportPdf()} disabled={!report || exporting}><i className="bi bi-filetype-pdf me-1" />PDF</button></div>
        </div>

        <ErrorBanner error={error} onRetry={() => void load()} />
        {loading ? <LoadingSkeleton rows={8} /> : !report ? <EmptyState icon="bi-file-earmark-bar-graph" title="No report generated" /> : (
          <>
            <div className="row g-3 mb-3">{report.summary.map((s) => <div className="col-6 col-md-3" key={s.label}><div className="card-ayuob stat-card"><div className="stat-label">{s.label}</div><div className="stat-value">{s.value}</div></div></div>)}</div>
            <div className="card-ayuob"><div className="card-header d-flex justify-content-between flex-wrap"><span>{report.title}</span><span className="small text-muted-ayuob fw-normal">{report.rows.length} rows · {new Date(report.period.from).toLocaleDateString()} — {new Date(report.period.to).toLocaleDateString()}</span></div><div className="card-body">
              {report.rows.length === 0 ? <EmptyState icon="bi-inbox" title="No records in this range" message="Change the date range or add data first." /> : (
                <div className="table-responsive"><table className="table table-ayuob table-hover mb-0"><thead><tr>{report.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead><tbody>
                  {report.rows.map((row, i) => <tr key={i}>{report.columns.map((c) => <td key={c.key} className="small">{String(row[c.key] ?? '—').slice(0, 160)}</td>)}</tr>)}
                </tbody></table></div>
              )}
            </div></div>
          </>
        )}
      </AppShell>
    </ProtectedRoute>
  );
}
