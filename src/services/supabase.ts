import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL: string = import.meta.env.PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY: string = import.meta.env.PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const supabaseUrl = SUPABASE_URL;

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

function buildClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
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
  if (!supabaseConfigured) return null;
  if (!client) client = buildClient();
  return client;
}

/** Recreate the client choosing session persistence (used at login time). */
export function resetSupabaseSession(remember: boolean): SupabaseClient | null {
  if (!supabaseConfigured) return null;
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
