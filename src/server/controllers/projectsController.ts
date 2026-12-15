import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { genericCrud } from './generic.js';
import { updateRecord } from '../services/crud.js';
import { celebrateCompletion } from '../services/motivationEngine.js';
import { getAdmin, ensureFilesBucket } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';
import { logActivity } from '../utils/activity.js';
import {
  projectCreate, projectUpdate, milestoneCreate, milestoneUpdate,
  goalMilestoneCreate, goalMilestoneUpdate, manualProgress,
} from '../validators/schemas.js';

export const projectsController = {
  ...genericCrud({
    table: 'projects',
    entity: 'project',
    createSchema: projectCreate,
    updateSchema: projectUpdate,
    list: {
      table: 'projects',
      allowedSort: ['created_at', 'updated_at', 'name', 'deadline', 'progress', 'status', 'priority'],
      defaultSort: 'updated_at',
      searchColumns: ['name', 'description', 'category'],
      allowedFilters: ['status', 'priority', 'category', 'progress_mode'],
    },
  }),

  /** Manual progress is authoritative; switching to manual stops auto recalc. */
  async setManualProgress(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const { progress } = parse(manualProgress, req.body);
    const record = await updateRecord('projects', id, req.userId, { progress, progress_mode: 'manual' });
    logActivity(req, 'update', 'project', id, { progress, progress_mode: 'manual' });
    if (progress >= 100) {
      await celebrateCompletion(req, res, {
        kind: 'project',
        title: String(record.name ?? 'Project'),
        link: `/projects/${id}`,
      });
    }
    ok(res, record);
  },

  /** Signed upload URL for a project logo in the private user storage prefix. */
  async logoUploadUrl(req: Request, res: Response) {
    await ensureFilesBucket();
    const path = `${req.userId}/projects/${randomUUID()}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error || !data) throw new AppError(error?.message || 'Could not create upload URL', 500, 'STORAGE_ERROR');
    ok(res, { ...data, signedUrl: data.signedUrl, signedUploadUrl: data.signedUrl, token: data.token, path });
  },

  /** Signed temporary download URL for a private project logo. */
  async logoDownloadUrl(req: Request, res: Response) {
    const path = String(req.query.path ?? '');
    if (!path.startsWith(`${req.userId}/`) || path.includes('..')) {
      throw new AppError('Invalid file path', 400, 'INVALID_PATH');
    }
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUrl(path, 3600);
    if (error || !data) throw new AppError(error?.message || 'Could not sign file URL', 500, 'STORAGE_ERROR');
    ok(res, { signedUrl: data.signedUrl });
  },
};

export const milestonesController = genericCrud({
  table: 'project_milestones',
  entity: 'project milestone',
  createSchema: milestoneCreate,
  updateSchema: milestoneUpdate,
  list: {
    table: 'project_milestones',
    allowedSort: ['created_at', 'due_date', 'title'],
    defaultSort: 'due_date',
    allowedFilters: ['project_id', 'completed'],
  },
});

export const goalMilestonesController = genericCrud({
  table: 'goal_milestones',
  entity: 'goal milestone',
  createSchema: goalMilestoneCreate,
  updateSchema: goalMilestoneUpdate,
  list: {
    table: 'goal_milestones',
    allowedSort: ['created_at', 'due_date'],
    defaultSort: 'due_date',
    allowedFilters: ['goal_id', 'completed'],
  },
});
