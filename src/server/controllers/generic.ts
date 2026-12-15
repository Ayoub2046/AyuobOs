import type { Request, Response } from 'express';
import type { z } from 'zod';
import { createRecord, deleteRecord, getRecord, listRecords, updateRecord, type CrudOptions } from '../services/crud.js';
import { archiveBeforeDelete, isRestorableTable } from '../services/recycleBin.js';
import { isCompletionWrite, maybeCelebrateGenericCrud } from '../services/motivationEngine.js';
import { ok } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';
import { logActivity } from '../utils/activity.js';

export interface GenericCrudOptions {
  table: string;
  entity: string;
  createSchema: z.ZodTypeAny;
  updateSchema?: z.ZodTypeAny;
  list: CrudOptions;
  embedTags?: { table: string; column: string; field: string };
  /** Fields handled separately (e.g. tags/subtasks) and not real table columns. */
  stripFields?: string[];
  beforeCreate?: (values: Record<string, unknown>, req: Request) => Record<string, unknown>;
  afterCreate?: (record: Record<string, unknown>, original: Record<string, unknown>, req: Request) => Promise<void>;
  afterUpdate?: (record: Record<string, unknown>, original: Record<string, unknown>, req: Request) => Promise<void>;
  beforeDelete?: (record: Record<string, unknown>, req: Request) => Promise<void>;
}

/** Standard owner-scoped CRUD used by most resources. */
export function genericCrud(options: GenericCrudOptions) {
  const { table, entity, createSchema, list: listOpts } = options;
  const updateSchema = options.updateSchema ?? (createSchema as any).partial();
  const strip = (values: Record<string, unknown>): Record<string, unknown> => {
    const result = { ...values };
    for (const key of options.stripFields ?? []) delete result[key];
    return result;
  };

  async function hydrate(rows: Record<string, unknown>[], req: Request): Promise<Record<string, unknown>[]> {
    if (!options.embedTags) return rows;
    const db = (await import('../services/supabase.js')).getAdmin();
    return Promise.all(rows.map(async (row) => {
      const { data } = await db.from(options.embedTags!.table)
        .select(options.embedTags!.field).eq(options.embedTags!.column, row.id).eq('user_id', req.userId);
      return { ...row, tags: (data ?? []).map((d: any) => d[options.embedTags!.field]) };
    }));
  }

  return {
    async list(req: Request, res: Response) {
      const result = await listRecords(req, listOpts);
      ok(res, await hydrate(result.rows, req), result.meta);
    },
    async get(req: Request, res: Response) {
      const record = await getRecord(table, parseId(req.params.id), req.userId);
      const [hydrated] = await hydrate([record], req);
      ok(res, hydrated);
    },
    async create(req: Request, res: Response) {
      const values = parse(createSchema, req.body);
      const original = values as Record<string, unknown>;
      const payload = strip(options.beforeCreate ? options.beforeCreate(original, req) : original);
      const record = await createRecord(table, req.userId, payload);
      if (options.afterCreate) await options.afterCreate(record, original, req);
      logActivity(req, 'create', entity, record.id as string, { title: record.title ?? record.name ?? null });
      await maybeCelebrateGenericCrud(req, res, table, null, record, original, 'create');
      ok(res, record, undefined, 201);
    },
    async update(req: Request, res: Response) {
      const id = parseId(req.params.id);
      const values = parse(updateSchema, req.body);
      const original = values as Record<string, unknown>;
      const payload = strip(options.beforeCreate ? options.beforeCreate(original, req) : original);
      const before = isCompletionWrite(table, original)
        ? await getRecord(table, id, req.userId).catch(() => null)
        : null;
      const record = await updateRecord(table, id, req.userId, payload);
      if (options.afterUpdate) await options.afterUpdate(record, original, req);
      logActivity(req, 'update', entity, id, { changes: Object.keys(original) });
      await maybeCelebrateGenericCrud(req, res, table, before, record, original, 'update');
      ok(res, record);
    },
    async remove(req: Request, res: Response) {
      const id = parseId(req.params.id);
      const existing = await getRecord(table, id, req.userId);
      if (options.beforeDelete) {
        await options.beforeDelete(existing, req);
      }
      const archived = await archiveBeforeDelete(table, existing, req.userId);
      await deleteRecord(table, id, req.userId);
      logActivity(req, 'delete', entity, id, { title: existing.title ?? existing.name ?? null });
      ok(res, { id, deleted: true, archived: archived && isRestorableTable(table) });
    },
  };
}
