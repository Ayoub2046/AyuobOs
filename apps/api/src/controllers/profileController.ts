import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse } from '../utils/validate.js';
import { parseListQuery } from '../utils/query.js';
import { profileUpdate, settingsUpdate } from '../validators/schemas.js';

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
    const { data, error } = await getAdmin().from('user_settings').select('*').eq('user_id', req.userId).maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) throw new AppError('Settings not found', 404, 'NOT_FOUND');
    ok(res, data);
  },

  async updateSettings(req: Request, res: Response) {
    const values = parse(settingsUpdate, req.body);
    const { data, error } = await getAdmin().from('user_settings').update(values).eq('user_id', req.userId).select().single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    ok(res, data);
  },

  async avatarUploadUrl(req: Request, res: Response) {
    const path = `${req.userId}/avatars/${randomUUID()}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error) throw new AppError(error.message, 500, 'STORAGE_ERROR');
    ok(res, { ...data, path });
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

  async activity(req: Request, res: Response) {
    const query = parseListQuery(req, ['created_at'], 'created_at');
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await getAdmin()
      .from('activity_logs').select('*', { count: 'exact' })
      .eq('user_id', req.userId)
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
