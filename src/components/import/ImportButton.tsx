import { useRef, useState } from 'react';
import Modal from '../ui/Modal';
import { useAuthOptional } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';
import { resolveLearningTrack } from '../../features/learning/learningTracks';
import { IMPORT_SCHEMAS, type ImportEntityKey } from '../../features/import/importSchemas';
import {
  downloadCsvTemplate,
  downloadExcelTemplate,
  parseSpreadsheetFile,
  type ParsedSpreadsheetResult,
} from '../../features/import/excelUtils';

interface ImportApiResult {
  entity: string;
  imported: number;
  failed: number;
  total: number;
  errors: Array<{ row: number; message: string }>;
}

interface ImportButtonProps {
  entity: ImportEntityKey;
  onImported?: () => void;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export default function ImportButton({
  entity,
  onImported,
  label = 'Import CSV / Excel',
  size = 'md',
  className = '',
}: ImportButtonProps) {
  const auth = useAuthOptional();
  const track = resolveLearningTrack(auth?.profile, auth?.settings);
  const toast = useToast();
  const schema = IMPORT_SCHEMAS[entity];
  const fileRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedSpreadsheetResult | null>(null);
  const [result, setResult] = useState<ImportApiResult | null>(null);

  function resetState() {
    setParsed(null);
    setParseError(null);
    setResult(null);
    setParsing(false);
    setImporting(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  function handleOpen() {
    resetState();
    setOpen(true);
  }

  async function processFile(file: File) {
    setParseError(null);
    setResult(null);
    setParsed(null);

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      setParseError('Unsupported file format. Please upload a .xlsx, .xls, or .csv file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setParseError('File size must be under 8 MB.');
      return;
    }

    try {
      setParsing(true);
      const data = await parseSpreadsheetFile(file, entity);
      if (data.matchedHeaders.length === 0) {
        setParseError(
          `None of the column headers matched ${schema.label}. Download our Excel or CSV template above and keep Row 1 headers intact.`,
        );
        return;
      }
      setParsed(data);
      setShowGuide(false);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Could not read spreadsheet file.');
    } finally {
      setParsing(false);
    }
  }

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) await processFile(file);
  }

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  }

  async function handleDownloadExcel() {
    try {
      await downloadExcelTemplate(entity, track);
      toast.success('Excel template downloaded', 'Includes a "Data" sheet with examples and an "Instructions" guide.');
    } catch (err) {
      toast.error('Could not generate Excel template', err instanceof Error ? err.message : undefined);
    }
  }

  function handleDownloadCsv() {
    downloadCsvTemplate(entity, track);
    toast.success('CSV template downloaded', 'Fill in your rows and upload the file back here.');
  }

  async function runImport() {
    if (!parsed || parsed.validRows.length === 0) return;
    try {
      setImporting(true);
      const res = await api.post<ImportApiResult>(`/api/import/${entity}`, {
        rows: parsed.validRows,
      });
      setResult(res);
      if (res.imported > 0) {
        toast.success(
          `Imported ${res.imported} ${res.imported === 1 ? schema.singular.toLowerCase() : schema.label.toLowerCase()}!`,
          res.failed > 0 ? `${res.failed} row(s) had validation issues.` : undefined,
        );
        window.dispatchEvent(new CustomEvent('ayuob:refresh-counts'));
        onImported?.();
      } else {
        toast.error('No rows were imported', res.errors[0]?.message);
      }
    } catch (err) {
      toast.error('Import failed', err instanceof Error ? err.message : undefined);
    } finally {
      setImporting(false);
    }
  }

  const previewCols = schema.columns.slice(0, 5);

  return (
    <>
      <button
        type="button"
        className={`btn btn-outline-secondary ${size === 'sm' ? 'btn-sm' : 'rounded-3 px-3 py-2'} d-inline-flex align-items-center gap-1 fw-semibold ${className}`}
        onClick={handleOpen}
      >
        <i className="bi bi-file-earmark-spreadsheet text-success" />
        <span>{label}</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={`Import ${schema.label} (CSV / Excel)`} size="xl">
        {/* Step 1: Download Template Banner */}
        <div
          className="rounded-4 p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{
            background: 'linear-gradient(135deg, rgba(151, 248, 39, 0.14) 0%, rgba(14, 165, 233, 0.08) 100%)',
            border: '1px solid rgba(101, 163, 13, 0.28)',
          }}
        >
          <div className="d-flex align-items-start gap-2 min-w-0">
            <span
              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 40, height: 40, background: '#e7f8cf', color: '#15803d', fontSize: '1.15rem' }}
            >
              <i className={`bi ${schema.icon}`} />
            </span>
            <div className="min-w-0">
              <div className="fw-bold small">Step 1: Download Template &amp; Follow Instructions</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.76rem' }}>
                {schema.description} The Excel template includes a <strong>Data</strong> sheet with examples and a dedicated <strong>Instructions</strong> tab.
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2 flex-shrink-0">
            <button
              type="button"
              className="btn btn-accent btn-sm rounded-pill px-3 fw-bold d-inline-flex align-items-center gap-1"
              onClick={() => void handleDownloadExcel()}
            >
              <i className="bi bi-file-earmark-excel-fill" />
              <span>Excel Template (.xlsx)</span>
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-1"
              onClick={handleDownloadCsv}
            >
              <i className="bi bi-filetype-csv" />
              <span>CSV Template (.csv)</span>
            </button>
          </div>
        </div>

        {/* Collapsible Instructions Table */}
        <div className="mb-3">
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold d-inline-flex align-items-center gap-1 mb-2"
            onClick={() => setShowGuide((v) => !v)}
          >
            <i className={`bi ${showGuide ? 'bi-chevron-down' : 'bi-chevron-right'}`} />
            <span>{showGuide ? 'Hide' : 'Show'} Column Instructions ({schema.columns.length} columns)</span>
          </button>

          {showGuide && (
            <div className="table-responsive border border-ayuob rounded-3" style={{ maxHeight: 210 }}>
              <table className="table table-sm table-ayuob align-middle mb-0" style={{ fontSize: '0.76rem' }}>
                <thead>
                  <tr>
                    <th>Column Header</th>
                    <th>Required</th>
                    <th>Instructions &amp; Allowed Values</th>
                    <th>Example</th>
                  </tr>
                </thead>
                <tbody>
                  {schema.columns.map((c) => (
                    <tr key={c.key}>
                      <td className="fw-semibold text-nowrap">{c.header}</td>
                      <td>
                        {c.required ? (
                          <span className="badge bg-danger-subtle text-danger">Required</span>
                        ) : (
                          <span className="badge bg-body-tertiary text-muted-ayuob">Optional</span>
                        )}
                      </td>
                      <td className="text-muted-ayuob">{c.instruction}</td>
                      <td className="text-nowrap"><code>{c.example || '—'}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Step 2: Upload Dropzone */}
        <div
          className="new-proj-upload-box mb-3"
          style={{
            minHeight: 132,
            borderColor: dragActive ? '#65c914' : undefined,
            background: dragActive ? 'rgba(151, 248, 39, 0.12)' : undefined,
          }}
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => void handleDrop(e)}
          onClick={() => fileRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
        >
          {parsing ? (
            <div className="d-flex flex-column align-items-center gap-2">
              <span className="spinner-border spinner-border-sm text-success" />
              <span className="small fw-semibold">Reading spreadsheet rows…</span>
            </div>
          ) : (
            <>
              <div className="new-proj-upload-ico" style={{ background: 'rgba(22, 163, 74, 0.14)', color: '#15803d' }}>
                <i className="bi bi-cloud-arrow-up-fill" />
              </div>
              <div className="fw-bold small mt-2">
                {parsed ? `Selected: ${parsed.fileName} (Click to replace)` : 'Step 2: Drag & drop your Excel (.xlsx) or CSV file here'}
              </div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.74rem' }}>
                Supports .xlsx, .xls, and .csv · Up to 500 rows per import · Private to your account
              </div>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="d-none"
            onChange={(e) => void handleFileInput(e)}
          />
        </div>

        {parseError && (
          <div className="alert alert-danger d-flex align-items-center gap-2 rounded-3 py-2 px-3 small mb-3">
            <i className="bi bi-exclamation-triangle-fill" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Step 3: Live Preview & Validation Summary */}
        {parsed && (
          <div className="mb-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <span className="badge rounded-pill bg-success-subtle text-success px-3 py-2 fw-semibold">
                  <i className="bi bi-check-circle-fill me-1" />
                  {parsed.validRows.length} ready to import
                </span>
                {parsed.issues.length > 0 && (
                  <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis px-3 py-2 fw-semibold">
                    <i className="bi bi-exclamation-circle-fill me-1" />
                    {parsed.issues.length} row(s) with issues (will be skipped)
                  </span>
                )}
                <span className="small text-muted-ayuob">
                  Matched {parsed.matchedHeaders.length} column(s)
                </span>
              </div>
              {parsed.unmatchedHeaders.length > 0 && (
                <span className="small text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                  Ignored unknown headers: {parsed.unmatchedHeaders.slice(0, 4).join(', ')}
                </span>
              )}
            </div>

            <div className="table-responsive border border-ayuob rounded-3" style={{ maxHeight: 240 }}>
              <table className="table table-sm table-ayuob align-middle mb-0" style={{ fontSize: '0.76rem' }}>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Status</th>
                    {previewCols.map((c) => <th key={c.key}>{c.header}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {parsed.previewRows.slice(0, 12).map((r) => (
                    <tr key={r.rowNumber} className={r.error ? 'table-warning' : undefined}>
                      <td className="text-muted-ayuob">#{r.rowNumber}</td>
                      <td>
                        {r.error ? (
                          <span className="text-danger fw-semibold" title={r.error}>
                            <i className="bi bi-x-circle-fill me-1" />{r.error}
                          </span>
                        ) : (
                          <span className="text-success fw-semibold">
                            <i className="bi bi-check-circle-fill me-1" />Valid
                          </span>
                        )}
                      </td>
                      {previewCols.map((c) => {
                        const v = r.data[c.key];
                        const display = Array.isArray(v)
                          ? v.join(', ')
                          : typeof v === 'boolean'
                            ? (v ? 'Yes' : 'No')
                            : v !== undefined && v !== null
                              ? String(v)
                              : (entity === 'calendar' && c.key === 'start_date' && typeof r.data.start_at === 'string'
                                ? r.data.start_at.slice(0, 10)
                                : '—');
                        return (
                          <td key={c.key} className="text-truncate" style={{ maxWidth: 180 }}>
                            {display}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {parsed.previewRows.length > 12 && (
              <div className="small text-muted-ayuob mt-1">
                Showing first 12 of {parsed.previewRows.length} rows…
              </div>
            )}
          </div>
        )}

        {/* Step 4: Server Import Result */}
        {result && (
          <div className={`alert ${result.imported > 0 ? 'alert-success' : 'alert-warning'} rounded-3 py-2 px-3 small mb-3`}>
            <div className="fw-bold">
              <i className={`bi ${result.imported > 0 ? 'bi-check-circle-fill' : 'bi-info-circle-fill'} me-1`} />
              Imported {result.imported} of {result.total} {schema.label.toLowerCase()} into your account.
            </div>
            {result.errors.length > 0 && (
              <ul className="mb-0 mt-1 ps-3">
                {result.errors.slice(0, 5).map((e, idx) => (
                  <li key={idx}>Row #{e.row}: {e.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Footer Buttons */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top border-ayuob">
          <button type="button" className="btn btn-outline-secondary rounded-pill px-4" onClick={() => setOpen(false)}>
            {result ? 'Done' : 'Cancel'}
          </button>

          {!result && (
            <button
              type="button"
              className="new-proj-submit-btn"
              disabled={!parsed || parsed.validRows.length === 0 || importing}
              onClick={() => void runImport()}
            >
              {importing ? (
                <>
                  <span className="spinner-border spinner-border-sm" />
                  <span>Importing {parsed?.validRows.length} rows…</span>
                </>
              ) : (
                <>
                  <i className="bi bi-cloud-upload-fill" />
                  <span>
                    Import {parsed?.validRows.length ?? 0} {parsed?.validRows.length === 1 ? schema.singular : schema.label}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </Modal>
    </>
  );
}
