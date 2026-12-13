import type { Response } from 'express';

export interface Meta {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export function ok<T>(res: Response, data: T, meta?: Meta, status = 200): void {
  res.status(status).json({ success: true, data, error: null, ...(meta ? { meta } : {}) });
}

export function fail(res: Response, status: number, code: string, message: string, details?: unknown): void {
  res.status(status).json({ success: false, data: null, error: { code, message, ...(details ? { details } : {}) } });
}

export class AppError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(message: string, status = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(message = 'Resource not found'): never {
  throw new AppError(message, 404, 'NOT_FOUND');
}
