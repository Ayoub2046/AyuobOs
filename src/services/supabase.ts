import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface FirebasePublicConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  vapidKey?: string;
}

interface PublicRuntimeConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  apiUrl?: string;
  googleDriveClientId?: string;
  firebase?: FirebasePublicConfig;
}

declare global {
  interface Window {
    __AYUOB_PUBLIC_CONFIG__?: PublicRuntimeConfig;
  }
}

function resolvePublicSupabaseConfig(): { url: string; anonKey: string } {
  const buildUrl = (import.meta.env.PUBLIC_SUPABASE_URL ?? '').trim();
  const buildKey = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

  if (typeof window !== 'undefined') {
    const rt = window.__AYUOB_PUBLIC_CONFIG__;
    return {
      url: buildUrl || (rt?.supabaseUrl ?? '').trim(),
      anonKey: buildKey || (rt?.supabaseAnonKey ?? '').trim(),
    };
  }

  // Server-side render fallback (safe public values only — never SERVICE_ROLE_KEY)
  const procEnv = typeof process !== 'undefined' ? process.env : undefined;
  return {
    url: buildUrl || (procEnv?.PUBLIC_SUPABASE_URL ?? procEnv?.SUPABASE_URL ?? '').trim(),
    anonKey: buildKey || (procEnv?.PUBLIC_SUPABASE_ANON_KEY ?? procEnv?.SUPABASE_ANON_KEY ?? '').trim(),
  };
}

const initial = resolvePublicSupabaseConfig();

export function isSupabaseClientConfigured(): boolean {
  const cfg = resolvePublicSupabaseConfig();
  return Boolean(cfg.url && cfg.anonKey);
}

export const supabaseConfigured = Boolean(initial.url && initial.anonKey);
export const supabaseUrl = initial.url;

let client: SupabaseClient | null = null;

const REMEMBER_KEY = 'ayuob.auth.persist';
const AUTH_STORAGE_KEY = 'ayuob.auth';

/**
 * Migrate any legacy sessionStorage token into localStorage so closing and
 * reopening the browser or installed PWA NEVER asks the user to sign in again.
 */
function migrateLegacySessionToLocal(): void {
  if (typeof window === 'undefined') return;
  try {
    const legacy = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    const current = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (legacy && !current) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, legacy);
    }
    if (legacy) window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    if (window.localStorage.getItem(REMEMBER_KEY) === 'session') {
      window.localStorage.setItem(REMEMBER_KEY, 'local');
    }
  } catch {
    // Storage access blocked (private mode) — ignore safely
  }
}

/** Always use persistent localStorage by default so closing the app keeps the user signed in. */
function preferredStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  migrateLegacySessionToLocal();
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function buildClient(): SupabaseClient | null {
  const { url, anonKey } = resolvePublicSupabaseConfig();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: AUTH_STORAGE_KEY,
      storage: preferredStorage(),
    },
  });
}

/** Shared Supabase client. Returns null when env vars are not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!client) client = buildClient();
  return client;
}

/** Recreate the client keeping persistent storage (used at login time). */
export function resetSupabaseSession(remember = true): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  try { window.localStorage.setItem(REMEMBER_KEY, remember ? 'local' : 'local'); } catch { /* ignore */ }
  client = buildClient();
  return client;
}

export interface RefreshTokenOutcome {
  token: string | null;
  /** True ONLY when Supabase explicitly rejected the refresh token as revoked/invalid (not network timeout). */
  permanentlyInvalid: boolean;
}

let refreshInFlight: Promise<RefreshTokenOutcome> | null = null;

function isPermanentAuthRejection(err: unknown): boolean {
  const msg = (err && typeof err === 'object' && 'message' in err ? String((err as { message?: unknown }).message) : String(err ?? '')).toLowerCase();
  const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status?: unknown }).status) : 0;
  if (status === 400 || status === 401) {
    if (
      msg.includes('invalid refresh token') ||
      msg.includes('refresh token not found') ||
      msg.includes('invalid_grant') ||
      msg.includes('already used') ||
      msg.includes('session not found') ||
      msg.includes('user not found')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Deduplicated, retry-resilient session refresh so concurrent requests or waking a
 * closed PWA/mobile tab never lose a valid multi-week refresh token on a brief network blip.
 */
export async function refreshAccessTokenDetailed(): Promise<RefreshTokenOutcome> {
  if (refreshInFlight) return refreshInFlight;
  const supabase = getSupabase();
  if (!supabase) return { token: null, permanentlyInvalid: false };

  refreshInFlight = (async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session?.access_token) {
          return { token: data.session.access_token, permanentlyInvalid: false };
        }
        if (error && isPermanentAuthRejection(error)) {
          return { token: null, permanentlyInvalid: true };
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
        }
      } catch {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    }
    // Check if another tab already refreshed the session in storage while we retried
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        const nowSec = Math.floor(Date.now() / 1000);
        if (!data.session.expires_at || data.session.expires_at - nowSec > 10) {
          return { token: data.session.access_token, permanentlyInvalid: false };
        }
      }
    } catch {
      // ignore
    }
    return { token: null, permanentlyInvalid: false };
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export async function refreshAccessToken(): Promise<string | null> {
  const res = await refreshAccessTokenDetailed();
  return res.token;
}

/**
 * Returns a fresh JWT access token. If the cached session token is expired
 * or within 90 seconds of expiry, refreshes it proactively before API calls.
 */
export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session?.access_token) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = session.expires_at ?? 0;
  if (expiresAt > 0 && expiresAt - nowSec <= 90) {
    const { token } = await refreshAccessTokenDetailed();
    if (token) return token;
  }
  return session.access_token;
}

/** Clears local auth state cleanly without needing a valid server session. */
export async function clearLocalSession(): Promise<void> {
  const supabase = getSupabase();
  try {
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // ignore signOut errors on dead sessions
  }
  if (typeof window !== 'undefined') {
    try { window.localStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* ignore */ }
    try { window.sessionStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* ignore */ }
  }
}
