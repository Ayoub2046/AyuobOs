import type { Request } from 'express';
import { getAdmin } from './supabase.js';
import { parseListQuery } from '../utils/query.js';
import { AppError, notFound } from '../utils/response.js';
import type { Meta } from '../utils/response.js';

export interface CrudOptions {
  table: string;
  allowedSort?: string[];
  defaultSort?: string;
  searchColumns?: string[];
  dateColumn?: string;
  allowedFilters?: string[];
  select?: string;
}

export interface ListResult<T> {
  rows: T[];
  meta: Meta;
}

/** Reusable, owner-scoped list with pagination / filtering / sorting / search. */
export async function listRecords<T = Record<string, unknown>>(req: Request, options: CrudOptions): Promise<ListResult<T>> {
  const db = getAdmin();
  const query = parseListQuery(req, options.allowedSort, options.defaultSort);
  let builder: any = db.from(options.table).select(options.select ?? '*', { count: 'exact' }).eq('user_id', req.userId);

  for (const [key, value] of Object.entries(query.filters)) {
    if (options.allowedFilters && !options.allowedFilters.includes(key)) continue;
    if (value === 'null' || value === 'is_null') builder = builder.is(key, null);
    else builder = builder.eq(key, value);
  }
  if (query.search && options.searchColumns?.length) {
    const escaped = query.search.replace(/[\\%]/g, '');
    const ors = options.searchColumns.map((c) => `${c}.ilike.%${escaped}%`).join(',');
    builder = builder.or(ors);
  }
  if (query.from && options.dateColumn) builder = builder.gte(options.dateColumn, query.from);
  if (query.to && options.dateColumn) builder = builder.lte(options.dateColumn, query.to);

  const { data, error, count } = await builder
    .order(query.sort, { ascending: query.dir === 'asc' })
    .range((query.page - 1) * query.pageSize, query.page * query.pageSize - 1);

  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  const total = count ?? 0;
  return {
    rows: (data ?? []) as T[],
    meta: { total, page: query.page, page_size: query.pageSize, total_pages: Math.ceil(total / query.pageSize) },
  };
}

export async function getRecord<T = Record<string, unknown>>(table: string, id: string, userId: string, select = '*'): Promise<T> {
  const { data, error } = await getAdmin().from(table).select(select).eq('id', id).eq('user_id', userId).maybeSingle();
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  if (!data) notFound();
  return data as T;
}

export async function createRecord<T = Record<string, unknown>>(table: string, userId: string, values: Record<string, unknown>): Promise<T> {
  // Identity always comes from the verified session, never from the request body.
  const payload = { ...values, user_id: userId };
  const { data, error } = await getAdmin().from(table).insert(payload).select().single();
  if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
  return data as T;
}

export async function updateRecord<T = Record<string, unknown>>(table: string, id: string, userId: string, values: Record<string, unknown>): Promise<T> {
  const payload = { ...values };
  delete payload.user_id;
  delete payload.id;
  const { data, error } = await getAdmin().from(table).update(payload).eq('id', id).eq('user_id', userId).select().maybeSingle();
  if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
  if (!data) notFound();
  return data as T;
}

export async function deleteRecord(table: string, id: string, userId: string): Promise<void> {
  const { data, error } = await getAdmin().from(table).delete().eq('id', id).eq('user_id', userId).select('id').maybeSingle();
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  if (!data) notFound();
}

/** Fetch all rows for a user without pagination (analytics / exports only). */
export async function allRecords<T = Record<string, unknown>>(table: string, userId: string, select = '*'): Promise<T[]> {
  const { data, error } = await getAdmin().from(table).select(select).eq('user_id', userId);
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  return (data ?? []) as T[];
}
