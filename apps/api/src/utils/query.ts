import type { Request } from 'express';
import { AppError } from './response.js';

export interface ListQuery {
  page: number;
  pageSize: number;
  sort: string;
  dir: 'asc' | 'desc';
  search: string;
  from?: string;
  to?: string;
  filters: Record<string, string>;
}

const RESERVED = new Set(['page', 'page_size', 'sort', 'dir', 'q', 'from', 'to', 'limit', 'unread', 'date']);

/** Parses pagination, sorting, text search and arbitrary equality filters. */
export function parseListQuery(req: Request, allowedSort: string[] = ['created_at'], defaultSort = 'created_at'): ListQuery {
  const q = req.query as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) ? String(v[0] ?? '') : '');

  const page = Math.max(1, parseInt(str(q.page) || '1', 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(str(q.page_size) || '25', 10) || 25));
  const sort = allowedSort.includes(str(q.sort)) ? str(q.sort) : defaultSort;
  const dir: 'asc' | 'desc' = str(q.dir) === 'asc' ? 'asc' : 'desc';
  const search = str(q.q).replace(/[,()\\%]/g, ' ').trim();
  const from = str(q.from) || undefined;
  const to = str(q.to) || undefined;

  const filters: Record<string, string> = {};
  for (const [key, value] of Object.entries(q)) {
    if (RESERVED.has(key) || key === 'limit' || key === 'unread') continue;
    const v = str(value);
    if (v) filters[key] = v;
  }
  return { page, pageSize, sort, dir, search, from, to, filters };
}

export function assertDate(value: unknown, label = 'date'): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new AppError(`${label} must be a valid date`, 400, 'VALIDATION_ERROR');
  }
  return value;
}
