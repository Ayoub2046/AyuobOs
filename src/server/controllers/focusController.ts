import type { Request, Response } from 'express';
import { genericCrud } from './generic.js';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parseListQuery } from '../utils/query.js';
import { focusCreate, focusUpdate } from '../validators/schemas.js';

type Session = {
  id: string;
  project_id: string | null;
  session_type: string;
  duration_minutes: number;
  started_at: string;
  completed: boolean;
};

export const focusController = {
  ...genericCrud({
    table: 'focus_sessions', entity: 'focus session',
    createSchema: focusCreate, updateSchema: focusUpdate,
    list: {
      table: 'focus_sessions',
      allowedSort: ['started_at', 'created_at', 'duration_minutes'],
      defaultSort: 'started_at',
      allowedFilters: ['project_id', 'task_id', 'session_type', 'completed'],
      dateColumn: 'started_at',
    },
  }),

  /** Real daily / weekly focus totals from saved sessions. */
  async stats(req: Request, res: Response) {
    const query = parseListQuery(req, ['started_at'], 'started_at');
    const db = getAdmin();
    let builder = db.from('focus_sessions').select('id, project_id, session_type, duration_minutes, started_at, completed')
      .eq('user_id', req.userId);
    if (query.from) builder = builder.gte('started_at', query.from);
    if (query.to) builder = builder.lte('started_at', query.to);
    const { data, error } = await builder;
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

    const sessions = (data ?? []) as Session[];
    const focusOnly = sessions.filter((s) => s.session_type === 'focus' && s.completed);
    const byDay: Record<string, number> = {};
    for (const s of focusOnly) {
      const day = s.started_at.slice(0, 10);
      byDay[day] = (byDay[day] ?? 0) + s.duration_minutes;
    }
    const byWeek: Record<string, number> = {};
    for (const [day, minutes] of Object.entries(byDay)) {
      const d = new Date(`${day}T00:00:00Z`);
      const dayOfWeek = (d.getUTCDay() + 6) % 7; // Monday = 0
      d.setUTCDate(d.getUTCDate() - dayOfWeek);
      const week = d.toISOString().slice(0, 10);
      byWeek[week] = (byWeek[week] ?? 0) + minutes;
    }
    const byProject: Record<string, number> = {};
    for (const s of focusOnly) {
      if (s.project_id) byProject[s.project_id] = (byProject[s.project_id] ?? 0) + s.duration_minutes;
    }
    ok(res, {
      total_minutes: focusOnly.reduce((sum, s) => sum + s.duration_minutes, 0),
      session_count: focusOnly.length,
      break_minutes: sessions.filter((s) => s.session_type !== 'focus' && s.completed).reduce((sum, s) => sum + s.duration_minutes, 0),
      by_day: byDay,
      by_week: byWeek,
      by_project: byProject,
    });
  },
};
