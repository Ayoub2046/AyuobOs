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

/** Session storage follows the "remember me" choice across reloads. */
function preferredStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === 'session'
      ? window.sessionStorage
      : window.localStorage;
  } catch {
    return window.localStorage;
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
      storageKey: 'ayuob.auth',
      storage: preferredStorage(),
    },
  });
}

/** Shared Supabase client. Returns null when env vars are not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!client) client = buildClient();
  return client;
}

/** Recreate the client choosing session persistence (used at login time). */
export function resetSupabaseSession(remember: boolean): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  try { window.localStorage.setItem(REMEMBER_KEY, remember ? 'local' : 'session'); } catch { /* ignore */ }
  client = buildClient();
  return client;
}

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Deduplicated session refresh so concurrent requests never race against
 * Supabase refresh-token rotation and accidentally invalidate each other.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const supabase = getSupabase();
  if (!supabase) return null;

  refreshInFlight = (async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session?.access_token) return null;
      return data.session.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Returns a fresh JWT access token. If the cached session token is expired
 * or within 60 seconds of expiry, refreshes it proactively before API calls.
 */
export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session?.access_token) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = session.expires_at ?? 0;
  if (expiresAt > 0 && expiresAt - nowSec <= 60) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return refreshed;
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
    try { window.localStorage.removeItem('ayuob.auth'); } catch { /* ignore */ }
    try { window.sessionStorage.removeItem('ayuob.auth'); } catch { /* ignore */ }
  }
}
