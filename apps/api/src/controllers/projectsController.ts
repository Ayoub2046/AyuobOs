import type { Request, Response } from 'express';
import { genericCrud } from './generic.js';
import { updateRecord } from '../services/crud.js';
import { ok } from '../utils/response.js';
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
    ok(res, record);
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
