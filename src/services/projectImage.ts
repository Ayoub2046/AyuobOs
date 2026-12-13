import { useEffect, useState } from 'react';
import { api } from './api';
import { getSupabase } from './supabase';

export const ALLOWED_PROJECT_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
];

export const PROJECT_IMAGE_ACCEPT = ALLOWED_PROJECT_IMAGE_TYPES.join(',');
export const MAX_PROJECT_IMAGE_BYTES = 5 * 1024 * 1024;

const signedUrlCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

export function isDirectImageUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^(https?:\/\/|\/|data:|blob:)/i.test(raw.trim());
}

export function getCachedProjectImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isDirectImageUrl(trimmed)) return trimmed;
  return signedUrlCache.get(trimmed) ?? null;
}

export function setProjectImageCache(path: string, url: string): void {
  if (path && url) signedUrlCache.set(path, url);
}

export async function resolveProjectImageUrl(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isDirectImageUrl(trimmed)) return trimmed;

  const cached = signedUrlCache.get(trimmed);
  if (cached) return cached;

  const existing = inFlightRequests.get(trimmed);
  if (existing) return existing;

  const req = api
    .get<{ signedUrl: string }>('/api/projects/logo-url', { path: trimmed })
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

export function useProjectImageUrl(raw: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => getCachedProjectImageUrl(raw));

  useEffect(() => {
    const cached = getCachedProjectImageUrl(raw);
    if (!raw || !raw.trim()) {
      setUrl(null);
      return;
    }
    if (cached) {
      setUrl(cached);
      return;
    }
    let active = true;
    void resolveProjectImageUrl(raw).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [raw]);

  return url;
}

export function validateProjectImageFile(file: File): string | null {
  if (file.size > MAX_PROJECT_IMAGE_BYTES) {
    return 'Maximum image size is 5 MB.';
  }
  if (file.type && !ALLOWED_PROJECT_IMAGE_TYPES.includes(file.type)) {
    return 'Please select a PNG, JPG, WebP, GIF, AVIF, or SVG image.';
  }
  return null;
}

/**
 * Uploads an image file to Supabase private Storage under the user's projects folder
 * and returns the stored path plus an immediately displayable preview/signed URL.
 */
export async function uploadProjectImageFile(file: File): Promise<{ path: string; previewUrl: string }> {
  const validationError = validateProjectImageFile(file);
  if (validationError) throw new Error(validationError);

  const signed = await api.post<{
    path: string;
    signedUrl?: string;
    signedUploadUrl?: string;
    token?: string;
  }>('/api/projects/logo-upload-url', {});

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

  const resolved = await resolveProjectImageUrl(signed.path);
  const previewUrl = resolved || URL.createObjectURL(file);
  setProjectImageCache(signed.path, previewUrl);
  return { path: signed.path, previewUrl };
}

/** Uploads a new project profile image and immediately persists it on the project row. */
export async function uploadAndSaveProjectImage(
  projectId: string,
  file: File,
): Promise<{ path: string; previewUrl: string }> {
  const uploaded = await uploadProjectImageFile(file);
  await api.patch(`/api/projects/${projectId}`, { project_image: uploaded.path });
  return uploaded;
}
