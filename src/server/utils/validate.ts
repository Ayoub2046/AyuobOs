import type { z } from 'zod';
import { AppError } from './response.js';

export function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', result.error.flatten());
  }
  return result.data;
}

export function parseId(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new AppError('Invalid resource id', 400, 'VALIDATION_ERROR');
  }
  return value;
}
