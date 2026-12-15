import { createSign } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { env } from '../config/env.js';

export interface PushPayload {
  title: string;
  body: string;
  link?: string;
  type?: string;
  tag?: string;
  urgent?: boolean;
  origin?: string;
}

export interface PushDispatchResult {
  adminConfigured: boolean;
  attempted: number;
  sent: number;
  failed: number;
  invalidTokens: string[];
  latencyMs?: number;
  reason?: string;
}

interface ParsedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

let cachedServiceAccount: ParsedServiceAccount | null | undefined;
let initErrorReason: string | undefined;
let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

function normalizeKey(raw: string): string {
  return raw.replace(/\\n/g, '\n').trim();
}

function parseServiceAccountObject(parsed: Record<string, unknown>): ParsedServiceAccount | null {
  const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
  const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
  const privateKey = typeof parsed.private_key === 'string' ? normalizeKey(parsed.private_key) : '';
  const tokenUri = typeof parsed.token_uri === 'string' && parsed.token_uri.trim()
    ? parsed.token_uri.trim()
    : 'https://oauth2.googleapis.com/token';

  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey, tokenUri };
}

function loadServiceAccount(): ParsedServiceAccount | null {
  if (cachedServiceAccount !== undefined) return cachedServiceAccount;

  // 1. Raw JSON string in FIREBASE_SERVICE_ACCOUNT_JSON (recommended for Vercel)
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as Record<string, unknown>;
      const sa = parseServiceAccountObject(parsed);
      if (sa) {
        cachedServiceAccount = sa;
        initErrorReason = undefined;
        return sa;
      }
      initErrorReason = 'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key';
      cachedServiceAccount = null;
      return null;
    } catch {
      initErrorReason = 'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON';
      cachedServiceAccount = null;
      return null;
    }
  }

  // 2. Base64-encoded JSON in FIREBASE_SERVICE_ACCOUNT_BASE64
  if (env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
    try {
      const decoded = Buffer.from(env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as Record<string, unknown>;
      const sa = parseServiceAccountObject(parsed);
      if (sa) {
        cachedServiceAccount = sa;
        initErrorReason = undefined;
        return sa;
      }
      initErrorReason = 'FIREBASE_SERVICE_ACCOUNT_BASE64 is missing required service account fields';
      cachedServiceAccount = null;
      return null;
    } catch {
      initErrorReason = 'FIREBASE_SERVICE_ACCOUNT_BASE64 could not be decoded as JSON';
      cachedServiceAccount = null;
      return null;
    }
  }

  // 3. Individual fields (FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY)
  if (env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    const projectId = env.FIREBASE_PROJECT_ID || env.PUBLIC_FIREBASE_PROJECT_ID || 'ayuob-os';
    const sa: ParsedServiceAccount = {
      projectId,
      clientEmail: env.FIREBASE_CLIENT_EMAIL.trim(),
      privateKey: normalizeKey(env.FIREBASE_PRIVATE_KEY),
      tokenUri: 'https://oauth2.googleapis.com/token',
    };
    cachedServiceAccount = sa;
    initErrorReason = undefined;
    return sa;
  }

  // 4. Local serviceAccountKey.json file for local development
  const candidatePaths = [
    env.FIREBASE_SERVICE_ACCOUNT_PATH,
    env.GOOGLE_APPLICATION_CREDENTIALS,
    resolve(process.cwd(), 'serviceAccountKey.json'),
  ].filter(Boolean) as string[];

  for (const filePath of candidatePaths) {
    try {
      const abs = resolve(process.cwd(), filePath);
      if (!existsSync(abs)) continue;
      const raw = readFileSync(abs, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const sa = parseServiceAccountObject(parsed);
      if (sa) {
        cachedServiceAccount = sa;
        initErrorReason = undefined;
        return sa;
      }
    } catch {
      // Ignore unreadable candidate path
    }
  }

  initErrorReason = 'Add FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY) in Vercel Environment Variables to enable server background pushes.';
  cachedServiceAccount = null;
  return null;
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getGoogleAccessToken(sa: ParsedServiceAccount): Promise<string> {
  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAtMs - 120_000 > nowMs) {
    return cachedAccessToken.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64Url(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.tokenUri,
      iat,
      exp,
    }),
  );

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64Url(signer.sign(sa.privateKey));
  const assertion = `${unsignedJwt}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const resp = await fetch(sa.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    throw new Error(`Google OAuth token exchange failed (${resp.status}): ${detail.slice(0, 200)}`);
  }

  const json = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) {
    throw new Error('Google OAuth did not return an access_token');
  }

  cachedAccessToken = {
    token: json.access_token,
    expiresAtMs: nowMs + (Number(json.expires_in) || 3600) * 1000,
  };
  return cachedAccessToken.token;
}

export function getFirebaseAdminStatus(): {
  configured: boolean;
  projectId: string;
  reason?: string;
} {
  const sa = loadServiceAccount();
  return {
    configured: Boolean(sa),
    projectId: sa?.projectId || env.FIREBASE_PROJECT_ID || env.PUBLIC_FIREBASE_PROJECT_ID || 'ayuob-os',
    reason: sa ? undefined : initErrorReason,
  };
}

function buildPublicOrigin(): string {
  const raw = (env.FRONTEND_URL || '').split(',')[0]?.trim();
  if (raw && /^https?:\/\//i.test(raw)) return raw.replace(/\/$/, '');
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  return '';
}

function isTokenInvalidError(errBody: string): boolean {
  const upper = errBody.toUpperCase();
  return (
    upper.includes('UNREGISTERED') ||
    upper.includes('SENDER_ID_MISMATCH') ||
    (upper.includes('INVALID_ARGUMENT') && upper.includes('REGISTRATION TOKEN'))
  );
}

/**
 * Sends Firebase Cloud Messaging Web Push alerts via the official FCM HTTP v1 API
 * authenticated with your Firebase Service Account (zero heavy native dependencies).
 */
export async function sendFcmPushToTokens(
  tokens: string[],
  payload: PushPayload,
): Promise<PushDispatchResult> {
  const uniqueTokens = [...new Set(tokens.map((t) => t.trim()).filter(Boolean))];
  const sa = loadServiceAccount();

  if (uniqueTokens.length === 0) {
    return {
      adminConfigured: Boolean(sa),
      attempted: 0,
      sent: 0,
      failed: 0,
      invalidTokens: [],
      reason: sa ? 'No devices registered for push notifications yet' : initErrorReason,
    };
  }

  if (!sa) {
    return {
      adminConfigured: false,
      attempted: uniqueTokens.length,
      sent: 0,
      failed: 0,
      invalidTokens: [],
      reason: initErrorReason || 'Firebase Admin service account not configured',
    };
  }

  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(sa);
  } catch (err) {
    return {
      adminConfigured: true,
      attempted: uniqueTokens.length,
      sent: 0,
      failed: uniqueTokens.length,
      invalidTokens: [],
      reason: err instanceof Error ? err.message : 'Firebase OAuth failed',
    };
  }

  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/messages:send`;
  const linkPath = payload.link && payload.link.startsWith('/') ? payload.link : '/notifications';
  const origin = (payload.origin && /^https:\/\//i.test(payload.origin) ? payload.origin.replace(/\/$/, '') : '') || buildPublicOrigin();
  const fullLink = origin ? `${origin}${linkPath}` : linkPath;
  const tag = payload.tag || `ayuob-${payload.type || 'alert'}-${Date.now()}`;

  const startedAt = Date.now();
  let sent = 0;
  let failed = 0;
  const invalidTokens: string[] = [];
  let lastError: string | undefined;

  // Send high-priority data-only multi-platform FCM pushes concurrently so Android Doze,
  // Samsung One UI, iOS PWA, and Desktop Chrome wake up and deliver immediately (< 1s).
  const webpush: Record<string, unknown> = {
    headers: {
      TTL: '86400',
      Urgency: 'high',
    },
  };
  if (fullLink.startsWith('https://')) {
    webpush.fcm_options = { link: fullLink };
  }

  const sendOne = async (token: string) => {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          message: {
            token,
            data: {
              title: payload.title,
              body: payload.body,
              link: linkPath,
              type: payload.type || 'system',
              tag,
              sentAt: String(Date.now()),
            },
            android: {
              priority: 'HIGH',
              ttl: '86400s',
            },
            apns: {
              headers: {
                'apns-priority': '10',
              },
            },
            webpush,
          },
        }),
      });

      if (res.ok) {
        sent += 1;
        return;
      }
      failed += 1;
      const errText = await res.text().catch(() => '');
      if (errText) lastError = errText.slice(0, 240);
      if (isTokenInvalidError(errText)) {
        invalidTokens.push(token);
      }
    } catch (err) {
      failed += 1;
      lastError = err instanceof Error ? err.message : 'Network error sending push';
    }
  };

  for (let i = 0; i < uniqueTokens.length; i += 25) {
    await Promise.all(uniqueTokens.slice(i, i + 25).map(sendOne));
  }

  return {
    adminConfigured: true,
    attempted: uniqueTokens.length,
    sent,
    failed,
    invalidTokens,
    latencyMs: Date.now() - startedAt,
    reason: sent === 0 && lastError ? lastError : undefined,
  };
}
