import { Router } from 'express';
import { requireOwner } from '../middleware/auth.js';
import { adminUsersController } from '../controllers/adminUsersController.js';
import { loginConfigController } from '../controllers/loginConfigController.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const adminRouter = Router();
adminRouter.use(requireOwner);

adminRouter.get('/users', asyncHandler(adminUsersController.list));
adminRouter.post('/users', asyncHandler(adminUsersController.create));
adminRouter.patch('/users/:id', asyncHandler(adminUsersController.update));
adminRouter.delete('/users/:id', asyncHandler(adminUsersController.remove));

adminRouter.post('/login-background/upload-url', asyncHandler(loginConfigController.uploadUrl));
adminRouter.patch('/login-background', asyncHandler(loginConfigController.update));
adminRouter.delete('/login-background', asyncHandler(loginConfigController.reset));
