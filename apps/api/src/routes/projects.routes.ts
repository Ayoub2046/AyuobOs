import { Router } from 'express';
import { projectsController, milestonesController, goalMilestonesController } from '../controllers/projectsController.js';
import { crudRoutes } from './crud.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const projectsRouter = crudRoutes(projectsController);
projectsRouter.patch('/:id/progress', asyncHandler(projectsController.setManualProgress));

export const milestonesRouter = crudRoutes(milestonesController);
export const goalMilestonesRouter = crudRoutes(goalMilestonesController);
