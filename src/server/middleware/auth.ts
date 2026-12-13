import type { NextFunction, Request, Response } from 'express';
import { getAdmin, getAuthVerifier } from '../services/supabase.js';
import { AppError } from '../utils/response.js';

/**
 * Verifies the Supabase JWT and resolves the caller's isolated profile.
 * Every user (Super Admin or friend/member) only accesses rows scoped to req.userId.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');

    let userId: string;
    let email: string | null = null;
    let fullNameFromMeta: string | null = null;
    try {
      const { data, error } = await getAuthVerifier().auth.getUser(token);
      if (error || !data.user) {
        const errStatus = (error as { status?: number } | null)?.status;
        if (errStatus && errStatus >= 500) {
          throw new AppError('Authentication service temporarily unavailable. Please retry.', 503, 'AUTH_SERVICE_UNAVAILABLE');
        }
        throw new AppError('Invalid or expired session', 401, 'INVALID_TOKEN');
      }
      const bannedUntil = (data.user as { banned_until?: string | null }).banned_until;
      if (bannedUntil && Date.parse(bannedUntil) > Date.now()) {
        throw new AppError('This account has been suspended by the administrator.', 403, 'ACCOUNT_DISABLED');
      }
      userId = data.user.id;
      email = data.user.email ?? null;
      const metaName = data.user.user_metadata?.full_name;
      fullNameFromMeta = typeof metaName === 'string' && metaName.trim() ? metaName.trim() : null;
    } catch (err) {
      if (err instanceof AppError) throw err;
      const status = (err as { status?: number } | null)?.status;
      const code = (err as { code?: string } | null)?.code;
      if (code === 'CONFIG_ERROR' || (status && status >= 500)) {
        throw new AppError(err instanceof Error ? err.message : 'Server configuration error', status || 503, code || 'SERVER_ERROR');
      }
      throw new AppError('Invalid or expired session', 401, 'INVALID_TOKEN');
    }

    const admin = getAdmin();
    let { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('is_owner')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError) throw new AppError(profileError.message, 500, 'DATABASE_ERROR');

    // Auto-bootstrap profile/settings if an authenticated user lacks one yet (always non-owner).
    if (!profile) {
      const fallbackName = fullNameFromMeta || (email ? email.split('@')[0] : 'AYUOB OS User');
      const { data: created, error: createErr } = await admin
        .from('profiles')
        .upsert(
          { user_id: userId, email, full_name: fallbackName, professional_identity: 'Personal Workspace', is_owner: false },
          { onConflict: 'user_id' },
        )
        .select('is_owner')
        .single();
      if (createErr) throw new AppError(createErr.message, 500, 'DATABASE_ERROR');
      await admin.from('user_settings').upsert({ user_id: userId }, { onConflict: 'user_id' });
      profile = created;
    }

    req.userId = userId;
    req.userEmail = email;
    req.userToken = token;
    req.isOwner = Boolean(profile.is_owner);
    next();
  } catch (err) {
    next(err);
  }
}

/** Restricts Super Admin management endpoints exclusively to is_owner = true. */
export function requireOwner(req: Request, _res: Response, next: NextFunction): void {
  if (!req.isOwner) {
    next(new AppError('Super admin access required', 403, 'OWNER_ONLY'));
    return;
  }
  next();
}
