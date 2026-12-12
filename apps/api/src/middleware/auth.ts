import type { NextFunction, Request, Response } from 'express';
import { getAdmin, getAuthVerifier } from '../services/supabase.js';
import { AppError } from '../utils/response.js';

/** Strong auth: verify JWT with Supabase, then require the owner profile. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');

    let userId: string;
    let email: string | null = null;
    try {
      const { data, error } = await getAuthVerifier().auth.getUser(token);
      if (error || !data.user) throw new Error('invalid token');
      userId = data.user.id;
      email = data.user.email ?? null;
    } catch {
      throw new AppError('Invalid or expired session', 401, 'INVALID_TOKEN');
    }

    // Only the verified owner may use this private workspace.
    const { data: profile, error: profileError } = await getAdmin()
      .from('profiles')
      .select('is_owner')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileError) throw new AppError(profileError.message, 500, 'DATABASE_ERROR');
    if (!profile?.is_owner) throw new AppError('This workspace is restricted to the owner account', 403, 'OWNER_ONLY');

    req.userId = userId;
    req.userEmail = email;
    req.userToken = token;
    next();
  } catch (err) {
    next(err);
  }
}
