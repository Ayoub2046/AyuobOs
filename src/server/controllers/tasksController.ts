import type { Request, Response } from 'express';
import { genericCrud } from './generic.js';
import { getAdmin } from '../services/supabase.js';
import { createRecord, getRecord, updateRecord } from '../services/crud.js';
import { archiveBeforeDelete } from '../services/recycleBin.js';
import { celebrateCompletion } from '../services/motivationEngine.js';
import { ok, AppError } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';
import { logActivity } from '../utils/activity.js';
import { subtaskCreate, subtaskUpdate, tagCreate, taskCreate, taskUpdate } from '../validators/schemas.js';

const crud = genericCrud({
  table: 'tasks',
  entity: 'task',
  createSchema: taskCreate,
  updateSchema: taskUpdate,
  list: {
    table: 'tasks',
    allowedSort: ['created_at', 'updated_at', 'due_date', 'title', 'status', 'priority'],
    defaultSort: 'created_at',
    searchColumns: ['title', 'description', 'category'],
    allowedFilters: ['project_id', 'status', 'priority', 'category'],
  },
  embedTags: { table: 'task_tags', column: 'task_id', field: 'tag' },
  stripFields: ['tags', 'subtasks'],
  afterUpdate: async (record, original, req) => {
    if (!Array.isArray(original.tags)) return;
    const db = getAdmin();
    const taskId = String(record.id);
    const { error: delError } = await db.from('task_tags').delete().eq('task_id', taskId).eq('user_id', req.userId);
    if (delError) throw new AppError(delError.message, 500, 'DATABASE_ERROR');
    const tags = [...new Set((original.tags as string[]).filter(Boolean))];
    if (tags.length) {
      const { error } = await db.from('task_tags').insert(tags.map((tag) => ({ user_id: req.userId, task_id: taskId, tag })));
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
  },
  afterCreate: async (record, original, req) => {
    const db = getAdmin();
    const tags = (original.tags as string[] | undefined) ?? [];
    const subtasks = (original.subtasks as { title: string }[] | undefined) ?? [];
    if (tags.length) {
      const { error } = await db.from('task_tags').insert(tags.map((tag) => ({ user_id: req.userId, task_id: record.id, tag })));
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
    if (subtasks.length) {
      const { error } = await db.from('subtasks').insert(subtasks.map((s) => ({ user_id: req.userId, task_id: record.id, title: s.title })));
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
  },
});

export const tasksController = {
  ...crud,

  async complete(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const before = await getRecord('tasks', id, req.userId).catch(() => null);
    const record = await updateRecord('tasks', id, req.userId, { status: 'Completed' });
    logActivity(req, 'complete', 'task', id, { title: record.title });
    if (String(before?.status ?? '').toLowerCase() !== 'completed') {
      await celebrateCompletion(req, res, {
        kind: 'task',
        title: String(record.title ?? 'Task'),
        link: `/tasks/${id}`,
      });
    }
    ok(res, record);
  },

  async tags(req: Request, res: Response) {
    const taskId = parseId(req.params.id);
    await getRecord('tasks', taskId, req.userId, 'id');
    const { data, error } = await getAdmin().from('task_tags').select('tag').eq('task_id', taskId).eq('user_id', req.userId);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, (data ?? []).map((d: { tag: string }) => d.tag));
  },

  async replaceTags(req: Request, res: Response) {
    const taskId = parseId(req.params.id);
    const strings = Array.isArray(req.body?.tags) ? req.body.tags.map((t: unknown) => parse(tagCreate, { tag: t }).tag) : [];
    await getRecord('tasks', taskId, req.userId, 'id');
    const db = getAdmin();
    const { error: delError } = await db.from('task_tags').delete().eq('task_id', taskId).eq('user_id', req.userId);
    if (delError) throw new AppError(delError.message, 500, 'DATABASE_ERROR');
    if (strings.length) {
      const { error } = await db.from('task_tags').insert([...new Set(strings)].map((tag) => ({ user_id: req.userId, task_id: taskId, tag })));
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
    logActivity(req, 'update', 'task', taskId, { tags: strings });
    ok(res, [...new Set(strings)]);
  },

  async subtasks(req: Request, res: Response) {
    const taskId = parseId(req.params.id);
    await getRecord('tasks', taskId, req.userId, 'id');
    const { data, error } = await getAdmin().from('subtasks').select('*').eq('task_id', taskId).eq('user_id', req.userId).order('created_at');
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    ok(res, data ?? []);
  },

  async createSubtask(req: Request, res: Response) {
    const taskId = parseId(req.params.id);
    await getRecord('tasks', taskId, req.userId, 'id');
    const values = parse(subtaskCreate, { ...req.body, task_id: taskId });
    ok(res, await createRecord('subtasks', req.userId, values), undefined, 201);
  },
};

export const subtasksController = {
  async update(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const values = parse(subtaskUpdate, req.body);
    const before = values.completed === true ? await getRecord('subtasks', id, req.userId).catch(() => null) : null;
    const updated = await updateRecord('subtasks', id, req.userId, values);
    if (values.completed === true && before?.completed !== true) {
      await celebrateCompletion(req, res, {
        kind: 'subtask',
        title: String(updated.title ?? 'Subtask'),
        link: updated.task_id ? `/tasks/${String(updated.task_id)}` : '/tasks',
      });
    }
    ok(res, updated);
  },
  async remove(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const existing = await getRecord('subtasks', id, req.userId);
    await archiveBeforeDelete('subtasks', existing, req.userId);
    const db = getAdmin();
    const { data, error } = await db.from('subtasks').delete().eq('id', id).eq('user_id', req.userId).select('id').maybeSingle();
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    if (!data) throw new AppError('Subtask not found', 404, 'NOT_FOUND');
    ok(res, { deleted: true, archived: true });
  },
};
