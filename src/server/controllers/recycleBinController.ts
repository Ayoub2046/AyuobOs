import type { Request, Response } from 'express';
import {
  bulkDeleteRecords,
  countRecycleBinItems,
  emptyRecycleBin,
  listRecycleBinItems,
  permanentlyDeleteRecycleBinItem,
  restoreRecycleBinItem,
} from '../services/recycleBin.js';
import { AppError, ok } from '../utils/response.js';
import { parseId } from '../utils/validate.js';

export const recycleBinController = {
  async list(req: Request, res: Response) {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const group = typeof req.query.group === 'string' ? req.query.group : undefined;
    const sourceTable = typeof req.query.source_table === 'string' ? req.query.source_table : undefined;
    const items = await listRecycleBinItems(req.userId, { search, group, sourceTable });
    ok(res, items, { total: items.length, page: 1, page_size: items.length || 1, total_pages: 1 });
  },

  async count(req: Request, res: Response) {
    const count = await countRecycleBinItems(req.userId);
    ok(res, { count });
  },

  async restore(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const result = await restoreRecycleBinItem(id, req.userId, req);
    ok(res, result);
  },

  async restoreBulk(req: Request, res: Response) {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : null;
    const allItems = await listRecycleBinItems(req.userId);
    const targets = ids ? allItems.filter((item) => ids.includes(item.id)) : allItems;

    // Restore parent entities (projects, tasks, goals, research_projects, learning_paths) before child entities
    const priorityTables = new Set(['projects', 'tasks', 'goals', 'research_projects', 'learning_paths', 'clients']);
    const ordered = [
      ...targets.filter((t) => priorityTables.has(t.source_table)),
      ...targets.filter((t) => !priorityTables.has(t.source_table)),
    ];

    let restored = 0;
    const errors: Array<{ id: string; title: string; message: string }> = [];
    for (const item of ordered) {
      try {
        await restoreRecycleBinItem(item.id, req.userId, req);
        restored += 1;
      } catch (err) {
        errors.push({
          id: item.id,
          title: item.title,
          message: err instanceof Error ? err.message : 'Could not restore item',
        });
      }
    }

    ok(res, { restored, failed: errors.length, errors });
  },

  async removePermanent(req: Request, res: Response) {
    const id = parseId(req.params.id);
    await permanentlyDeleteRecycleBinItem(id, req.userId);
    ok(res, { id, deleted: true });
  },

  async empty(req: Request, res: Response) {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : undefined;
    const result = await emptyRecycleBin(req.userId, ids);
    ok(res, result);
  },

  async bulkDelete(req: Request, res: Response) {
    const table = typeof req.body?.table === 'string' ? req.body.table.trim() : '';
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    if (!table || ids.length === 0) {
      throw new AppError('Select at least one item to delete.', 400, 'VALIDATION_ERROR');
    }
    const result = await bulkDeleteRecords(table, ids, req.userId, req);
    ok(res, result);
  },
};
