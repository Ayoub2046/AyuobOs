import { Router } from 'express';
import { trackerController } from '../controllers/trackerController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const trackerRouter = Router();

trackerRouter.get('/', asyncHandler(trackerController.list));
trackerRouter.post('/', asyncHandler(trackerController.create));
trackerRouter.post('/bulk-delete', asyncHandler(trackerController.bulkDelete));
trackerRouter.patch('/:id', asyncHandler(trackerController.update));
trackerRouter.delete('/:id', asyncHandler(trackerController.remove));
trackerRouter.post('/:id/restore-month', asyncHandler(trackerController.restoreMonth));
trackerRouter.post('/:id/toggle', asyncHandler(trackerController.toggle));
