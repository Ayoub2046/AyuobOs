import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  createTracker,
  deleteTracker,
  listTrackersAndLogs,
  restoreTrackerForMonth,
  toggleTrackerDay,
  updateTracker,
} from '../services/trackerStore.js';
import { ok, AppError } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';
import { celebrateCompletion } from '../services/motivationEngine.js';

const monthStr = z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM month format');

const createSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(180),
  item_type: z.enum(['project', 'lesson', 'habit']).default('project'),
  project_id: z.string().uuid().nullable().optional(),
  course_id: z.string().uuid().nullable().optional(),
  learning_path_id: z.string().uuid().nullable().optional(),
  color: z.string().trim().max(30).default('#22c55e'),
  assigned_days: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
  monthly_target: z.number().int().min(1).max(31).default(20),
  only_month: monthStr.nullable().optional(),
});

const updateSchema = createSchema.partial().extend({
  excluded_months: z.array(monthStr).optional(),
  active: z.boolean().optional(),
});

const toggleSchema = z.object({
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  completed: z.boolean().optional(),
});

export const trackerController = {
  async list(req: Request, res: Response) {
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    const data = await listTrackersAndLogs(req.userId, month);
    ok(res, data);
  },

  async create(req: Request, res: Response) {
    const values = parse(createSchema, req.body);
    const created = await createTracker(req.userId, values);
    ok(res, created, undefined, 201);
  },

  async update(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const values = parse(updateSchema, req.body);
    const updated = await updateTracker(id, req.userId, values);
    ok(res, updated);
  },

  async remove(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : typeof req.body?.month === 'string' && /^\d{4}-\d{2}$/.test(req.body.month)
        ? req.body.month
        : undefined;
    const result = await deleteTracker(id, req.userId, month);
    ok(res, { id, deleted: true, scope: result.scope, month: month ?? null });
  },

  async bulkDelete(req: Request, res: Response) {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    const month = typeof req.body?.month === 'string' && /^\d{4}-\d{2}$/.test(req.body.month)
      ? (req.body.month as string)
      : undefined;
    if (!ids.length) throw new AppError('Select at least one tracker to delete.', 400, 'VALIDATION_ERROR');
    let deleted = 0;
    for (const id of [...new Set(ids)].slice(0, 100)) {
      try {
        await deleteTracker(parseId(id), req.userId, month);
        deleted += 1;
      } catch {
        /* ignore missing */
      }
    }
    ok(res, { deleted, scope: month ? 'month' : 'all', month: month ?? null });
  },

  async restoreMonth(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const month = parse(z.object({ month: monthStr }), req.body).month;
    const restored = await restoreTrackerForMonth(id, req.userId, month);
    ok(res, restored);
  },

  async toggle(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const { log_date, completed } = parse(toggleSchema, req.body);
    const result = await toggleTrackerDay(id, log_date, req.userId, completed);
    if (result.completed) {
      const monthData = await listTrackersAndLogs(req.userId, log_date.slice(0, 7)).catch(() => null);
      const tracker = monthData?.trackers.find((t) => t.id === id)
        ?? monthData?.hidden_trackers.find((t) => t.id === id);
      await celebrateCompletion(req, res, {
        kind: 'habit',
        title: tracker?.title || 'Daily Habit',
        link: '/tracker',
        logDate: log_date,
      });
    }
    ok(res, result);
  },
};
