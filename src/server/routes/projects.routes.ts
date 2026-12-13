import { Router } from 'express';
import { projectsController, milestonesController, goalMilestonesController } from '../controllers/projectsController.js';
import { crudRoutes } from './crud.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const projectsRouter = Router();
projectsRouter.post('/logo-upload-url', asyncHandler(projectsController.logoUploadUrl));
projectsRouter.get('/logo-url', asyncHandler(projectsController.logoDownloadUrl));
projectsRouter.use(crudRoutes(projectsController));
projectsRouter.patch('/:id/progress', asyncHandler(projectsController.setManualProgress));

export const milestonesRouter = crudRoutes(milestonesController);
export const goalMilestonesRouter = crudRoutes(goalMilestonesController);
