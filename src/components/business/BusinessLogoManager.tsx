import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import {
  BUSINESS_LOGO_ACCEPT,
  isDirectLogoUrl,
  uploadBusinessLogoFile,
  useBusinessLogoUrl,
} from '../../services/businessLogo';
import type { UserSettings } from '../../types';
import { useToast } from '../ui/Toast';

interface BusinessLogoManagerProps {
  brandName?: string;
  compact?: boolean;
  onUpdated?: (settings: UserSettings) => void;
}

export default function BusinessLogoManager({
  brandName = 'JSOM TECH',
  compact = false,
  onUpdated,
}: BusinessLogoManagerProps) {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const storedLogo = settings?.ui_preferences?.business_logo ?? null;
  const resolvedLogoUrl = useBusinessLogoUrl(storedLogo);

  const [urlInput, setUrlInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [resolvedLogoUrl]);

  useEffect(() => {
    if (storedLogo && isDirectLogoUrl(storedLogo)) {
      setUrlInput(storedLogo);
    } else {
      setUrlInput('');
    }
  }, [storedLogo]);

  const hasCustomLogo = Boolean(storedLogo && storedLogo.trim());
  const displayUrl = !imgError ? resolvedLogoUrl : null;
  const badgeLabel = !hasCustomLogo
    ? 'Default Logo'
    : isDirectLogoUrl(storedLogo)
      ? 'Custom URL'
      : 'Uploaded Logo';

  async function processFile(file: File) {
    try {
      setBusy(true);
      setError(null);
      const uploaded = await uploadBusinessLogoFile(file);
      const saved = await updateSettings({
        ui_preferences: { business_logo: uploaded.path },
      });
      setImgError(false);
      onUpdated?.(saved);
      toast.success('Business logo updated', 'Your new logo is live across the Business workspace and sidebar.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload business logo';
      setError(msg);
      toast.error('Logo upload failed', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processFile(file);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  }

  async function handleSaveUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Enter an image URL or upload a logo file.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      setError('Enter a valid http(s) image URL.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      const saved = await updateSettings({
        ui_preferences: { business_logo: trimmed },
      });
      setImgError(false);
      onUpdated?.(saved);
      toast.success('Business logo URL saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save logo URL';
      setError(msg);
      toast.error('Could not save logo', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    try {
      setBusy(true);
      setError(null);
      const saved = await updateSettings({
        ui_preferences: { business_logo: null },
      });
      setUrlInput('');
      setImgError(false);
      onUpdated?.(saved);
      toast.success('Business logo reset to default');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reset logo';
      setError(msg);
      toast.error('Reset failed', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="d-flex flex-column gap-3">
      {error && <div className="alert alert-danger py-2 px-3 small mb-0">{error}</div>}

      {/* Live Workspace + Sidebar Preview + Dropzone */}
      <div
        className={`rounded-4 border p-3 transition ${dragging ? 'border-primary bg-primary-subtle' : 'border-ayuob'}`}
        style={{
          background: dragging
            ? undefined
            : 'linear-gradient(115deg, rgba(15, 23, 42, 0.03) 0%, rgba(37, 99, 235, 0.05) 100%)',
        }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => void handleDrop(e)}
      >
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <span
            className="badge rounded-pill fw-semibold px-2 py-1"
            style={{ background: 'rgba(8,23,43,0.85)', color: '#97f827', fontSize: '0.68rem' }}
          >
            <i className="bi bi-building me-1" />
            {badgeLabel}
          </span>
          <span className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
            Drag &amp; drop an image here or choose a file
          </span>
        </div>

        <div className={`d-flex flex-wrap align-items-center ${compact ? 'gap-3' : 'gap-4'}`}>
          {/* Hero Logo Box Preview */}
          <div className="d-flex align-items-center gap-3">
            <div className={`jsom-logo-box ${displayUrl ? 'jsom-logo-box-has-img' : ''}`}>
              {displayUrl ? (
                <img
                  src={displayUrl}
                  alt={`${brandName} logo preview`}
                  className="jsom-logo-box-img"
                  onError={() => setImgError(true)}
                />
              ) : (
                <>
                  <svg viewBox="0 0 80 54" width="60" height="40" aria-hidden="true">
                    <text x="8" y="39" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="34" fill="#0c2444">JS</text>
                    <path d="M10 42 C 28 48, 52 40, 72 16" fill="none" stroke="#97f827" strokeWidth="5" strokeLinecap="round" />
                  </svg>
                  <div className="fw-bold text-truncate" style={{ fontSize: '0.64rem', color: '#0c2444', maxWidth: 84 }}>{brandName}</div>
                </>
              )}
            </div>
            <div>
              <div className="fw-bold small">{brandName}</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                Business Hero Card preview
              </div>
            </div>
          </div>

          {/* Dark Sidebar Card Preview */}
          <div
            className="rounded-3 px-3 py-2 d-flex align-items-center gap-2 ms-sm-auto"
            style={{ background: '#07172d', border: '1px solid rgba(255,255,255,0.1)', minWidth: 185 }}
          >
            <span className={`jsom-icon ${displayUrl ? 'jsom-icon-custom' : ''}`}>
              {displayUrl ? (
                <img
                  src={displayUrl}
                  alt=""
                  className="jsom-icon-img"
                  onError={() => setImgError(true)}
                />
              ) : (
                <i className="bi bi-rocket-takeoff-fill" />
              )}
            </span>
            <span className="min-w-0">
              <span className="jsom-title text-white text-truncate">{brandName}</span>
              <span className="jsom-sub">Sidebar Preview</span>
            </span>
          </div>
        </div>
      </div>

      {/* Upload & Reset Actions */}
      <div className="d-flex flex-wrap gap-2 align-items-center">
        <input
          ref={fileRef}
          type="file"
          accept={BUSINESS_LOGO_ACCEPT}
          className="visually-hidden"
          onChange={(e) => void handleFileInput(e)}
        />
        <button
          type="button"
          className="btn btn-accent btn-sm rounded-3 px-3 fw-semibold"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <i className="bi bi-cloud-arrow-up-fill me-1" />
          {busy ? 'Uploading…' : 'Upload Logo Image'}
        </button>
        {hasCustomLogo && (
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm rounded-3 px-3"
            disabled={busy}
            onClick={() => void handleReset()}
          >
            <i className="bi bi-arrow-counterclockwise me-1" />Reset to Default
          </button>
        )}
        <span className="text-muted-ayuob ms-auto" style={{ fontSize: '0.72rem' }}>
          PNG, SVG, JPG, WebP · max 5 MB · saved in Supabase
        </span>
      </div>

      {/* Or Paste Direct Image URL */}
      <form onSubmit={(e) => void handleSaveUrl(e)} className="d-flex flex-column flex-sm-row gap-2">
        <input
          type="url"
          className="form-control form-control-sm rounded-3"
          placeholder="Or paste a logo image URL (https://example.com/logo.png)"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          disabled={busy}
        />
        <button
          type="submit"
          className="btn btn-primary-ayuob btn-sm rounded-3 px-3 flex-shrink-0"
          disabled={busy || !urlInput.trim()}
        >
          Apply URL
        </button>
      </form>
    </div>
  );
}
