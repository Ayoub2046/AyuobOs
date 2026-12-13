import { Router } from 'express';
import { tasksController, subtasksController } from '../controllers/tasksController.js';
import { crudRoutes } from './crud.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const tasksRouter = crudRoutes(tasksController);
tasksRouter.patch('/:id/complete', asyncHandler(tasksController.complete));
tasksRouter.get('/:id/tags', asyncHandler(tasksController.tags));
tasksRouter.put('/:id/tags', asyncHandler(tasksController.replaceTags));
tasksRouter.get('/:id/subtasks', asyncHandler(tasksController.subtasks));
tasksRouter.post('/:id/subtasks', asyncHandler(tasksController.createSubtask));

export const subtasksRouter = Router();
subtasksRouter.patch('/:id', asyncHandler(subtasksController.update));
subtasksRouter.delete('/:id', asyncHandler(subtasksController.remove));
