import { Router } from 'express';
import { universityController } from '../controllers/universityController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const universityRouter = Router();

universityRouter.get('/', asyncHandler(universityController.list));
universityRouter.post('/', asyncHandler(universityController.create));
universityRouter.post('/connect-video', asyncHandler(universityController.connectVideo));
universityRouter.post('/bulk-delete', asyncHandler(universityController.bulkDelete));
universityRouter.post('/file-upload-url', asyncHandler(universityController.fileUploadUrl));
universityRouter.get('/file-url', asyncHandler(universityController.fileDownloadUrl));
universityRouter.patch('/:id', asyncHandler(universityController.update));
universityRouter.post('/:id/track-progress', asyncHandler(universityController.trackProgress));
universityRouter.post('/:id/sync-note', asyncHandler(universityController.syncNote));
universityRouter.delete('/:id', asyncHandler(universityController.remove));
