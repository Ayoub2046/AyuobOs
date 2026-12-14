import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getAdmin } from '../services/supabase.js';
import { AppError, ok } from '../utils/response.js';
import { logActivity } from '../utils/activity.js';
import { createTracker, type TrackerItemType } from '../services/trackerStore.js';
import {
  achievementCreate,
  calendarCreate,
  clientCreate,
  courseCreate,
  goalCreate,
  learningPathCreate,
  noteCreate,
  paperCreate,
  projectCreate,
  researchProjectCreate,
  sessionCreate,
  skillCreate,
  taskCreate,
  transactionCreate,
} from '../validators/schemas.js';

export type ImportEntityKey =
  | 'projects'
  | 'tasks'
  | 'calendar'
  | 'goals'
  | 'learning_paths'
  | 'courses'
  | 'sessions'
  | 'skills'
  | 'research_projects'
  | 'papers'
  | 'notes'
  | 'clients'
  | 'transactions'
  | 'achievements'
  | 'tracker';

interface EntityDef {
  table: string;
  label: string;
  schema: z.ZodTypeAny;
  ownerOnly?: boolean;
  tagTable?: { table: string; column: string };
  stripFields?: string[];
}

const ENTITIES: Record<Exclude<ImportEntityKey, 'tracker'>, EntityDef> = {
  projects: { table: 'projects', label: 'projects', schema: projectCreate },
  tasks: { table: 'tasks', label: 'tasks', schema: taskCreate, tagTable: { table: 'task_tags', column: 'task_id' }, stripFields: ['tags', 'subtasks'] },
  calendar: { table: 'calendar_events', label: 'calendar events', schema: calendarCreate },
  goals: { table: 'goals', label: 'goals', schema: goalCreate },
  learning_paths: { table: 'learning_paths', label: 'learning paths', schema: learningPathCreate },
  courses: { table: 'courses', label: 'courses', schema: courseCreate },
  sessions: { table: 'learning_sessions', label: 'study sessions', schema: sessionCreate },
  skills: { table: 'skills', label: 'skills', schema: skillCreate },
  research_projects: { table: 'research_projects', label: 'research projects', schema: researchProjectCreate },
  papers: { table: 'research_papers', label: 'research papers', schema: paperCreate },
  notes: { table: 'notes', label: 'notes', schema: noteCreate, tagTable: { table: 'note_tags', column: 'note_id' }, stripFields: ['tags'] },
  clients: { table: 'clients', label: 'clients', schema: clientCreate, ownerOnly: true },
  transactions: { table: 'business_transactions', label: 'transactions', schema: transactionCreate, ownerOnly: true },
  achievements: { table: 'achievements', label: 'achievements', schema: achievementCreate },
};

const bodySchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1, 'Provide at least one row to import').max(500, 'Maximum 500 rows per import batch'),
});

function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'project'}-${suffix}`;
}

function cleanEmptyStrings(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === '' || v === undefined) continue;
    out[k] = v;
  }
  return out;
}

export const importController = {
  async bulkImport(req: Request, res: Response) {
    const entityKey = String(req.params.entity ?? '') as ImportEntityKey;

    // Dedicated handler for Daily Tracker Schedule rows (supports dual-storage trackerStore)
    if (entityKey === 'tracker') {
      const parsedBody = bodySchema.safeParse(req.body);
      if (!parsedBody.success) {
        throw new AppError(parsedBody.error.issues[0]?.message || 'Invalid import payload', 400, 'VALIDATION_ERROR');
      }
      const dayMap: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
      const parseDays = (raw: unknown): number[] => {
        if (Array.isArray(raw)) {
          const nums = raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
          return nums.length ? nums : [0, 1, 2, 3, 4, 5, 6];
        }
        const s = String(raw ?? '').trim().toLowerCase();
        if (!s || s.includes('every')) return [0, 1, 2, 3, 4, 5, 6];
        if (s.includes('weekday')) return [1, 2, 3, 4, 5];
        if (s.includes('weekend')) return [0, 6];
        const found: number[] = [];
        for (const [k, num] of Object.entries(dayMap)) {
          if (s.includes(k)) found.push(num);
        }
        return found.length ? found : [0, 1, 2, 3, 4, 5, 6];
      };

      let imported = 0;
      const errors: Array<{ row: number; message: string }> = [];
      for (let i = 0; i < parsedBody.data.rows.length; i += 1) {
        const rowNumber = i + 2;
        const row = cleanEmptyStrings(parsedBody.data.rows[i]);
        const title = String(row.title ?? '').trim();
        if (!title) {
          errors.push({ row: rowNumber, message: 'title: Tracker Title is required' });
          continue;
        }
        const rawType = String(row.item_type ?? 'project').toLowerCase();
        const itemType: TrackerItemType = (['project', 'lesson', 'habit'].includes(rawType) ? rawType : 'project') as TrackerItemType;
        const color = typeof row.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(row.color.trim()) ? row.color.trim() : '#22c55e';
        const monthlyTarget = Math.min(31, Math.max(1, Number(row.monthly_target) || 20));
        const onlyMonth = typeof row.only_month === 'string' && /^\d{4}-\d{2}$/.test(row.only_month.trim()) ? row.only_month.trim() : null;
        try {
          await createTracker(req.userId, {
            title,
            item_type: itemType,
            assigned_days: parseDays(row.assigned_days_text ?? row.assigned_days),
            monthly_target: monthlyTarget,
            only_month: onlyMonth,
            color,
          });
          imported += 1;
        } catch (err) {
          errors.push({ row: rowNumber, message: err instanceof Error ? err.message : 'Failed to create tracker' });
        }
      }
      if (imported > 0) {
        logActivity(req, 'import', 'tracker', req.userId, { title: `Imported ${imported} daily trackers` });
      }
      ok(res, {
        entity: entityKey,
        imported,
        failed: errors.length,
        total: parsedBody.data.rows.length,
        errors: errors.slice(0, 50),
      }, undefined, 201);
      return;
    }

    const def = ENTITIES[entityKey];
    if (!def) {
      throw new AppError(`Unsupported import type "${entityKey}"`, 400, 'INVALID_IMPORT_ENTITY');
    }
    if (def.ownerOnly && !req.isOwner) {
      throw new AppError('Super admin access required for business imports', 403, 'OWNER_ONLY');
    }

    const parsedBody = bodySchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError(parsedBody.error.issues[0]?.message || 'Invalid import payload', 400, 'VALIDATION_ERROR');
    }

    const admin = getAdmin();
    const userId = req.userId;

    // Optional friendly name -> UUID lookups strictly scoped to req.userId
    const projectByName = new Map<string, string>();
    const pathByTitle = new Map<string, string>();
    const courseByTitle = new Map<string, string>();
    const researchByTitle = new Map<string, string>();

    if (entityKey === 'tasks' || entityKey === 'calendar' || entityKey === 'notes') {
      const { data } = await admin.from('projects').select('id, name').eq('user_id', userId).limit(500);
      for (const p of (data ?? []) as Array<{ id: string; name: string }>) {
        projectByName.set(p.name.trim().toLowerCase(), p.id);
      }
    }
    if (entityKey === 'courses' || entityKey === 'sessions') {
      const { data } = await admin.from('learning_paths').select('id, title').eq('user_id', userId).limit(500);
      for (const lp of (data ?? []) as Array<{ id: string; title: string }>) {
        pathByTitle.set(lp.title.trim().toLowerCase(), lp.id);
      }
    }
    if (entityKey === 'sessions') {
      const { data } = await admin.from('courses').select('id, title').eq('user_id', userId).limit(500);
      for (const c of (data ?? []) as Array<{ id: string; title: string }>) {
        courseByTitle.set(c.title.trim().toLowerCase(), c.id);
      }
    }
    if (entityKey === 'papers') {
      const { data } = await admin.from('research_projects').select('id, title').eq('user_id', userId).limit(500);
      for (const rp of (data ?? []) as Array<{ id: string; title: string }>) {
        researchByTitle.set(rp.title.trim().toLowerCase(), rp.id);
      }
    }

    const validPayloads: Array<{ rowNumber: number; dbRow: Record<string, unknown>; tags: string[] }> = [];
    const errors: Array<{ row: number; message: string }> = [];

    parsedBody.data.rows.forEach((rawRow, idx) => {
      const rowNumber = idx + 2; // 1-based header + data row
      const cleaned = cleanEmptyStrings(rawRow);

      // Resolve friendly foreign-key names to UUIDs
      if (typeof cleaned.project_name === 'string') {
        const match = projectByName.get(cleaned.project_name.trim().toLowerCase());
        if (match && !cleaned.project_id) cleaned.project_id = match;
        delete cleaned.project_name;
      }
      if (typeof cleaned.learning_path_title === 'string') {
        const match = pathByTitle.get(cleaned.learning_path_title.trim().toLowerCase());
        if (match && !cleaned.learning_path_id) cleaned.learning_path_id = match;
        delete cleaned.learning_path_title;
      }
      if (typeof cleaned.course_title === 'string') {
        const match = courseByTitle.get(cleaned.course_title.trim().toLowerCase());
        if (match && !cleaned.course_id) cleaned.course_id = match;
        delete cleaned.course_title;
      }
      if (typeof cleaned.research_project_title === 'string') {
        const match = researchByTitle.get(cleaned.research_project_title.trim().toLowerCase());
        if (match && !cleaned.research_project_id) cleaned.research_project_id = match;
        delete cleaned.research_project_title;
      }

      // Non-owners cannot inject 'Business' category into projects/tasks/notes/calendar
      if (!req.isOwner) {
        if (cleaned.category === 'Business') cleaned.category = 'General';
        if (cleaned.type === 'Business') cleaned.type = 'Personal';
      }

      const result = def.schema.safeParse(cleaned);
      if (!result.success) {
        const issue = result.error.issues[0];
        const field = issue?.path?.join('.') || 'row';
        errors.push({ row: rowNumber, message: `${field}: ${issue?.message || 'Invalid value'}` });
        return;
      }

      const validated = result.data as Record<string, unknown>;
      const tags = Array.isArray(validated.tags)
        ? [...new Set((validated.tags as string[]).map((t) => String(t).trim()).filter(Boolean))]
        : [];

      const dbRow: Record<string, unknown> = { ...validated, user_id: userId };
      for (const field of def.stripFields ?? []) {
        delete dbRow[field];
      }

      if (entityKey === 'projects' && !dbRow.slug) {
        dbRow.slug = makeSlug(String(dbRow.name ?? 'project'));
      }

      validPayloads.push({ rowNumber, dbRow, tags });
    });

    let imported = 0;

    if (validPayloads.length > 0) {
      // Insert in chunks of 100 for fast, reliable Postgres writes
      for (let i = 0; i < validPayloads.length; i += 100) {
        const chunk = validPayloads.slice(i, i + 100);
        const { data: inserted, error: insertErr } = await admin
          .from(def.table)
          .insert(chunk.map((item) => item.dbRow))
          .select('id');

        if (insertErr) {
          // Fallback row-by-row for this chunk so valid rows still succeed and exact failing row is reported
          for (const item of chunk) {
            const { data: singleRow, error: singleErr } = await admin
              .from(def.table)
              .insert(item.dbRow)
              .select('id')
              .single();
            if (singleErr || !singleRow) {
              errors.push({ row: item.rowNumber, message: singleErr?.message || 'Insert failed' });
            } else {
              imported += 1;
              if (def.tagTable && item.tags.length > 0) {
                await admin.from(def.tagTable.table).insert(
                  item.tags.map((tag) => ({ user_id: userId, [def.tagTable!.column]: singleRow.id, tag })),
                );
              }
            }
          }
          continue;
        }

        const insertedRows = (inserted ?? []) as Array<{ id: string }>;
        imported += insertedRows.length;

        if (def.tagTable && insertedRows.length === chunk.length) {
          const tagInserts: Array<Record<string, unknown>> = [];
          insertedRows.forEach((row, idx) => {
            for (const tag of chunk[idx].tags) {
              tagInserts.push({ user_id: userId, [def.tagTable!.column]: row.id, tag });
            }
          });
          if (tagInserts.length > 0) {
            await admin.from(def.tagTable.table).insert(tagInserts);
          }
        }
      }
    }

    if (imported > 0) {
      logActivity(req, 'import', entityKey, null, { title: `Imported ${imported} ${def.label}` });
    }

    ok(res, {
      entity: entityKey,
      imported,
      failed: errors.length,
      total: parsedBody.data.rows.length,
      errors: errors.slice(0, 50),
    });
  },
};
