import { Router } from 'express';
import { recycleBinController } from '../controllers/recycleBinController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const recycleBinRouter = Router();

recycleBinRouter.get('/', asyncHandler(recycleBinController.list));
recycleBinRouter.get('/count', asyncHandler(recycleBinController.count));
recycleBinRouter.post('/bulk-delete', asyncHandler(recycleBinController.bulkDelete));
recycleBinRouter.post('/restore-bulk', asyncHandler(recycleBinController.restoreBulk));
recycleBinRouter.post('/:id/restore', asyncHandler(recycleBinController.restore));
recycleBinRouter.delete('/:id', asyncHandler(recycleBinController.removePermanent));
recycleBinRouter.delete('/', asyncHandler(recycleBinController.empty));
