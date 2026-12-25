import { getAccessToken, refreshAccessToken } from './supabase';
import { emitRealtimeSync, inferTopicFromApiPath } from './realtimeSync';

// Same-origin by default (single unified Astro + API app); set PUBLIC_API_URL only if hosting API separately.
function getApiBase(): string {
  const buildVal = (import.meta.env.PUBLIC_API_URL ?? '').trim();
  if (buildVal) return buildVal.replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const rt = window.__AYUOB_PUBLIC_CONFIG__?.apiUrl?.trim();
    if (rt) return rt.replace(/\/$/, '');
  }
  return '';
}

const API_URL = getApiBase();

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(message: string, code = 'ERROR', status = 500, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: { code: string; message: string; details?: unknown } | null;
  meta?: { total: number; page: number; page_size: number; total_pages: number };
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, query?: QueryParams): string {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function apiFetchEnvelope<T>(path: string, init: { method?: string; body?: unknown; query?: QueryParams; _retried?: boolean } = {}): Promise<ApiEnvelope<T>> {
  const token = await getAccessToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(buildUrl(path, init.query), {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Network error';
    const friendly = /failed to fetch|networkerror|load failed/i.test(raw)
      ? `Cannot reach the AYUOB OS server${API_URL ? ` (${API_URL})` : ''}. Check your connection or make sure "npm run dev" is running.`
      : raw;
    throw new ApiError(friendly, 'NETWORK_ERROR', 0);
  }

  // If the server rejected an expired JWT with 401, refresh the session once and retry seamlessly
  if (response.status === 401 && token && !init._retried) {
    const freshToken = await refreshAccessToken();
    if (freshToken && freshToken !== token) {
      return apiFetchEnvelope<T>(path, { ...init, _retried: true });
    }
  }

  let envelope: ApiEnvelope<T>;
  try {
    envelope = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiError(`Unexpected server response (${response.status})`, 'BAD_RESPONSE', response.status);
  }

  if (!response.ok || !envelope.success) {
    throw new ApiError(
      envelope.error?.message ?? `Request failed (${response.status})`,
      envelope.error?.code ?? 'REQUEST_FAILED',
      response.status,
      envelope.error?.details,
    );
  }

  // Surface instant Motivation Celebration popup & broadcast real-time sync across tabs
  if (typeof window !== 'undefined') {
    const rawMotivation = response.headers.get('X-Ayuob-Motivation');
    if (rawMotivation) {
      try {
        const detail = JSON.parse(decodeURIComponent(rawMotivation)) as Record<string, unknown>;
        window.dispatchEvent(new CustomEvent('ayuob:motivation', { detail }));
        window.dispatchEvent(new Event('ayuob:refresh-counts'));
      } catch {
        // Ignore malformed header
      }
    }

    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      const topic = inferTopicFromApiPath(path);
      if (topic) {
        emitRealtimeSync(topic, { method, path });
      }
    }
  }
  return envelope;
}

export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown; query?: QueryParams } = {}): Promise<T> {
  const envelope = await apiFetchEnvelope<T>(path, init);
  return (envelope.data ?? ([] as unknown as T));
}

export const api = {
  get: <T>(path: string, query?: QueryParams) => apiFetch<T>(path, { query }),
  getPaged: <T>(path: string, query?: QueryParams) => apiFetchEnvelope<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PUT', body }),
  del: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: 'DELETE', body }).then((res) => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
      return res;
    }),
};

/** Fire-and-forget activity log helper. */
export function logActivity(action: string, entityType: string, entityId?: string | null, metadata?: Record<string, unknown>): void {
  void api.post('/api/activity', { action, entity_type: entityType, entity_id: entityId ?? null, metadata: metadata ?? {} }).catch(() => undefined);
}
