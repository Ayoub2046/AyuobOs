import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getAdmin } from '../services/supabase.js';
import { AppError, ok } from '../utils/response.js';
import { logActivity } from '../utils/activity.js';
import { createTracker, listTrackersAndLogs, type TrackerItemType } from '../services/trackerStore.js';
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

    const validPayloads: Array<{
      rowNumber: number;
      dbRow: Record<string, unknown>;
      tags: string[];
      subtasks: Array<{ title: string }>;
      calendarMeta?: { start_at: string; end_at: string; all_day: boolean };
    }> = [];
    const errors: Array<{ row: number; message: string }> = [];

    parsedBody.data.rows.forEach((rawRow, idx) => {
      const rowNumber = idx + 2; // 1-based header + data row
      const cleaned = cleanEmptyStrings(rawRow);

      // Extract optional calendar auto-sync metadata for tasks before Zod validation
      const taskCalStart = typeof cleaned.calendar_start_at === 'string' ? cleaned.calendar_start_at : null;
      const taskCalEnd = typeof cleaned.calendar_end_at === 'string' ? cleaned.calendar_end_at : null;
      const taskCalAllDay = cleaned.calendar_all_day === true;
      const taskAddToCal = cleaned.add_to_calendar === true;
      delete cleaned.calendar_start_at;
      delete cleaned.calendar_end_at;
      delete cleaned.calendar_all_day;
      delete cleaned.add_to_calendar;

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
      const subtasks = Array.isArray(validated.subtasks)
        ? (validated.subtasks as Array<{ title?: string }>)
            .map((s) => ({ title: String(s?.title ?? '').trim().slice(0, 200) }))
            .filter((s) => s.title.length > 0)
        : [];

      const dbRow: Record<string, unknown> = { ...validated, user_id: userId };
      for (const field of def.stripFields ?? []) {
        delete dbRow[field];
      }

      if (entityKey === 'projects' && !dbRow.slug) {
        dbRow.slug = makeSlug(String(dbRow.name ?? 'project'));
      }

      const calendarMeta =
        entityKey === 'tasks' && taskAddToCal && taskCalStart && !Number.isNaN(Date.parse(taskCalStart))
          ? {
              start_at: taskCalStart,
              end_at: taskCalEnd && !Number.isNaN(Date.parse(taskCalEnd))
                ? taskCalEnd
                : new Date(Date.parse(taskCalStart) + 60 * 60 * 1000).toISOString(),
              all_day: taskCalAllDay,
            }
          : undefined;

      validPayloads.push({ rowNumber, dbRow, tags, subtasks, calendarMeta });
    });

    let imported = 0;

    const mapTaskCategoryToCalType = (cat: string): string => {
      const c = (cat || '').toLowerCase();
      if (c.includes('business') && req.isOwner) return 'Business';
      if (c.includes('research')) return 'Research';
      if (c.includes('learn') || c.includes('study')) return 'Learning';
      if (c.includes('academ') || c.includes('exam') || c.includes('anatomy') || c.includes('clinic') || c.includes('agronom')) return 'Academic';
      if (c.includes('meet')) return 'Meeting';
      return 'Personal';
    };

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
              if (entityKey === 'tasks' && item.subtasks.length > 0) {
                await admin.from('subtasks').insert(
                  item.subtasks.map((s) => ({ user_id: userId, task_id: singleRow.id, title: s.title, completed: false })),
                );
              }
              if (entityKey === 'tasks' && item.calendarMeta) {
                await admin.from('calendar_events').insert({
                  user_id: userId,
                  title: String(item.dbRow.title ?? 'Scheduled Task').slice(0, 200),
                  description: typeof item.dbRow.description === 'string' ? item.dbRow.description : null,
                  type: mapTaskCategoryToCalType(String(item.dbRow.category ?? '')),
                  start_at: item.calendarMeta.start_at,
                  end_at: item.calendarMeta.end_at,
                  all_day: item.calendarMeta.all_day,
                  project_id: item.dbRow.project_id ?? null,
                  task_id: singleRow.id,
                });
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

        if (entityKey === 'tasks' && insertedRows.length === chunk.length) {
          const subtaskInserts: Array<Record<string, unknown>> = [];
          const calInserts: Array<Record<string, unknown>> = [];
          insertedRows.forEach((row, idx) => {
            const item = chunk[idx];
            for (const sub of item.subtasks) {
              subtaskInserts.push({ user_id: userId, task_id: row.id, title: sub.title, completed: false });
            }
            if (item.calendarMeta) {
              calInserts.push({
                user_id: userId,
                title: String(item.dbRow.title ?? 'Scheduled Task').slice(0, 200),
                description: typeof item.dbRow.description === 'string' ? item.dbRow.description : null,
                type: mapTaskCategoryToCalType(String(item.dbRow.category ?? '')),
                start_at: item.calendarMeta.start_at,
                end_at: item.calendarMeta.end_at,
                all_day: item.calendarMeta.all_day,
                project_id: item.dbRow.project_id ?? null,
                task_id: row.id,
              });
            }
          });
          if (subtaskInserts.length > 0) {
            await admin.from('subtasks').insert(subtaskInserts);
          }
          if (calInserts.length > 0) {
            await admin.from('calendar_events').insert(calInserts);
          }

          // Also sync imported Daily / Weekly recurring tasks into Daily Habit Tracker so they repeat in Today's Tasks!
          const recurringTasks = chunk.filter((item) => {
            const desc = String(item.dbRow.description ?? '');
            return /(?:Repeat|Recurring):\s*(Daily|Weekly)/i.test(desc);
          });
          if (recurringTasks.length > 0) {
            try {
              const existing = await listTrackersAndLogs(userId);
              const existingTitles = new Set(
                [...existing.trackers, ...existing.hidden_trackers].map((tr) => tr.title.trim().toLowerCase()),
              );
              for (const item of recurringTasks) {
                const title = String(item.dbRow.title ?? '').trim();
                if (!title || existingTitles.has(title.toLowerCase())) continue;
                existingTitles.add(title.toLowerCase());
                await createTracker(userId, {
                  title,
                  item_type: String(item.dbRow.category ?? '').toLowerCase().includes('learn') ? 'lesson' : 'habit',
                  project_id: typeof item.dbRow.project_id === 'string' ? item.dbRow.project_id : null,
                  assigned_days: [0, 1, 2, 3, 4, 5, 6],
                  monthly_target: 28,
                  color: '#22c55e',
                });
              }
            } catch {
              /* non-blocking */
            }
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
