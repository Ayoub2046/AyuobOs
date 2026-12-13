import type { Request } from 'express';
import { getAdmin } from '../services/supabase.js';

/** Best-effort activity logging — never blocks the primary operation. */
export function logActivity(req: Request, action: string, entityType: string, entityId?: string | null, metadata: Record<string, unknown> = {}): void {
  void getAdmin().from('activity_logs').insert({
    user_id: req.userId,
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    metadata,
  }).then(({ error }) => { if (error) console.warn('[activity]', error.message); });
}
