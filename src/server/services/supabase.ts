import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

/**
 * Service-role client — NEVER exposed to the browser. All queries are
 * explicitly scoped to the verified user id from the JWT in middleware.
 */
let admin: SupabaseClient | null = null;

export function getAdmin(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw Object.assign(new Error('Server Supabase credentials are not configured'), { code: 'CONFIG_ERROR', status: 503 });
  }
  if (!admin) {
    admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** Anon client used only to verify JWTs with Supabase Auth. */
let authVerifier: SupabaseClient | null = null;

export function getAuthVerifier(): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw Object.assign(new Error('SUPABASE_ANON_KEY must be configured to verify tokens'), { code: 'CONFIG_ERROR', status: 503 });
  }
  if (!authVerifier) {
    authVerifier = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return authVerifier;
}

let filesBucketReady = false;

/** Ensures the private `ayuob-files` storage bucket exists before issuing signed URLs. */
export async function ensureFilesBucket(): Promise<void> {
  if (filesBucketReady) return;
  const client = getAdmin();
  const { data } = await client.storage.getBucket('ayuob-files');
  if (data) {
    filesBucketReady = true;
    return;
  }
  const { error } = await client.storage.createBucket('ayuob-files', {
    public: false,
    fileSizeLimit: 10 * 1024 * 1024,
  });
  if (!error || /already exists/i.test(error.message)) {
    filesBucketReady = true;
  }
}
