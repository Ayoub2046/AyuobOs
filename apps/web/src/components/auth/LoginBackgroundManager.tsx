import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import { useToast } from '../ui/Toast';

export interface LoginConfig {
  background_url: string | null;
  is_custom: boolean;
  source: 'upload' | 'url' | 'default';
}

export const DEFAULT_LOGIN_BG = '/images/login-bg-default.jpg';

interface LoginBackgroundManagerProps {
  initialConfig?: LoginConfig | null;
  onUpdated?: (config: LoginConfig) => void;
  compact?: boolean;
}

export default function LoginBackgroundManager({
  initialConfig,
  onUpdated,
  compact = false,
}: LoginBackgroundManagerProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [config, setConfig] = useState<LoginConfig>(
    initialConfig ?? { background_url: null, is_custom: false, source: 'default' },
  );
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(!initialConfig);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialConfig) {
      setConfig(initialConfig);
      if (initialConfig.source === 'url' && initialConfig.background_url) {
        setUrlInput(initialConfig.background_url);
      }
      setLoading(false);
      return;
    }
    let active = true;
    void api.get<LoginConfig>('/api/public/login-config')
      .then((res) => {
        if (!active) return;
        setConfig(res);
        if (res.source === 'url' && res.background_url) setUrlInput(res.background_url);
      })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialConfig]);

  const previewSrc = config.background_url || DEFAULT_LOGIN_BG;

  function applyResult(next: LoginConfig, successMsg: string) {
    setConfig(next);
    if (next.source !== 'url') setUrlInput('');
    onUpdated?.(next);
    toast.success(successMsg);
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WebP, or AVIF).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image must be 8 MB or smaller.');
      return;
    }

    try {
      setBusy(true);
      setError(null);
      const supabase = getSupabase();
      if (!supabase) throw new Error('Supabase is not configured');

      const signed = await api.post<{ path: string; token: string }>('/api/admin/login-background/upload-url', {});
      const { error: uploadErr } = await supabase.storage
        .from('ayuob-files')
        .uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
      if (uploadErr) throw uploadErr;

      const updated = await api.patch<LoginConfig>('/api/admin/login-background', {
        storage_path: signed.path,
      });
      applyResult(updated, 'Login background uploaded & saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload background image';
      setError(msg);
      toast.error('Upload failed', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Enter an image URL or upload an image file.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      const updated = await api.patch<LoginConfig>('/api/admin/login-background', { url: trimmed });
      applyResult(updated, 'Login background URL saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save background URL';
      setError(msg);
      toast.error('Save failed', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    try {
      setBusy(true);
      setError(null);
      const updated = await api.del<LoginConfig>('/api/admin/login-background');
      applyResult(updated, 'Reset to default AYUOB OS background');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reset background';
      setError(msg);
      toast.error('Reset failed', msg);
    } finally {
      setBusy(false);
    }
  }

  const badgeLabel = config.source === 'upload'
    ? 'Uploaded Image'
    : config.source === 'url'
      ? 'Custom URL'
      : 'Default Artwork';

  return (
    <div className="d-flex flex-column gap-3">
      {error && <div className="alert alert-danger py-2 px-3 small mb-0">{error}</div>}

      {/* Live 16:9 Preview */}
      <div
        className="position-relative overflow-hidden rounded-4 border border-ayuob"
        style={{
          height: compact ? 156 : 184,
          backgroundColor: '#051229',
          backgroundImage: `url("${previewSrc}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div
          className="position-absolute inset-0"
          style={{
            inset: 0,
            background: 'linear-gradient(90deg, rgba(4,16,38,0.52) 0%, rgba(4,16,38,0.12) 60%, rgba(255,255,255,0.15) 100%)',
          }}
        />
        <div className="position-relative h-100 p-3 d-flex flex-column justify-content-between">
          <div className="d-flex justify-content-between align-items-center gap-2">
            <span
              className="badge rounded-pill fw-semibold px-2 py-1"
              style={{ background: 'rgba(8,23,43,0.78)', color: '#97f827', border: '1px solid rgba(151,248,39,0.35)', fontSize: '0.68rem' }}
            >
              <i className="bi bi-image me-1" />
              {loading ? 'Loading…' : badgeLabel}
            </span>
            <a
              href="/login"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm rounded-pill px-2 py-1 fw-semibold text-decoration-none"
              style={{ background: 'rgba(255,255,255,0.9)', color: '#08172b', fontSize: '0.7rem' }}
            >
              <i className="bi bi-box-arrow-up-right me-1" />Preview /login
            </a>
          </div>

          <div className="d-flex justify-content-between align-items-end gap-2">
            <div className="text-white" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.45)' }}>
              <div className="fw-bold" style={{ fontSize: '0.92rem' }}>
                Welcome <span style={{ color: '#97f827' }}>Back!</span>
              </div>
              <div style={{ fontSize: '0.68rem', opacity: 0.85 }}>AYUOB OS Login Screen Preview</div>
            </div>
            <div
              className="rounded-3 bg-white shadow-sm d-none d-sm-flex flex-column align-items-center justify-content-center"
              style={{ width: 72, height: 86, opacity: 0.94 }}
              aria-hidden="true"
            >
              <div className="rounded-pill mb-1" style={{ width: 22, height: 6, background: '#0c2444' }} />
              <div className="rounded-pill mb-1" style={{ width: 46, height: 7, background: '#e2e8f0' }} />
              <div className="rounded-pill mb-2" style={{ width: 46, height: 7, background: '#e2e8f0' }} />
              <div className="rounded-pill" style={{ width: 46, height: 10, background: '#97f827' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Upload & Reset Actions */}
      <div className="d-flex flex-wrap gap-2 align-items-center">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="visually-hidden"
          onChange={(e) => void handleUpload(e)}
        />
        <button
          type="button"
          className="btn btn-accent btn-sm rounded-3 px-3 fw-semibold"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <i className="bi bi-cloud-arrow-up-fill me-1" />
          {busy ? 'Saving…' : 'Upload Background Image'}
        </button>
        {config.is_custom && (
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
          JPG, PNG, WebP or AVIF · max 8 MB · saved in Supabase
        </span>
      </div>

      {/* Or paste direct Image URL */}
      <form onSubmit={(e) => void handleSaveUrl(e)} className="d-flex flex-column flex-sm-row gap-2">
        <input
          type="url"
          className="form-control form-control-sm rounded-3"
          placeholder="Or paste an image URL (https://example.com/wallpaper.jpg)"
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
