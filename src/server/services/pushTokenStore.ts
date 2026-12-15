import { getAdmin } from './supabase.js';

export interface PushTokenRecord {
  id: string;
  user_id: string;
  token: string;
  device_label: string;
  user_agent: string | null;
  created_at: string;
  last_seen_at: string;
}

const FALLBACK_ACTION = 'ayuob_fcm_token';
let dedicatedTableReady: boolean | null = null;

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('push_subscriptions') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')))
  );
}

async function hasDedicatedTable(): Promise<boolean> {
  if (dedicatedTableReady !== null) return dedicatedTableReady;
  const { error } = await getAdmin().from('push_subscriptions').select('id').limit(1);
  if (!error) {
    dedicatedTableReady = true;
    return true;
  }
  if (isMissingTable(error)) {
    dedicatedTableReady = false;
    return false;
  }
  return false;
}

export async function registerPushToken(
  userId: string,
  token: string,
  deviceLabel = 'Web Device',
  userAgent?: string | null,
): Promise<PushTokenRecord> {
  const cleanToken = token.trim();
  const cleanLabel = deviceLabel.trim().slice(0, 120) || 'Web Device';
  const now = new Date().toISOString();
  const admin = getAdmin();

  if (await hasDedicatedTable()) {
    const { data, error } = await admin
      .from('push_subscriptions')
      .upsert(
        {
          user_id: userId,
          token: cleanToken,
          device_label: cleanLabel,
          user_agent: userAgent ?? null,
          last_seen_at: now,
        },
        { onConflict: 'user_id,token' },
      )
      .select('*')
      .single();
    if (!error && data) return data as PushTokenRecord;
    if (isMissingTable(error)) {
      dedicatedTableReady = false;
    } else if (error) {
      throw new Error(error.message);
    }
  }

  // Automatic activity_logs fallback (zero manual SQL required)
  const existing = await listFallbackTokensForUser(userId);
  const found = existing.find((item) => item.token === cleanToken);
  const metadata = {
    token: cleanToken,
    device_label: cleanLabel,
    user_agent: userAgent ?? null,
    last_seen_at: now,
  };

  if (found) {
    const { data, error } = await admin
      .from('activity_logs')
      .update({ metadata })
      .eq('id', found.id)
      .eq('user_id', userId)
      .select('id,created_at,metadata')
      .single();
    if (error) throw new Error(error.message);
    return {
      id: String(data.id),
      user_id: userId,
      token: cleanToken,
      device_label: cleanLabel,
      user_agent: userAgent ?? null,
      created_at: String(data.created_at),
      last_seen_at: now,
    };
  }

  const { data, error } = await admin
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: FALLBACK_ACTION,
      entity_type: 'push_subscription',
      entity_id: null,
      metadata,
    })
    .select('id,created_at')
    .single();
  if (error) throw new Error(error.message);

  return {
    id: String(data.id),
    user_id: userId,
    token: cleanToken,
    device_label: cleanLabel,
    user_agent: userAgent ?? null,
    created_at: String(data.created_at),
    last_seen_at: now,
  };
}

async function listFallbackTokensForUser(userId: string): Promise<PushTokenRecord[]> {
  const { data, error } = await getAdmin()
    .from('activity_logs')
    .select('id,user_id,metadata,created_at')
    .eq('user_id', userId)
    .eq('action', FALLBACK_ACTION)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error || !data) return [];

  const seen = new Set<string>();
  const out: PushTokenRecord[] = [];
  for (const row of data as Array<{ id: string; user_id: string; metadata: Record<string, unknown> | null; created_at: string }>) {
    const meta = row.metadata ?? {};
    const token = typeof meta.token === 'string' ? meta.token.trim() : '';
    if (!token || seen.has(token)) continue;
    seen.add(token);
    out.push({
      id: row.id,
      user_id: row.user_id,
      token,
      device_label: typeof meta.device_label === 'string' && meta.device_label ? meta.device_label : 'Web Device',
      user_agent: typeof meta.user_agent === 'string' ? meta.user_agent : null,
      created_at: row.created_at,
      last_seen_at: typeof meta.last_seen_at === 'string' ? meta.last_seen_at : row.created_at,
    });
  }
  return out;
}

export async function listPushTokensForUser(userId: string): Promise<PushTokenRecord[]> {
  if (await hasDedicatedTable()) {
    const { data, error } = await getAdmin()
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('last_seen_at', { ascending: false })
      .limit(50);
    if (!error && data) return data as PushTokenRecord[];
    if (isMissingTable(error)) dedicatedTableReady = false;
  }
  return listFallbackTokensForUser(userId);
}

export async function removePushToken(userId: string, token: string): Promise<void> {
  const cleanToken = token.trim();
  if (!cleanToken) return;
  const admin = getAdmin();

  if (await hasDedicatedTable()) {
    const { error } = await admin
      .from('push_subscriptions')
      .delete()
      .eq('user_id', userId)
      .eq('token', cleanToken);
    if (!error) return;
    if (isMissingTable(error)) dedicatedTableReady = false;
  }

  const existing = await listFallbackTokensForUser(userId);
  const idsToDelete = existing.filter((r) => r.token === cleanToken).map((r) => r.id);
  if (idsToDelete.length > 0) {
    await admin.from('activity_logs').delete().eq('user_id', userId).in('id', idsToDelete);
  }
}

export async function removePushTokenById(userId: string, id: string): Promise<void> {
  const admin = getAdmin();
  if (await hasDedicatedTable()) {
    const { error } = await admin
      .from('push_subscriptions')
      .delete()
      .eq('user_id', userId)
      .eq('id', id);
    if (!error) return;
    if (isMissingTable(error)) dedicatedTableReady = false;
  }
  await admin.from('activity_logs').delete().eq('user_id', userId).eq('action', FALLBACK_ACTION).eq('id', id);
}

export async function removeInvalidPushTokens(userId: string, tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await Promise.all(tokens.map((t) => removePushToken(userId, t).catch(() => undefined)));
}

export async function listUsersWithPushTokens(): Promise<string[]> {
  const admin = getAdmin();
  if (await hasDedicatedTable()) {
    const { data, error } = await admin
      .from('push_subscriptions')
      .select('user_id')
      .limit(2000);
    if (!error && data) {
      return [...new Set((data as Array<{ user_id: string }>).map((r) => r.user_id).filter(Boolean))];
    }
    if (isMissingTable(error)) dedicatedTableReady = false;
  }

  const { data } = await admin
    .from('activity_logs')
    .select('user_id')
    .eq('action', FALLBACK_ACTION)
    .limit(2000);
  return [...new Set(((data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id).filter(Boolean))];
}
