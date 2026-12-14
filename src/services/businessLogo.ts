import { useEffect, useState } from 'react';
import { api } from './api';
import { getSupabase } from './supabase';

export const ALLOWED_BUSINESS_LOGO_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
  'image/avif',
];

export const BUSINESS_LOGO_ACCEPT = ALLOWED_BUSINESS_LOGO_TYPES.join(',');
export const MAX_BUSINESS_LOGO_BYTES = 5 * 1024 * 1024;

const signedUrlCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

export function isDirectLogoUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^(https?:\/\/|\/|blob:)/i.test(raw.trim());
}

export function getCachedBusinessLogoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isDirectLogoUrl(trimmed)) return trimmed;
  return signedUrlCache.get(trimmed) ?? null;
}

export function setBusinessLogoCache(path: string, url: string): void {
  if (path && url) signedUrlCache.set(path, url);
}

export async function resolveBusinessLogoUrl(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isDirectLogoUrl(trimmed)) return trimmed;

  const cached = signedUrlCache.get(trimmed);
  if (cached) return cached;

  const existing = inFlightRequests.get(trimmed);
  if (existing) return existing;

  const req = api
    .get<{ signedUrl: string }>('/api/profile/business-logo-url', { path: trimmed })
    .then((res) => {
      if (res.signedUrl) {
        signedUrlCache.set(trimmed, res.signedUrl);
        return res.signedUrl;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(trimmed);
    });

  inFlightRequests.set(trimmed, req);
  return req;
}

export function useBusinessLogoUrl(raw: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => getCachedBusinessLogoUrl(raw));

  useEffect(() => {
    const trimmed = raw?.trim() || '';
    if (!trimmed) {
      setUrl(null);
      return;
    }
    const cached = getCachedBusinessLogoUrl(trimmed);
    if (cached) {
      setUrl(cached);
      return;
    }
    let active = true;
    void resolveBusinessLogoUrl(trimmed).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [raw]);

  return url;
}

export function validateBusinessLogoFile(file: File): string | null {
  if (file.size > MAX_BUSINESS_LOGO_BYTES) {
    return 'Maximum logo size is 5 MB.';
  }
  if (file.type && !ALLOWED_BUSINESS_LOGO_TYPES.includes(file.type)) {
    return 'Please select a PNG, JPG, WebP, SVG, GIF, or AVIF image.';
  }
  return null;
}

/**
 * Uploads a custom business logo to Supabase private Storage under the user's business folder
 * and returns the stored path plus an immediately usable signed/preview URL.
 */
export async function uploadBusinessLogoFile(file: File): Promise<{ path: string; previewUrl: string }> {
  const validationError = validateBusinessLogoFile(file);
  if (validationError) throw new Error(validationError);

  const signed = await api.post<{
    path: string;
    signedUrl?: string;
    signedUploadUrl?: string;
    token?: string;
  }>('/api/profile/business-logo-upload-url', {});

  const contentType = file.type || 'image/png';
  const supabase = getSupabase();

  if (supabase && signed.token) {
    const { error: upErr } = await supabase.storage
      .from('ayuob-files')
      .uploadToSignedUrl(signed.path, signed.token, file, { contentType });
    if (upErr) throw upErr;
  } else {
    const targetUrl = signed.signedUrl || signed.signedUploadUrl;
    if (!targetUrl) throw new Error('Could not obtain signed upload URL');
    const resp = await fetch(targetUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new Error(detail || `Upload failed (${resp.status})`);
    }
  }

  const resolved = await resolveBusinessLogoUrl(signed.path);
  const previewUrl = resolved || URL.createObjectURL(file);
  setBusinessLogoCache(signed.path, previewUrl);
  return { path: signed.path, previewUrl };
}
