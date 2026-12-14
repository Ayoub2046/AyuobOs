import { Router } from 'express';
import { profileController } from '../controllers/profileController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const profileRouter = Router();
profileRouter.get('/me', asyncHandler(profileController.me));
profileRouter.patch('/me', asyncHandler(profileController.updateMe));
profileRouter.get('/settings', asyncHandler(profileController.getSettings));
profileRouter.patch('/settings', asyncHandler(profileController.updateSettings));
profileRouter.post('/password', asyncHandler(profileController.updatePassword));
profileRouter.post('/avatar-url', asyncHandler(profileController.avatarUploadUrl));
profileRouter.get('/avatar-url', asyncHandler(profileController.avatarDownloadUrl));
profileRouter.post('/business-logo-upload-url', asyncHandler(profileController.businessLogoUploadUrl));
profileRouter.get('/business-logo-url', asyncHandler(profileController.businessLogoDownloadUrl));
profileRouter.get('/activity', asyncHandler(profileController.activity));
profileRouter.delete('/account', asyncHandler(profileController.deleteAccount));
profileRouter.get('/', asyncHandler(profileController.me));
profileRouter.patch('/', asyncHandler(profileController.updateMe));
