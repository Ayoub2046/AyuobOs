import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface PublicRuntimeConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  apiUrl?: string;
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

export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
