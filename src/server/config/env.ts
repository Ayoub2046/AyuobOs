import { config as loadEnv } from 'dotenv';
import { z } from 'zod';
import { resolve } from 'node:path';

// Load local .env if present; on Vercel/cloud hosts process.env is injected directly.
loadEnv({ path: resolve(process.cwd(), '.env') });

const schema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  PUBLIC_SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_ANON_KEY: z.string().min(1).optional(),
  PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  PORT: z.coerce.number().int().positive().default(4321),
  FRONTEND_URL: z.string().default(''),
  VERCEL_URL: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  GITHUB_TOKEN: z.string().min(1).optional(),
  LOG_LEVEL: z.string().default('combined'),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1).optional(),
  FIREBASE_SERVICE_ACCOUNT_BASE64: z.string().min(1).optional(),
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().min(1).optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().min(1).optional(),
  FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  FIREBASE_CLIENT_EMAIL: z.string().min(1).optional(),
  FIREBASE_PRIVATE_KEY: z.string().min(1).optional(),
  PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1).optional(),
  PUBLIC_FIREBASE_VAPID_KEY: z.string().min(1).optional(),
  CRON_SECRET: z.string().min(1).optional(),
});

const parsed = schema.parse(process.env);
export const env = {
  ...parsed,
  SUPABASE_URL: parsed.SUPABASE_URL || parsed.PUBLIC_SUPABASE_URL,
  SUPABASE_ANON_KEY: parsed.SUPABASE_ANON_KEY || parsed.PUBLIC_SUPABASE_ANON_KEY,
};

export function requireSupabaseConfig(): { url: string; serviceKey: string } {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw Object.assign(new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured'), { code: 'CONFIG_ERROR', status: 503 });
  }
  return { url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY };
}

export const isSupabaseConfigured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
