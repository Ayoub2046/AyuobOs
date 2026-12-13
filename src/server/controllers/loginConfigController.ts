import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { getAdmin, ensureFilesBucket } from '../services/supabase.js';
import { isSupabaseConfigured } from '../config/env.js';
import { ok, AppError } from '../utils/response.js';
import { parse } from '../utils/validate.js';
import { loginBackgroundUpdate } from '../validators/schemas.js';

type UiPrefs = Record<string, unknown> & {
  login_background_url?: string | null;
  login_background_path?: string | null;
};

function readUiPrefs(row: Record<string, unknown> | null): UiPrefs {
  if (!row) return {};
  const rawNotifs = (row.notification_preferences && typeof row.notification_preferences === 'object')
    ? (row.notification_preferences as Record<string, unknown>)
    : {};
  const fallbackUi = (rawNotifs._ui && typeof rawNotifs._ui === 'object')
    ? (rawNotifs._ui as UiPrefs)
    : {};
  const colUi = (row.ui_preferences && typeof row.ui_preferences === 'object')
    ? (row.ui_preferences as UiPrefs)
    : {};
  return { ...fallbackUi, ...colUi };
}

async function resolvePublicBackground(ownerUserId: string, ui: UiPrefs): Promise<{
  background_url: string | null;
  is_custom: boolean;
  source: 'upload' | 'url' | 'default';
}> {
  const storagePath = typeof ui.login_background_path === 'string' && ui.login_background_path.trim()
    ? ui.login_background_path.trim()
    : null;

  if (storagePath && storagePath.startsWith(`${ownerUserId}/`) && !storagePath.includes('..')) {
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUrl(storagePath, 3600);
    if (!error && data?.signedUrl) {
      return { background_url: data.signedUrl, is_custom: true, source: 'upload' };
    }
  }

  const externalUrl = typeof ui.login_background_url === 'string' && ui.login_background_url.trim()
    ? ui.login_background_url.trim()
    : null;
  if (externalUrl) {
    return { background_url: externalUrl, is_custom: true, source: 'url' };
  }

  return { background_url: null, is_custom: false, source: 'default' };
}

async function persistOwnerLoginBackground(
  ownerUserId: string,
  nextValues: { login_background_url: string | null; login_background_path: string | null },
) {
  const admin = getAdmin();
  let { data: current, error: loadErr } = await admin
    .from('user_settings')
    .select('*')
    .eq('user_id', ownerUserId)
    .maybeSingle();
  if (loadErr) throw new AppError(loadErr.message, 500, 'DATABASE_ERROR');
  if (!current) {
    const created = await admin
      .from('user_settings')
      .upsert({ user_id: ownerUserId }, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (created.error) throw new AppError(created.error.message, 500, 'DATABASE_ERROR');
    current = created.data;
  }

  const row = current as Record<string, unknown>;
  const existingUi = readUiPrefs(row);
  const oldPath = typeof existingUi.login_background_path === 'string' ? existingUi.login_background_path : null;

  const mergedUi: UiPrefs = {
    ...existingUi,
    login_background_url: nextValues.login_background_url,
    login_background_path: nextValues.login_background_path,
  };

  const hasDedicatedUiCol = Object.prototype.hasOwnProperty.call(row, 'ui_preferences');
  const patch: Record<string, unknown> = {};
  if (hasDedicatedUiCol) {
    patch.ui_preferences = mergedUi;
  } else {
    const rawNotifs = (row.notification_preferences && typeof row.notification_preferences === 'object')
      ? (row.notification_preferences as Record<string, unknown>)
      : {};
    patch.notification_preferences = { ...rawNotifs, _ui: mergedUi };
  }

  const { error: updateErr } = await admin
    .from('user_settings')
    .update(patch)
    .eq('user_id', ownerUserId);
  if (updateErr) throw new AppError(updateErr.message, 400, 'DATABASE_ERROR');

  // Best-effort cleanup of replaced uploaded branding file
  if (oldPath && oldPath !== nextValues.login_background_path && oldPath.startsWith(`${ownerUserId}/branding/`)) {
    try {
      await admin.storage.from('ayuob-files').remove([oldPath]);
    } catch {
      // Ignore storage cleanup errors
    }
  }

  return resolvePublicBackground(ownerUserId, mergedUi);
}

export const loginConfigController = {
  /** Public (unauthenticated) read-only login background configuration. */
  async getPublic(_req: Request, res: Response) {
    if (!isSupabaseConfigured) {
      ok(res, { background_url: null, is_custom: false, source: 'default' });
      return;
    }
    const admin = getAdmin();
    const { data: owner, error: ownerErr } = await admin
      .from('profiles')
      .select('user_id')
      .eq('is_owner', true)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (ownerErr || !owner?.user_id) {
      ok(res, { background_url: null, is_custom: false, source: 'default' });
      return;
    }

    const { data: settingsRow } = await admin
      .from('user_settings')
      .select('*')
      .eq('user_id', owner.user_id)
      .maybeSingle();

    const ui = readUiPrefs((settingsRow as Record<string, unknown> | null) ?? null);
    const resolved = await resolvePublicBackground(String(owner.user_id), ui);
    ok(res, resolved);
  },

  /** Super Admin: create signed upload URL in Supabase Storage for a custom login background. */
  async uploadUrl(req: Request, res: Response) {
    await ensureFilesBucket();
    const path = `${req.userId}/branding/login-bg-${randomUUID()}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error || !data) throw new AppError(error?.message || 'Could not create signed upload URL', 500, 'STORAGE_ERROR');
    ok(res, { ...data, signedUrl: data.signedUrl, signedUploadUrl: data.signedUrl, token: data.token, path });
  },

  /** Super Admin: persist a custom login background (uploaded file path or external URL). */
  async update(req: Request, res: Response) {
    const values = parse(loginBackgroundUpdate, req.body);

    const storagePath = values.storage_path?.trim() || null;
    const url = values.url?.trim() || null;

    if (storagePath) {
      if (!storagePath.startsWith(`${req.userId}/branding/`) || storagePath.includes('..')) {
        throw new AppError('Invalid background storage path', 400, 'INVALID_PATH');
      }
      const resolved = await persistOwnerLoginBackground(req.userId, {
        login_background_path: storagePath,
        login_background_url: null,
      });
      ok(res, resolved);
      return;
    }

    const resolved = await persistOwnerLoginBackground(req.userId, {
      login_background_path: null,
      login_background_url: url,
    });
    ok(res, resolved);
  },

  /** Super Admin: reset login background back to default AYUOB OS artwork. */
  async reset(req: Request, res: Response) {
    const resolved = await persistOwnerLoginBackground(req.userId, {
      login_background_path: null,
      login_background_url: null,
    });
    ok(res, resolved);
  },
};
