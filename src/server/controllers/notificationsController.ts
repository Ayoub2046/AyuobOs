import type { Request, Response } from 'express';
import { genericCrud } from './generic.js';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse } from '../utils/validate.js';
import { notificationCreate, notificationUpdate } from '../validators/schemas.js';

type Row = { id: string; title?: string; name?: string; due_date?: string | null; deadline?: string | null; target_date?: string | null; completed?: boolean; status?: string; project_id?: string | null };

const base = genericCrud({
  table: 'notifications', entity: 'notification',
  createSchema: notificationCreate, updateSchema: notificationUpdate,
  list: {
    table: 'notifications',
    allowedSort: ['created_at'],
    defaultSort: 'created_at',
    allowedFilters: ['type', 'read'],
    searchColumns: ['title', 'message'],
    dateColumn: 'created_at',
  },
});

export const notificationsController = {
  ...base,

  async unreadCount(req: Request, res: Response) {
    const { count, error } = await getAdmin().from('notifications').select('id', { count: 'exact', head: true })
      .eq('user_id', req.userId).eq('read', false);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, { count: count ?? 0 });
  },

  async readAll(req: Request, res: Response) {
    const { error } = await getAdmin().from('notifications').update({ read: true }).eq('user_id', req.userId).eq('read', false);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, { updated: true });
  },

  /** Generates reminders strictly from real database records; de-duplicated by link. */
  async sync(req: Request, res: Response) {
    const db = getAdmin();
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const plus = (days: number) => { const d = new Date(today); d.setDate(d.getDate() + days); return iso(d); };

    const { data: existing, error: existingError } = await db.from('notifications').select('link').eq('user_id', req.userId);
    if (existingError) throw new AppError(existingError.message, 500, 'DATABASE_ERROR');
    const links = new Set((existing ?? []).map((n: { link: string | null }) => n.link).filter(Boolean));

    const candidates: { type: string; title: string; message: string; link: string }[] = [];

    const [overdueTasks, soonTasks, deadlines, milestones, goals] = await Promise.all([
      db.from('tasks').select('id,title,due_date').eq('user_id', req.userId).lt('due_date', iso(today)).in('status', ['To Do', 'In Progress', 'Review']),
      db.from('tasks').select('id,title,due_date').eq('user_id', req.userId).gte('due_date', iso(today)).lte('due_date', plus(3)).in('status', ['To Do', 'In Progress', 'Review']),
      db.from('projects').select('id,name,deadline').eq('user_id', req.userId).gte('deadline', iso(today)).lte('deadline', plus(7)),
      db.from('project_milestones').select('id,title,due_date').eq('user_id', req.userId).eq('completed', false).gte('due_date', iso(today)).lte('due_date', plus(7)),
      db.from('goals').select('id,title,target_date').eq('user_id', req.userId).neq('status', 'Completed').gte('target_date', iso(today)).lte('target_date', plus(7)),
    ]);

    for (const row of (overdueTasks.data ?? []) as Row[]) candidates.push({ type: 'overdue', title: `Overdue task: ${row.title}`, message: `Was due ${row.due_date}`, link: `/tasks/${row.id}` });
    for (const row of (soonTasks.data ?? []) as Row[]) candidates.push({ type: 'task_reminder', title: `Task due soon: ${row.title}`, message: `Due ${row.due_date}`, link: `/tasks/${row.id}` });
    for (const row of (deadlines.data ?? []) as Row[]) candidates.push({ type: 'upcoming_deadline', title: `Project deadline: ${row.name ?? row.title ?? 'Project'}`, message: `Due ${row.deadline}`, link: `/projects/${row.id}` });
    for (const row of (milestones.data ?? []) as Row[]) candidates.push({ type: 'project_milestone', title: `Milestone upcoming: ${row.title}`, message: `Due ${row.due_date}`, link: `/projects` });
    for (const row of (goals.data ?? []) as Row[]) candidates.push({ type: 'goal_reminder', title: `Goal target approaching: ${row.title}`, message: `Target ${row.target_date}`, link: '/goals' });

    const toInsert = candidates.filter((c) => !links.has(c.link)).map((c) => ({ ...c, user_id: req.userId, message: c.message, read: false }));
    let created = 0;
    if (toInsert.length) {
      const { error, data } = await db.from('notifications').insert(toInsert).select('id');
      if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
      created = data?.length ?? 0;
    }
    ok(res, { created });
  },
};
