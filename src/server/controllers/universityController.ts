import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  createUniversityItem,
  deleteUniversityItems,
  listUniversityItems,
  syncVideoNoteToNotes,
  updateUniversityItem,
} from '../services/universityStore.js';
import { ensureFilesBucket, getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';
import { parse, parseId } from '../utils/validate.js';

const itemCreateSchema = z.object({
  item_type: z.enum(['assignment', 'presentation', 'project', 'video']),
  title: z.string().trim().min(1, 'Title is required').max(250),
  course_name: z.string().trim().max(160).default('General'),
  semester: z.string().trim().max(80).nullable().optional(),
  description: z.string().max(15000).nullable().optional(),
  status: z.string().trim().max(60).optional(),
  due_date: z.string().nullable().optional(),
  grade: z.string().trim().max(40).nullable().optional(),
  external_url: z.string().trim().max(1000).nullable().optional(),
  youtube_url: z.string().trim().max(1000).nullable().optional(),
  file_path: z.string().trim().max(600).nullable().optional(),
  file_name: z.string().trim().max(260).nullable().optional(),
  progress: z.number().int().min(0).max(100).default(0),
  watched: z.boolean().default(false),
  study_notes: z.string().max(30000).nullable().optional(),
  tags: z.array(z.string().trim().max(40)).default([]),
});

const itemUpdateSchema = itemCreateSchema.partial();

export const universityController = {
  async list(req: Request, res: Response) {
    const itemType = typeof req.query.item_type === 'string' ? req.query.item_type : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const items = await listUniversityItems(req.userId, { itemType, search });
    ok(res, items, { total: items.length, page: 1, page_size: items.length || 1, total_pages: 1 });
  },

  async create(req: Request, res: Response) {
    const values = parse(itemCreateSchema, req.body);
    const created = await createUniversityItem(req.userId, values);
    ok(res, created, undefined, 201);
  },

  async update(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const values = parse(itemUpdateSchema, req.body);
    const updated = await updateUniversityItem(id, req.userId, values);
    ok(res, updated);
  },

  async syncNote(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const body = parse(
      z.object({
        study_notes: z.string().max(30000).default(''),
        category: z.string().trim().max(40).optional(),
      }),
      req.body,
    );
    const result = await syncVideoNoteToNotes(id, req.userId, body.study_notes, body.category);
    ok(res, result);
  },

  async remove(req: Request, res: Response) {
    const id = parseId(req.params.id);
    await deleteUniversityItems([id], req.userId);
    ok(res, { id, deleted: true });
  },

  async bulkDelete(req: Request, res: Response) {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    if (!ids.length) throw new AppError('Select at least one item to delete.', 400, 'VALIDATION_ERROR');
    const result = await deleteUniversityItems(ids.slice(0, 200), req.userId);
    ok(res, result);
  },

  /** Signed upload URL for assignments, presentation decks, and project reports (private user folder). */
  async fileUploadUrl(req: Request, res: Response) {
    await ensureFilesBucket();
    const rawName = typeof req.body?.file_name === 'string' ? req.body.file_name : 'document';
    const ext = rawName.includes('.') ? `.${rawName.split('.').pop()!.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}` : '';
    const path = `${req.userId}/university/${randomUUID()}${ext}`;
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUploadUrl(path);
    if (error || !data) throw new AppError(error?.message || 'Could not create upload URL', 500, 'STORAGE_ERROR');
    ok(res, {
      ...data,
      signedUrl: data.signedUrl,
      signedUploadUrl: data.signedUrl,
      token: data.token,
      path,
    });
  },

  /** Temporary signed download URL strictly scoped to the signed-in user's university folder. */
  async fileDownloadUrl(req: Request, res: Response) {
    const path = String(req.query.path ?? '');
    if (!path.startsWith(`${req.userId}/university/`) || path.includes('..')) {
      throw new AppError('Invalid file path', 400, 'INVALID_PATH');
    }
    const { data, error } = await getAdmin().storage.from('ayuob-files').createSignedUrl(path, 3600);
    if (error || !data) throw new AppError(error?.message || 'Could not sign file URL', 500, 'STORAGE_ERROR');
    ok(res, { signedUrl: data.signedUrl });
  },
};
