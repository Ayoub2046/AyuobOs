import type { Request, Response } from 'express';
import { z } from 'zod';
import { getAdmin } from '../services/supabase.js';
import { AppError, ok } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';
import { logActivity } from '../utils/activity.js';

const learningTrackEnum = z.enum(['tech', 'health_science', 'agricultural_science']);

const createUserSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(200),
  email: z.string().trim().email('Valid email address is required').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  professional_identity: z.string().trim().max(200).optional(),
  location: z.string().trim().max(200).optional(),
  learning_track: learningTrackEnum.optional(),
});

const updateUserSchema = z.object({
  full_name: z.string().trim().min(1).max(200).optional(),
  professional_identity: z.string().trim().max(200).optional(),
  location: z.string().trim().max(200).nullable().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
  active: z.boolean().optional(),
  learning_track: learningTrackEnum.optional(),
});

interface ProfileRow {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  professional_identity: string;
  location: string | null;
  is_owner: boolean;
  created_at: string;
}

export const adminUsersController = {
  /** Lists user accounts with lightweight stats (never mixes or exposes personal content). */
  async list(_req: Request, res: Response) {
    const admin = getAdmin();
    const [profilesRes, authListRes, tasksRes, projectsRes, settingsRes] = await Promise.all([
      admin.from('profiles').select('id, user_id, full_name, email, professional_identity, location, is_owner, created_at').order('created_at', { ascending: true }),
      admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
      admin.from('tasks').select('user_id'),
      admin.from('projects').select('user_id'),
      admin.from('user_settings').select('user_id, ui_preferences'),
    ]);

    if (profilesRes.error) throw new AppError(profilesRes.error.message, 500, 'DATABASE_ERROR');
    if (authListRes.error) throw new AppError(authListRes.error.message, 500, 'AUTH_ERROR');

    const authById = new Map((authListRes.data?.users ?? []).map((u) => [u.id, u]));
    const trackById = new Map<string, string>();
    for (const row of (settingsRes.data ?? []) as Array<{ user_id: string; ui_preferences?: Record<string, unknown> | null }>) {
      const t = row.ui_preferences?.learning_track;
      if (typeof t === 'string') trackById.set(row.user_id, t);
    }
    const taskCounts = new Map<string, number>();
    for (const row of (tasksRes.data ?? []) as { user_id: string }[]) {
      taskCounts.set(row.user_id, (taskCounts.get(row.user_id) ?? 0) + 1);
    }
    const projectCounts = new Map<string, number>();
    for (const row of (projectsRes.data ?? []) as { user_id: string }[]) {
      projectCounts.set(row.user_id, (projectCounts.get(row.user_id) ?? 0) + 1);
    }

    const users = ((profilesRes.data ?? []) as ProfileRow[]).map((p) => {
      const authUser = authById.get(p.user_id) as { last_sign_in_at?: string | null; banned_until?: string | null; email?: string | null } | undefined;
      const banned = Boolean(authUser?.banned_until && Date.parse(authUser.banned_until) > Date.now());
      return {
        user_id: p.user_id,
        full_name: p.full_name,
        email: p.email ?? authUser?.email ?? '',
        professional_identity: p.professional_identity || (p.is_owner ? 'Super Admin' : 'Personal Workspace'),
        location: p.location,
        is_owner: p.is_owner,
        active: !banned,
        learning_track: trackById.get(p.user_id) ?? 'tech',
        created_at: p.created_at,
        last_sign_in_at: authUser?.last_sign_in_at ?? null,
        tasks_count: taskCounts.get(p.user_id) ?? 0,
        projects_count: projectCounts.get(p.user_id) ?? 0,
      };
    });

    ok(res, users);
  },

  /** Super Admin creates an isolated friend/member account ready for immediate login. */
  async create(req: Request, res: Response) {
    const input = parse(createUserSchema, req.body);
    const admin = getAdmin();

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: input.email.toLowerCase(),
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });
    if (createErr || !created.user) {
      throw new AppError(createErr?.message ?? 'Could not create user account', 400, 'USER_CREATE_FAILED');
    }

    const newUserId = created.user.id;
    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .upsert(
        {
          user_id: newUserId,
          email: input.email.toLowerCase(),
          full_name: input.full_name,
          professional_identity: input.professional_identity || 'Personal Workspace',
          company: '',
          academic_institution: '',
          location: input.location || null,
          is_owner: false,
        },
        { onConflict: 'user_id' },
      )
      .select('user_id, full_name, email, professional_identity, location, is_owner, created_at')
      .single();

    if (profErr) {
      await admin.auth.admin.deleteUser(newUserId).catch(() => undefined);
      throw new AppError(profErr.message, 500, 'PROFILE_CREATE_FAILED');
    }

    const initialTrack = input.learning_track ?? 'tech';
    await admin.from('user_settings').upsert(
      { user_id: newUserId, ui_preferences: { learning_track: initialTrack } },
      { onConflict: 'user_id' },
    );
    logActivity(req, 'create', 'user', newUserId, { title: `${input.full_name} (${input.email.toLowerCase()})` });

    ok(
      res,
      {
        ...profile,
        active: true,
        learning_track: initialTrack,
        last_sign_in_at: null,
        tasks_count: 0,
        projects_count: 0,
      },
      undefined,
      201,
    );
  },

  /** Super Admin updates friend name, password, or active/suspended status. */
  async update(req: Request, res: Response) {
    const targetId = parseId(req.params.id);
    const input = parse(updateUserSchema, req.body);
    const admin = getAdmin();

    const { data: targetProfile, error: lookupErr } = await admin
      .from('profiles')
      .select('user_id, is_owner, full_name')
      .eq('user_id', targetId)
      .maybeSingle();
    if (lookupErr) throw new AppError(lookupErr.message, 500, 'DATABASE_ERROR');
    if (!targetProfile) throw new AppError('User not found', 404, 'NOT_FOUND');

    if (input.active === false && (targetId === req.userId || targetProfile.is_owner)) {
      throw new AppError('Cannot suspend a Super Admin account', 400, 'CANNOT_SUSPEND_OWNER');
    }

    const authPatch: Record<string, unknown> = {};
    if (input.password) authPatch.password = input.password;
    if (typeof input.active === 'boolean') authPatch.ban_duration = input.active ? 'none' : '876000h';
    if (input.full_name) authPatch.user_metadata = { full_name: input.full_name };

    if (Object.keys(authPatch).length > 0) {
      const { error: authErr } = await admin.auth.admin.updateUserById(targetId, authPatch);
      if (authErr) throw new AppError(authErr.message, 400, 'AUTH_UPDATE_FAILED');
    }

    const profilePatch: Record<string, unknown> = {};
    if (input.full_name !== undefined) profilePatch.full_name = input.full_name;
    if (input.professional_identity !== undefined) profilePatch.professional_identity = input.professional_identity;
    if (input.location !== undefined) profilePatch.location = input.location;

    if (Object.keys(profilePatch).length > 0) {
      const { error: profErr } = await admin.from('profiles').update(profilePatch).eq('user_id', targetId);
      if (profErr) throw new AppError(profErr.message, 400, 'DATABASE_ERROR');
    }

    if (input.learning_track !== undefined) {
      const { data: existingSettings } = await admin
        .from('user_settings')
        .select('ui_preferences')
        .eq('user_id', targetId)
        .maybeSingle();
      const mergedUi = {
        ...((existingSettings?.ui_preferences as Record<string, unknown> | null) ?? {}),
        learning_track: input.learning_track,
      };
      const { error: setErr } = await admin
        .from('user_settings')
        .upsert({ user_id: targetId, ui_preferences: mergedUi }, { onConflict: 'user_id' });
      if (setErr) throw new AppError(setErr.message, 400, 'DATABASE_ERROR');
    }

    logActivity(req, 'update', 'user', targetId, { title: input.full_name ?? targetProfile.full_name });
    ok(res, { user_id: targetId, updated: true });
  },

  /** Super Admin deletes a non-owner friend account and cascades only their isolated data. */
  async remove(req: Request, res: Response) {
    const targetId = parseId(req.params.id);
    if (targetId === req.userId) {
      throw new AppError('You cannot delete your own Super Admin account from user management', 400, 'CANNOT_DELETE_SELF');
    }

    const admin = getAdmin();
    const { data: targetProfile, error: lookupErr } = await admin
      .from('profiles')
      .select('user_id, is_owner, full_name')
      .eq('user_id', targetId)
      .maybeSingle();
    if (lookupErr) throw new AppError(lookupErr.message, 500, 'DATABASE_ERROR');
    if (!targetProfile) throw new AppError('User not found', 404, 'NOT_FOUND');
    if (targetProfile.is_owner) {
      throw new AppError('Cannot delete another Super Admin account', 400, 'CANNOT_DELETE_OWNER');
    }

    // Best-effort cleanup of this user's private storage folder only
    const bucket = admin.storage.from('ayuob-files');
    async function removeFolder(prefix: string): Promise<void> {
      const { data } = await bucket.list(prefix, { limit: 1000 });
      for (const entry of data ?? []) {
        const path = `${prefix}/${entry.name}`;
        if (entry.id === null) await removeFolder(path);
        else await bucket.remove([path]);
      }
    }
    try { await removeFolder(targetId); } catch { /* non-fatal */ }

    const { error: delErr } = await admin.auth.admin.deleteUser(targetId);
    if (delErr) throw new AppError(delErr.message, 500, 'USER_DELETE_FAILED');

    logActivity(req, 'delete', 'user', targetId, { title: targetProfile.full_name });
    ok(res, { user_id: targetId, deleted: true });
  },
};
