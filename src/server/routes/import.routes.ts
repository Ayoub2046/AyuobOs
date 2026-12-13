import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { importController } from '../controllers/importController.js';

export const importRouter = Router();

importRouter.post('/:entity', asyncHandler(importController.bulkImport));
