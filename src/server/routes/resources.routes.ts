import { Router } from 'express';
import { crudRoutes } from './crud.js';
import {
  calendarController, goalsController, learningPathsController, coursesController,
  learningSessionsController, skillsController, researchProjectsController,
  papersController, experimentsController, notesController, clientsController,
  transactionsController, achievementsController,
} from '../controllers/resources.js';
import { focusController } from '../controllers/focusController.js';
import { calendarSyncController } from '../controllers/calendarSyncController.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { syncAchievements } from '../controllers/achievementsSyncController.js';

export const calendarRouter = Router();
calendarRouter.get('/sync/config', asyncHandler(calendarSyncController.getConfig));
calendarRouter.patch('/sync/config', asyncHandler(calendarSyncController.updateConfig));
calendarRouter.post('/sync/regenerate', asyncHandler(calendarSyncController.regenerateToken));
calendarRouter.use(crudRoutes(calendarController));
export const goalsRouter = crudRoutes(goalsController);
export const learningPathsRouter = crudRoutes(learningPathsController);
export const coursesRouter = crudRoutes(coursesController);
export const learningSessionsRouter = crudRoutes(learningSessionsController);
export const skillsRouter = crudRoutes(skillsController);
export const researchProjectsRouter = crudRoutes(researchProjectsController);
export const papersRouter = crudRoutes(papersController);
export const experimentsRouter = crudRoutes(experimentsController);
export const notesRouter = crudRoutes(notesController);
export const clientsRouter = crudRoutes(clientsController);
export const transactionsRouter = crudRoutes(transactionsController);

export const focusRouter = Router();
focusRouter.get('/stats', asyncHandler(focusController.stats));
focusRouter.use(crudRoutes(focusController));

export const achievementsRouter = crudRoutes(achievementsController);
achievementsRouter.post('/sync', asyncHandler(syncAchievements));
