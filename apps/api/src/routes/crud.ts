import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';

export interface CrudHandlers {
  list: (req: any, res: any) => Promise<void>;
  get: (req: any, res: any) => Promise<void>;
  create: (req: any, res: any) => Promise<void>;
  update: (req: any, res: any) => Promise<void>;
  remove: (req: any, res: any) => Promise<void>;
}

export function crudRoutes(ctrl: CrudHandlers): Router {
  const router = Router();
  router.get('/', asyncHandler(ctrl.list));
  router.get('/:id', asyncHandler(ctrl.get));
  router.post('/', asyncHandler(ctrl.create));
  router.patch('/:id', asyncHandler(ctrl.update));
  router.delete('/:id', asyncHandler(ctrl.remove));
  return router;
}
