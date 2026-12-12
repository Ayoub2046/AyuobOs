import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/response.js';

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ success: false, data: null, error: { code: 'NOT_FOUND', message: `Endpoint ${req.method} ${req.path} does not exist` } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.status).json({ success: false, data: null, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ success: false, data: null, error: { code: 'INVALID_JSON', message: 'Malformed JSON request body' } });
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error('[AYUOB API]', message);
  res.status(500).json({ success: false, data: null, error: { code: 'INTERNAL_ERROR', message: process.env.NODE_ENV === 'production' ? 'Internal server error' : message } });
}
