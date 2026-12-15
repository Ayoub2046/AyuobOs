import { Router } from 'express';
import { notificationsController } from '../controllers/notificationsController.js';
import { analyticsController } from '../controllers/analyticsController.js';
import { reportsController } from '../controllers/reportsController.js';
import { githubController } from '../controllers/githubController.js';
import { search } from '../controllers/searchController.js';
import { profileController } from '../controllers/profileController.js';
import { logActivity } from '../utils/activity.js';
import { parse } from '../utils/validate.js';
import { activityCreate } from '../validators/schemas.js';
import { ok } from '../utils/response.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { crudRoutes } from './crud.js';

export const notificationsRouter = Router();
notificationsRouter.get('/unread-count', asyncHandler(notificationsController.unreadCount));
notificationsRouter.post('/read-all', asyncHandler(notificationsController.readAll));
notificationsRouter.post('/sync', asyncHandler(notificationsController.sync));
notificationsRouter.get('/missing-today', asyncHandler(notificationsController.missingToday));
notificationsRouter.post('/remind-now', asyncHandler(notificationsController.remindNow));
notificationsRouter.get('/push/status', asyncHandler(notificationsController.pushStatus));
notificationsRouter.post('/push/register', asyncHandler(notificationsController.registerPush));
notificationsRouter.delete('/push/register', asyncHandler(notificationsController.unregisterPush));
notificationsRouter.post('/push/test', asyncHandler(notificationsController.testPush));
notificationsRouter.use(crudRoutes(notificationsController));
notificationsRouter.patch('/:id/read', asyncHandler(notificationsController.update));

export const analyticsRouter = Router();
analyticsRouter.get('/summary', asyncHandler(analyticsController.summary));
analyticsRouter.get('/productivity', asyncHandler(analyticsController.productivity));
analyticsRouter.get('/projects', asyncHandler(analyticsController.projects));
analyticsRouter.get('/tasks', asyncHandler(analyticsController.tasks));
analyticsRouter.get('/learning', asyncHandler(analyticsController.learning));
analyticsRouter.get('/focus', asyncHandler(analyticsController.focus));
analyticsRouter.get('/goals', asyncHandler(analyticsController.goals));

export const reportsRouter = Router();
reportsRouter.get('/history', asyncHandler(reportsController.history));
reportsRouter.post('/history', asyncHandler(reportsController.recordExport));
reportsRouter.get('/:type', asyncHandler(reportsController.generate));

export const searchRouter = Router();
searchRouter.get('/', asyncHandler(search));

export const githubRouter = Router();
githubRouter.get('/repos', asyncHandler(githubController.repos));
githubRouter.get('/repo/:owner/:repo', asyncHandler(githubController.repo));
githubRouter.get('/repo/:owner/:repo/commits', asyncHandler(githubController.commits));

export const activityRouter = Router();
activityRouter.get('/', asyncHandler(profileController.activity));
activityRouter.post('/', asyncHandler(async (req, res) => {
  const values = parse(activityCreate, req.body);
  logActivity(req, values.action, values.entity_type, values.entity_id ?? null, values.metadata);
  ok(res, { logged: true }, undefined, 201);
}));
