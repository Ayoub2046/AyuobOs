import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { getAdmin, ensureFilesBucket } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse } from '../utils/validate.js';
import { parseListQuery } from '../utils/query.js';
import { profileUpdate, settingsUpdate, passwordChangeSchema } from '../validators/schemas.js';
import { logActivity } from '../utils/activity.js';

type UiPreferences = {
  accent_color?: string;
  density?: 'compact' | 'comfortable' | 'spacious';
  sidebar_collapsed?: boolean;
  starred_projects?: string[];
  learning_track?: 'tech' | 'health_science' | 'agricultural_science';
  login_background_url?: string | null;
  login_background_path?: string | null;
  business_logo?: string | null;
  reminder_interval_minutes?: number;
  vscode_workspace_root?: string | null;
  google_drive_client_id?: string | null;
  code_drive_bookmarks?: Array<{
    id: string;
    name: string;
    drive_url?: string;
    drive_folder_id?: string;
    vscode_path?: string;
    language?: string;
    course_id?: string | null;
    project_id?: string | null;
    updated_at?: string;
  }>;
  learning_folders?: Array<{
    id: string;
    name: string;
    description?: string;
    icon: string;
    color: string;
    path_ids: string[];
    course_ids: string[];
    note_ids?: string[];
    created_at?: string;
  }>;
  completed_python_lessons?: string[];
  rest_days_config?: {
    weekly_days: number[];
    custom_dates: string[];
    date_notes?: Record<string, string>;
    pause_reminders?: boolean;
    protect_streaks?: boolean;
  };
  active_focus_timer?: {
    status: 'idle' | 'running' | 'paused';
    preset: 'pomodoro' | 'deep_work' | 'sprint' | 'short_break' | 'long_break' | 'custom';
    mode: 'focus' | 'short_break' | 'long_break' | 'custom';
    total_seconds: number;
    paused_remaining_seconds: number;
    target_end_ms: number | null;
    started_at: string | null;
    project_id?: string | null;
    task_id?: string | null;
    label?: string | null;
    floating_hud?: boolean;
    updated_at?: number;
  } | null;
};

function formatSettingsRow(row: Record<string, unknown>) {
  const rawNotifs = (row.notification_preferences && typeof row.notification_preferences === 'object')
    ? (row.notification_preferences as Record<string, unknown>)
    : {};
  const notifBooleans: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawNotifs)) {
    if (k !== '_ui' && typeof v === 'boolean') notifBooleans[k] = v;
  }
  const fallbackUi = (rawNotifs._ui && typeof rawNotifs._ui === 'object')
    ? (rawNotifs._ui as UiPreferences)
    : {};
  const columnUi = (row.ui_preferences && typeof row.ui_preferences === 'object')
    ? (row.ui_preferences as UiPreferences)
    : {};
  const ui_preferences: UiPreferences = { ...fallbackUi, ...columnUi };

  return {
    ...row,
    notification_preferences: notifBooleans,
    ui_preferences,
  };
}

export const profileController = {
  async me(req: Request, res: Response) {
    const { data, error } = await getAdmin().from('profiles').select('*').eq('user_id', req.userId).maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) throw new AppError('Profile not found', 404, 'NOT_FOUND');
    ok(res, data);
  },

  async updateMe(req: Request, res: Response) {
    const values = parse(profileUpdate, req.body);
    const { data, error } = await getAdmin().from('profiles').update(values).eq('user_id', req.userId).select().single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    ok(res, data);
  },

  async getSettings(req: Request, res: Response) {
    const admin = getAdmin();
    let { data, error } = await admin.from('user_settings').select('*').eq('user_id', req.userId).maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) {
      const created = await admin.from('user_settings').upsert({ user_id: req.userId }, { onConflict: 'user_id' }).select('*').single();
      if (created.error) throw new AppError(created.error.message, 500, 'DATABASE_ERROR');
      data = created.data;
    }
    ok(res, formatSettingsRow(data as Record<string, unknown>));
  },

  async updateSettings(req: Request, res: Response) {
    const values = parse(settingsUpdate, req.body);
    const admin = getAdmin();

    let { data: current, error: loadErr } = await admin.from('user_settings').select('*').eq('user_id', req.userId).maybeSingle();
    if (loadErr) throw new AppError(loadErr.message, 500, 'DATABASE_ERROR');
    if (!current) {
      const created = await admin.from('user_settings').upsert({ user_id: req.userId }, { onConflict: 'user_id' }).select('*').single();
      if (created.error) throw new AppError(created.error.message, 500, 'DATABASE_ERROR');
      current = created.data;
    }

    const currentRow = current as Record<string, unknown>;
    const formatted = formatSettingsRow(currentRow);
    const hasDedicatedUiCol = Object.prototype.hasOwnProperty.call(currentRow, 'ui_preferences');

    const { ui_preferences: incomingUi, notification_preferences: incomingNotifs, ...rest } = values;
    const patch: Record<string, unknown> = { ...rest };

    const mergedNotifs: Record<string, unknown> = {
      ...formatted.notification_preferences,
      ...(incomingNotifs ?? {}),
    };
    const mergedUi: UiPreferences = {
      ...formatted.ui_preferences,
      ...(incomingUi ?? {}),
    };

    if (hasDedicatedUiCol) {
      if (incomingNotifs !== undefined) patch.notification_preferences = mergedNotifs;
      if (incomingUi !== undefined) patch.ui_preferences = mergedUi;
    } else if (incomingNotifs !== undefined || incomingUi !== undefined) {
      patch.notification_preferences = { ...mergedNotifs, _ui: mergedUi };
    }

    const { data, error } = await admin.from('user_settings').update(patch).eq('user_id', req.userId).select('*').single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    ok(res, formatSettingsRow(data as Record<string, unknown>));
  },

  async updatePassword(req: Request, res: Response) {
    const values = parse(passwordChangeSchema, req.body);
    const { error } = await getAdmin().auth.admin.updateUserById(req.userId, {
      password: values.new_password,
    });
    if (error) throw new AppError(error.message, 400, 'PASSWORD_UPDATE_FAILED');
    logActivity(req, 'update', 'password', req.userId, { title: 'Password updated' });
    ok(res, { updated: true });
  },

  async avatarUploadUrl(req: Request, res: Response) {
    await ensureFilesBucket();
    const path = `${req.userId}/avatars/${randomUUID()}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error || !data) throw new AppError(error?.message || 'Could not create signed upload URL', 500, 'STORAGE_ERROR');
    ok(res, {
      ...data,
      signedUrl: data.signedUrl,
      signedUploadUrl: data.signedUrl,
      token: data.token,
      path,
    });
  },

  /** Signed temporary URL for a private avatar stored under the owner's folder. */
  async avatarDownloadUrl(req: Request, res: Response) {
    const path = String(req.query.path ?? '');
    if (!path.startsWith(`${req.userId}/`) || path.includes('..')) {
      throw new AppError('Invalid file path', 400, 'INVALID_PATH');
    }
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUrl(path, 3600);
    if (error) throw new AppError(error.message, 500, 'STORAGE_ERROR');
    ok(res, { signedUrl: data.signedUrl });
  },

  /** Signed upload URL for a custom business logo stored under the user's private folder. */
  async businessLogoUploadUrl(req: Request, res: Response) {
    await ensureFilesBucket();
    const path = `${req.userId}/business/${randomUUID()}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error || !data) throw new AppError(error?.message || 'Could not create signed upload URL', 500, 'STORAGE_ERROR');
    ok(res, {
      ...data,
      signedUrl: data.signedUrl,
      signedUploadUrl: data.signedUrl,
      token: data.token,
      path,
    });
  },

  /** Signed temporary URL for a private business logo stored under the user's folder. */
  async businessLogoDownloadUrl(req: Request, res: Response) {
    const path = String(req.query.path ?? '');
    if (!path.startsWith(`${req.userId}/`) || path.includes('..')) {
      throw new AppError('Invalid file path', 400, 'INVALID_PATH');
    }
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUrl(path, 3600);
    if (error) throw new AppError(error.message, 500, 'STORAGE_ERROR');
    ok(res, { signedUrl: data.signedUrl });
  },

  async activity(req: Request, res: Response) {
    const query = parseListQuery(req, ['created_at'], 'created_at');
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await getAdmin()
      .from('activity_logs').select('*', { count: 'exact' })
      .eq('user_id', req.userId)
      .not('action', 'in', '(recycle_bin,ayuob_tracker_item,ayuob_tracker_log,ayuob_university_item,ayuob_university_meta,ayuob_calendar_sync,ayuob_fcm_token)')
      .order('created_at', { ascending: false })
      .range(from, from + query.pageSize - 1);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, data ?? [], {
      total: count ?? 0, page: query.page, page_size: query.pageSize,
      total_pages: Math.ceil((count ?? 0) / query.pageSize),
    });
  },

  /** Irreversible owner account deletion. Cascades all user-owned rows. */
  async deleteAccount(req: Request, res: Response) {
    const admin = getAdmin();
    const bucket = admin.storage.from('ayuob-files');

    // Best-effort removal of the owner's private files before deleting the account.
    async function removeFolder(prefix: string): Promise<void> {
      const { data } = await bucket.list(prefix, { limit: 1000 });
      for (const entry of data ?? []) {
        const path = `${prefix}/${entry.name}`;
        if (entry.id === null) await removeFolder(path);
        else await bucket.remove([path]);
      }
    }
    try { await removeFolder(req.userId); } catch (err) { console.warn('[account] file cleanup failed', err); }

    const { error } = await admin.auth.admin.deleteUser(req.userId);
    if (error) throw new AppError(error.message, 500, 'ACCOUNT_DELETION_FAILED');
    ok(res, { deleted: true });
  },
};
