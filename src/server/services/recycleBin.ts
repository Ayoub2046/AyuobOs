import type { Request } from 'express';
import { getAdmin } from './supabase.js';
import { AppError, notFound } from '../utils/response.js';
import { logActivity } from '../utils/activity.js';

export interface RestorableTableMeta {
  entityType: string;
  label: string;
  group: 'Projects' | 'Tasks' | 'Calendar' | 'Goals' | 'Learning' | 'Research' | 'Notes' | 'Business' | 'Focus' | 'Achievements' | 'Tracker' | 'University';
  icon: string;
  hrefPrefix?: string;
  nullableParentFks?: Array<{ column: string; table: string }>;
  requiredParentFks?: Array<{ column: string; table: string; parentLabel: string }>;
}

export const RESTORABLE_TABLES: Record<string, RestorableTableMeta> = {
  projects: {
    entityType: 'project',
    label: 'Project',
    group: 'Projects',
    icon: 'bi-folder-fill',
    hrefPrefix: '/projects',
  },
  project_milestones: {
    entityType: 'project milestone',
    label: 'Milestone',
    group: 'Projects',
    icon: 'bi-flag-fill',
    hrefPrefix: '/projects',
    requiredParentFks: [{ column: 'project_id', table: 'projects', parentLabel: 'project' }],
  },
  tasks: {
    entityType: 'task',
    label: 'Task',
    group: 'Tasks',
    icon: 'bi-check2-square',
    hrefPrefix: '/tasks',
    nullableParentFks: [{ column: 'project_id', table: 'projects' }],
  },
  subtasks: {
    entityType: 'subtask',
    label: 'Subtask',
    group: 'Tasks',
    icon: 'bi-list-check',
    hrefPrefix: '/tasks',
    requiredParentFks: [{ column: 'task_id', table: 'tasks', parentLabel: 'task' }],
  },
  calendar_events: {
    entityType: 'calendar event',
    label: 'Calendar Event',
    group: 'Calendar',
    icon: 'bi-calendar3',
    hrefPrefix: '/calendar',
    nullableParentFks: [
      { column: 'project_id', table: 'projects' },
      { column: 'task_id', table: 'tasks' },
    ],
  },
  goals: {
    entityType: 'goal',
    label: 'Goal',
    group: 'Goals',
    icon: 'bi-bullseye',
    hrefPrefix: '/goals',
  },
  goal_milestones: {
    entityType: 'goal milestone',
    label: 'Goal Milestone',
    group: 'Goals',
    icon: 'bi-flag',
    hrefPrefix: '/goals',
    requiredParentFks: [{ column: 'goal_id', table: 'goals', parentLabel: 'goal' }],
  },
  learning_paths: {
    entityType: 'learning path',
    label: 'Learning Path',
    group: 'Learning',
    icon: 'bi-signpost-split-fill',
    hrefPrefix: '/learning',
  },
  courses: {
    entityType: 'course',
    label: 'Course',
    group: 'Learning',
    icon: 'bi-book-fill',
    hrefPrefix: '/learning',
    nullableParentFks: [{ column: 'learning_path_id', table: 'learning_paths' }],
  },
  learning_sessions: {
    entityType: 'learning session',
    label: 'Study Session',
    group: 'Learning',
    icon: 'bi-clock-history',
    hrefPrefix: '/learning',
    nullableParentFks: [
      { column: 'course_id', table: 'courses' },
      { column: 'learning_path_id', table: 'learning_paths' },
    ],
  },
  skills: {
    entityType: 'skill',
    label: 'Skill',
    group: 'Learning',
    icon: 'bi-stars',
    hrefPrefix: '/learning',
  },
  research_projects: {
    entityType: 'research project',
    label: 'Research Project',
    group: 'Research',
    icon: 'bi-eyedropper',
    hrefPrefix: '/research',
  },
  research_papers: {
    entityType: 'research paper',
    label: 'Research Paper',
    group: 'Research',
    icon: 'bi-journal-richtext',
    hrefPrefix: '/research',
    nullableParentFks: [{ column: 'research_project_id', table: 'research_projects' }],
  },
  research_experiments: {
    entityType: 'experiment',
    label: 'Experiment',
    group: 'Research',
    icon: 'bi-activity',
    hrefPrefix: '/research',
    requiredParentFks: [{ column: 'research_project_id', table: 'research_projects', parentLabel: 'research project' }],
  },
  notes: {
    entityType: 'note',
    label: 'Note',
    group: 'Notes',
    icon: 'bi-file-earmark-text-fill',
    hrefPrefix: '/notes',
    nullableParentFks: [
      { column: 'project_id', table: 'projects' },
      { column: 'task_id', table: 'tasks' },
    ],
  },
  clients: {
    entityType: 'client',
    label: 'Client',
    group: 'Business',
    icon: 'bi-person-badge-fill',
    hrefPrefix: '/business',
  },
  business_transactions: {
    entityType: 'transaction',
    label: 'Transaction',
    group: 'Business',
    icon: 'bi-cash-stack',
    hrefPrefix: '/business',
    nullableParentFks: [
      { column: 'project_id', table: 'projects' },
      { column: 'client_id', table: 'clients' },
    ],
  },
  focus_sessions: {
    entityType: 'focus session',
    label: 'Focus Session',
    group: 'Focus',
    icon: 'bi-stopwatch-fill',
    hrefPrefix: '/focus',
    nullableParentFks: [
      { column: 'project_id', table: 'projects' },
      { column: 'task_id', table: 'tasks' },
    ],
  },
  achievements: {
    entityType: 'achievement',
    label: 'Achievement',
    group: 'Achievements',
    icon: 'bi-trophy-fill',
    hrefPrefix: '/achievements',
  },
  habit_trackers: {
    entityType: 'daily tracker',
    label: 'Daily Tracker',
    group: 'Tracker',
    icon: 'bi-calendar2-check-fill',
    hrefPrefix: '/tracker',
  },
  habit_tracker_month: {
    entityType: 'monthly tracker',
    label: 'Monthly Tracker',
    group: 'Tracker',
    icon: 'bi-calendar-minus',
    hrefPrefix: '/tracker',
  },
  university_items: {
    entityType: 'university item',
    label: 'University Item',
    group: 'University',
    icon: 'bi-bank2',
    hrefPrefix: '/university',
  },
};

export interface RecycleBinEntry {
  id: string;
  user_id: string;
  source_table: string;
  entity_type: string;
  label: string;
  group: string;
  icon: string;
  href_prefix?: string;
  original_id: string;
  title: string;
  subtitle: string | null;
  payload: Record<string, unknown>;
  related_data: Record<string, unknown>;
  deleted_at: string;
}

export function isRestorableTable(table: string): boolean {
  return Object.prototype.hasOwnProperty.call(RESTORABLE_TABLES, table);
}

let dedicatedTableAvailable: boolean | null = null;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return error.code === '42P01' || error.code === 'PGRST205' || msg.includes('recycle_bin') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find'));
}

async function useDedicatedTable(): Promise<boolean> {
  if (dedicatedTableAvailable !== null) return dedicatedTableAvailable;
  const { error } = await getAdmin().from('recycle_bin').select('id').limit(1);
  if (!error) {
    dedicatedTableAvailable = true;
    return true;
  }
  if (isMissingTableError(error)) {
    dedicatedTableAvailable = false;
    return false;
  }
  // Any transient error: don't lock out dedicated table permanently
  return false;
}

function deriveTitle(table: string, record: Record<string, unknown>): string {
  const candidates = [record.title, record.name, record.topic, record.description];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim().slice(0, 180);
    }
  }
  if (table === 'business_transactions') {
    const amount = record.amount != null ? `$${Number(record.amount).toLocaleString()}` : '';
    return `${String(record.type ?? 'Transaction')} ${amount}`.trim();
  }
  if (table === 'focus_sessions') {
    return `${String(record.session_type ?? 'Focus')} session (${String(record.duration_minutes ?? 0)} min)`;
  }
  if (table === 'learning_sessions') {
    return `Study session (${String(record.duration_minutes ?? 0)} min)`;
  }
  return RESTORABLE_TABLES[table]?.label ?? 'Deleted item';
}

function deriveSubtitle(table: string, record: Record<string, unknown>): string | null {
  const parts: string[] = [];
  if (typeof record.category === 'string' && record.category.trim()) parts.push(record.category.trim());
  if (typeof record.type === 'string' && record.type.trim() && table !== 'focus_sessions') parts.push(record.type.trim());
  if (typeof record.status === 'string' && record.status.trim()) parts.push(record.status.trim());
  if (typeof record.priority === 'string' && record.priority.trim()) parts.push(`${record.priority.trim()} priority`);
  if (typeof record.company === 'string' && record.company.trim()) parts.push(record.company.trim());
  if (typeof record.email === 'string' && record.email.trim()) parts.push(record.email.trim());
  if (typeof record.amount === 'number' || (typeof record.amount === 'string' && record.amount)) {
    parts.push(`${String(record.currency ?? 'USD')} ${Number(record.amount).toLocaleString()}`);
  }
  if (typeof record.duration_minutes === 'number' && record.duration_minutes > 0) {
    parts.push(`${record.duration_minutes} min`);
  }
  if (typeof record.deadline === 'string' && record.deadline) parts.push(`Due ${record.deadline.slice(0, 10)}`);
  else if (typeof record.due_date === 'string' && record.due_date) parts.push(`Due ${record.due_date.slice(0, 10)}`);
  else if (typeof record.start_at === 'string' && record.start_at) parts.push(record.start_at.slice(0, 10));
  return parts.length ? parts.slice(0, 3).join(' · ') : null;
}

async function collectRelatedData(table: string, record: Record<string, unknown>, userId: string): Promise<Record<string, unknown>> {
  const db = getAdmin();
  const id = String(record.id);
  const related: Record<string, unknown> = {};

  try {
    if (table === 'projects') {
      const [milestones, tasks, notes, events, focus, tx] = await Promise.all([
        db.from('project_milestones').select('*').eq('project_id', id).eq('user_id', userId),
        db.from('tasks').select('id').eq('project_id', id).eq('user_id', userId),
        db.from('notes').select('id').eq('project_id', id).eq('user_id', userId),
        db.from('calendar_events').select('id').eq('project_id', id).eq('user_id', userId),
        db.from('focus_sessions').select('id').eq('project_id', id).eq('user_id', userId),
        db.from('business_transactions').select('id').eq('project_id', id).eq('user_id', userId),
      ]);
      if (milestones.data?.length) related.project_milestones = milestones.data;
      if (tasks.data?.length) related.linked_task_ids = tasks.data.map((r: { id: string }) => r.id);
      if (notes.data?.length) related.linked_note_ids = notes.data.map((r: { id: string }) => r.id);
      if (events.data?.length) related.linked_event_ids = events.data.map((r: { id: string }) => r.id);
      if (focus.data?.length) related.linked_focus_ids = focus.data.map((r: { id: string }) => r.id);
      if (tx.data?.length) related.linked_transaction_ids = tx.data.map((r: { id: string }) => r.id);
    } else if (table === 'tasks') {
      const [tags, subtasks] = await Promise.all([
        db.from('task_tags').select('tag').eq('task_id', id).eq('user_id', userId),
        db.from('subtasks').select('*').eq('task_id', id).eq('user_id', userId),
      ]);
      if (tags.data?.length) related.tags = tags.data.map((t: { tag: string }) => t.tag);
      if (subtasks.data?.length) related.subtasks = subtasks.data;
    } else if (table === 'notes') {
      const { data: tags } = await db.from('note_tags').select('tag').eq('note_id', id).eq('user_id', userId);
      if (tags?.length) related.tags = tags.map((t: { tag: string }) => t.tag);
    } else if (table === 'goals') {
      const { data: milestones } = await db.from('goal_milestones').select('*').eq('goal_id', id).eq('user_id', userId);
      if (milestones?.length) related.goal_milestones = milestones;
    } else if (table === 'research_projects') {
      const [experiments, papers] = await Promise.all([
        db.from('research_experiments').select('*').eq('research_project_id', id).eq('user_id', userId),
        db.from('research_papers').select('id').eq('research_project_id', id).eq('user_id', userId),
      ]);
      if (experiments.data?.length) related.research_experiments = experiments.data;
      if (papers.data?.length) related.linked_paper_ids = papers.data.map((r: { id: string }) => r.id);
    } else if (table === 'learning_paths') {
      const [courses, sessions] = await Promise.all([
        db.from('courses').select('id').eq('learning_path_id', id).eq('user_id', userId),
        db.from('learning_sessions').select('id').eq('learning_path_id', id).eq('user_id', userId),
      ]);
      if (courses.data?.length) related.linked_course_ids = courses.data.map((r: { id: string }) => r.id);
      if (sessions.data?.length) related.linked_learning_session_ids = sessions.data.map((r: { id: string }) => r.id);
    } else if (table === 'clients') {
      const { data: tx } = await db.from('business_transactions').select('id').eq('client_id', id).eq('user_id', userId);
      if (tx?.length) related.linked_client_transaction_ids = tx.map((r: { id: string }) => r.id);
    }
  } catch (err) {
    console.warn('[recycle-bin] failed collecting related data for', table, err);
  }

  return related;
}

/** Captures a full snapshot of a record (and its cascade-deleted children) right before deletion. */
export async function archiveBeforeDelete(
  table: string,
  record: Record<string, unknown>,
  userId: string,
): Promise<boolean> {
  const meta = RESTORABLE_TABLES[table];
  if (!meta) return false;

  const originalId = String(record.id);
  const title = deriveTitle(table, record);
  const subtitle = deriveSubtitle(table, record);
  const relatedData = await collectRelatedData(table, record, userId);

  return archiveCustomRecycleEntry({
    sourceTable: table,
    entityType: meta.entityType,
    originalId,
    title,
    subtitle,
    payload: record,
    relatedData,
    userId,
  });
}

/** Archives a custom snapshot (e.g. Daily Tracker month removal or University Hub item) into Recycle Bin. */
export async function archiveCustomRecycleEntry(params: {
  sourceTable: string;
  entityType: string;
  originalId: string;
  title: string;
  subtitle: string | null;
  payload: Record<string, unknown>;
  relatedData?: Record<string, unknown>;
  userId: string;
}): Promise<boolean> {
  const { sourceTable, entityType, originalId, title, subtitle, payload, relatedData = {}, userId } = params;
  const db = getAdmin();
  const dedicated = await useDedicatedTable();

  if (dedicated) {
    const { error } = await db.from('recycle_bin').insert({
      user_id: userId,
      source_table: sourceTable,
      entity_type: entityType,
      original_id: originalId,
      title,
      subtitle,
      payload,
      related_data: relatedData,
    });
    if (!error) return true;
    if (!isMissingTableError(error)) {
      console.warn('[recycle-bin] insert into recycle_bin failed, falling back to activity_logs:', error.message);
    } else {
      dedicatedTableAvailable = false;
    }
  }

  const { error: fallbackErr } = await db.from('activity_logs').insert({
    user_id: userId,
    action: 'recycle_bin',
    entity_type: entityType,
    entity_id: originalId,
    metadata: {
      source_table: sourceTable,
      entity_type: entityType,
      title,
      subtitle,
      payload,
      related_data: relatedData,
    },
  });
  if (fallbackErr) {
    console.warn('[recycle-bin] fallback archive failed:', fallbackErr.message);
    return false;
  }
  return true;
}

function hydrateEntry(raw: {
  id: string;
  user_id: string;
  source_table: string;
  entity_type: string;
  original_id: string;
  title: string;
  subtitle: string | null;
  payload: Record<string, unknown>;
  related_data: Record<string, unknown>;
  deleted_at: string;
}): RecycleBinEntry {
  const meta = RESTORABLE_TABLES[raw.source_table];
  return {
    id: raw.id,
    user_id: raw.user_id,
    source_table: raw.source_table,
    entity_type: raw.entity_type,
    label: meta?.label ?? raw.entity_type,
    group: meta?.group ?? 'Other',
    icon: meta?.icon ?? 'bi-trash3',
    href_prefix: meta?.hrefPrefix,
    original_id: raw.original_id,
    title: raw.title,
    subtitle: raw.subtitle,
    payload: raw.payload ?? {},
    related_data: raw.related_data ?? {},
    deleted_at: raw.deleted_at,
  };
}

function mapActivityLogRow(row: Record<string, unknown>): RecycleBinEntry | null {
  const md = (row.metadata && typeof row.metadata === 'object') ? (row.metadata as Record<string, unknown>) : null;
  if (!md || typeof md.source_table !== 'string' || !md.payload || typeof md.payload !== 'object') {
    return null;
  }
  return hydrateEntry({
    id: String(row.id),
    user_id: String(row.user_id),
    source_table: String(md.source_table),
    entity_type: String(md.entity_type ?? row.entity_type ?? 'item'),
    original_id: String(row.entity_id ?? (md.payload as Record<string, unknown>).id ?? row.id),
    title: String(md.title ?? 'Deleted item'),
    subtitle: typeof md.subtitle === 'string' ? md.subtitle : null,
    payload: md.payload as Record<string, unknown>,
    related_data: (md.related_data && typeof md.related_data === 'object') ? (md.related_data as Record<string, unknown>) : {},
    deleted_at: String(row.created_at),
  });
}

export async function listRecycleBinItems(
  userId: string,
  options: { search?: string; group?: string; sourceTable?: string } = {},
): Promise<RecycleBinEntry[]> {
  const db = getAdmin();
  const dedicated = await useDedicatedTable();
  const entries: RecycleBinEntry[] = [];

  if (dedicated) {
    const { data, error } = await db
      .from('recycle_bin')
      .select('*')
      .eq('user_id', userId)
      .order('deleted_at', { ascending: false })
      .limit(500);
    if (error && !isMissingTableError(error)) {
      throw new AppError(error.message, 500, 'DATABASE_ERROR');
    }
    if (!error && data) {
      for (const row of data as Array<Record<string, unknown>>) {
        entries.push(
          hydrateEntry({
            id: String(row.id),
            user_id: String(row.user_id),
            source_table: String(row.source_table),
            entity_type: String(row.entity_type),
            original_id: String(row.original_id),
            title: String(row.title),
            subtitle: typeof row.subtitle === 'string' ? row.subtitle : null,
            payload: (row.payload as Record<string, unknown>) ?? {},
            related_data: (row.related_data as Record<string, unknown>) ?? {},
            deleted_at: String(row.deleted_at),
          }),
        );
      }
    }
  }

  // Always also include any fallback rows from activity_logs so nothing is ever orphaned across migrations
  const { data: fallbackRows, error: fbErr } = await db
    .from('activity_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('action', 'recycle_bin')
    .order('created_at', { ascending: false })
    .limit(500);

  if (fbErr) throw new AppError(fbErr.message, 500, 'DATABASE_ERROR');
  const seenIds = new Set(entries.map((e) => e.id));
  for (const row of (fallbackRows ?? []) as Array<Record<string, unknown>>) {
    const mapped = mapActivityLogRow(row);
    if (mapped && !seenIds.has(mapped.id)) {
      entries.push(mapped);
    }
  }

  entries.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));

  const q = (options.search ?? '').trim().toLowerCase();
  const group = (options.group ?? '').trim().toLowerCase();
  const sourceTable = (options.sourceTable ?? '').trim().toLowerCase();

  return entries.filter((item) => {
    if (group && item.group.toLowerCase() !== group) return false;
    if (sourceTable && item.source_table.toLowerCase() !== sourceTable) return false;
    if (q) {
      const hay = `${item.title} ${item.subtitle ?? ''} ${item.label} ${item.group}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export async function countRecycleBinItems(userId: string): Promise<number> {
  const db = getAdmin();
  let total = 0;
  if (await useDedicatedTable()) {
    const { count } = await db.from('recycle_bin').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    total += count ?? 0;
  }
  const { count: fbCount } = await db
    .from('activity_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('action', 'recycle_bin');
  total += fbCount ?? 0;
  return total;
}

async function getRecycleBinEntry(itemId: string, userId: string): Promise<{ entry: RecycleBinEntry; storage: 'recycle_bin' | 'activity_logs' }> {
  const db = getAdmin();
  if (await useDedicatedTable()) {
    const { data, error } = await db
      .from('recycle_bin')
      .select('*')
      .eq('id', itemId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data) {
      const row = data as Record<string, unknown>;
      return {
        storage: 'recycle_bin',
        entry: hydrateEntry({
          id: String(row.id),
          user_id: String(row.user_id),
          source_table: String(row.source_table),
          entity_type: String(row.entity_type),
          original_id: String(row.original_id),
          title: String(row.title),
          subtitle: typeof row.subtitle === 'string' ? row.subtitle : null,
          payload: (row.payload as Record<string, unknown>) ?? {},
          related_data: (row.related_data as Record<string, unknown>) ?? {},
          deleted_at: String(row.deleted_at),
        }),
      };
    }
  }

  const { data: fb, error: fbErr } = await db
    .from('activity_logs')
    .select('*')
    .eq('id', itemId)
    .eq('user_id', userId)
    .eq('action', 'recycle_bin')
    .maybeSingle();

  if (fbErr) throw new AppError(fbErr.message, 500, 'DATABASE_ERROR');
  if (!fb) notFound('Deleted item not found in Recycle Bin');
  const mapped = mapActivityLogRow(fb as Record<string, unknown>);
  if (!mapped) notFound('Deleted item snapshot is corrupted');
  return { storage: 'activity_logs', entry: mapped };
}

async function removeEntryRecord(itemId: string, userId: string, storage: 'recycle_bin' | 'activity_logs'): Promise<void> {
  const db = getAdmin();
  if (storage === 'recycle_bin') {
    await db.from('recycle_bin').delete().eq('id', itemId).eq('user_id', userId);
  } else {
    await db.from('activity_logs').delete().eq('id', itemId).eq('user_id', userId).eq('action', 'recycle_bin');
  }
}

async function rowExists(table: string, id: string, userId: string): Promise<boolean> {
  const { data } = await getAdmin().from(table).select('id').eq('id', id).eq('user_id', userId).maybeSingle();
  return Boolean(data);
}

export async function restoreRecycleBinItem(
  itemId: string,
  userId: string,
  req: Request,
): Promise<{ restored: boolean; id: string; source_table: string; entity_type: string; label: string; title: string }> {
  const { entry, storage } = await getRecycleBinEntry(itemId, userId);
  const meta = RESTORABLE_TABLES[entry.source_table];
  if (!meta) {
    throw new AppError('This record type cannot be restored.', 400, 'UNSUPPORTED_RESTORE');
  }

  // Custom restore flows for dual-storage Tracker and University Hub modules
  if (entry.source_table === 'habit_tracker_month' || entry.source_table === 'habit_trackers') {
    const trackerStore = await import('./trackerStore.js');
    const logs = Array.isArray(entry.related_data?.logs)
      ? (entry.related_data.logs as Array<{ log_date?: string }>)
      : [];
    let restoredId = entry.original_id;

    if (entry.source_table === 'habit_tracker_month') {
      const month = String(entry.payload.month ?? '');
      const snap = (entry.payload.tracker as Record<string, unknown>) ?? {};
      const wasOnlyMonth = Boolean(entry.payload.was_only_month);
      try {
        const restored = await trackerStore.restoreTrackerForMonth(entry.original_id, userId, month);
        restoredId = restored.id;
      } catch {
        const recreated = await trackerStore.createTracker(userId, {
          title: String(snap.title ?? entry.title),
          item_type: (['project', 'lesson', 'habit'].includes(String(snap.item_type))
            ? String(snap.item_type)
            : 'project') as 'project' | 'lesson' | 'habit',
          project_id: typeof snap.project_id === 'string' ? snap.project_id : null,
          course_id: typeof snap.course_id === 'string' ? snap.course_id : null,
          learning_path_id: typeof snap.learning_path_id === 'string' ? snap.learning_path_id : null,
          color: typeof snap.color === 'string' ? snap.color : '#22c55e',
          assigned_days: Array.isArray(snap.assigned_days) ? (snap.assigned_days as number[]) : [0, 1, 2, 3, 4, 5, 6],
          monthly_target: Number(snap.monthly_target) || 20,
          only_month: wasOnlyMonth && month ? month : null,
        });
        restoredId = recreated.id;
      }
    } else {
      const snap = entry.payload;
      const recreated = await trackerStore.createTracker(userId, {
        title: String(snap.title ?? entry.title),
        item_type: (['project', 'lesson', 'habit'].includes(String(snap.item_type))
          ? String(snap.item_type)
          : 'project') as 'project' | 'lesson' | 'habit',
        project_id: typeof snap.project_id === 'string' ? snap.project_id : null,
        course_id: typeof snap.course_id === 'string' ? snap.course_id : null,
        learning_path_id: typeof snap.learning_path_id === 'string' ? snap.learning_path_id : null,
        color: typeof snap.color === 'string' ? snap.color : '#22c55e',
        assigned_days: Array.isArray(snap.assigned_days) ? (snap.assigned_days as number[]) : [0, 1, 2, 3, 4, 5, 6],
        monthly_target: Number(snap.monthly_target) || 20,
        only_month: typeof snap.only_month === 'string' ? snap.only_month : null,
      });
      if (Array.isArray(snap.excluded_months) && snap.excluded_months.length > 0) {
        await trackerStore.updateTracker(recreated.id, userId, {
          excluded_months: snap.excluded_months as string[],
        });
      }
      restoredId = recreated.id;
    }

    for (const log of logs) {
      if (typeof log.log_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(log.log_date)) {
        await trackerStore.toggleTrackerDay(restoredId, log.log_date, userId, true).catch(() => undefined);
      }
    }

    await removeEntryRecord(itemId, userId, storage);
    logActivity(req, 'restore', entry.entity_type, restoredId, { title: entry.title });
    return {
      restored: true,
      id: restoredId,
      source_table: entry.source_table,
      entity_type: entry.entity_type,
      label: entry.label,
      title: entry.title,
    };
  }

  if (entry.source_table === 'university_items') {
    const uniStore = await import('./universityStore.js');
    const snap = entry.payload;
    const recreated = await uniStore.createUniversityItem(userId, {
      item_type: (['assignment', 'presentation', 'project', 'video'].includes(String(snap.item_type))
        ? String(snap.item_type)
        : 'assignment') as 'assignment' | 'presentation' | 'project' | 'video',
      title: String(snap.title ?? entry.title),
      course_name: typeof snap.course_name === 'string' ? snap.course_name : 'General',
      semester: typeof snap.semester === 'string' ? snap.semester : null,
      description: typeof snap.description === 'string' ? snap.description : null,
      status: typeof snap.status === 'string' ? snap.status : 'Pending',
      due_date: typeof snap.due_date === 'string' ? snap.due_date : null,
      grade: typeof snap.grade === 'string' ? snap.grade : null,
      external_url: typeof snap.external_url === 'string' ? snap.external_url : null,
      youtube_url: typeof snap.youtube_url === 'string' ? snap.youtube_url : null,
      file_path: typeof snap.file_path === 'string' ? snap.file_path : null,
      file_name: typeof snap.file_name === 'string' ? snap.file_name : null,
      progress: Number(snap.progress) || 0,
      watched: Boolean(snap.watched),
      study_notes: typeof snap.study_notes === 'string' ? snap.study_notes : null,
      tags: Array.isArray(snap.tags) ? (snap.tags as string[]) : [],
    });
    await removeEntryRecord(itemId, userId, storage);
    logActivity(req, 'restore', entry.entity_type, recreated.id, { title: entry.title });
    return {
      restored: true,
      id: recreated.id,
      source_table: entry.source_table,
      entity_type: entry.entity_type,
      label: entry.label,
      title: entry.title,
    };
  }

  const db = getAdmin();
  const payload: Record<string, unknown> = { ...entry.payload, user_id: userId };

  // Check required parents (e.g., milestone requires project; subtask requires task)
  for (const fk of meta.requiredParentFks ?? []) {
    const parentId = payload[fk.column];
    if (typeof parentId !== 'string' || !(await rowExists(fk.table, parentId, userId))) {
      throw new AppError(
        `Please restore the parent ${fk.parentLabel} first before restoring "${entry.title}".`,
        409,
        'PARENT_MISSING',
      );
    }
  }

  // Null out optional parent links if those parent records are still deleted
  for (const fk of meta.nullableParentFks ?? []) {
    const parentId = payload[fk.column];
    if (typeof parentId === 'string' && !(await rowExists(fk.table, parentId, userId))) {
      payload[fk.column] = null;
    }
  }

  // Handle unique conflicts gracefully (e.g. project slug, skill name, duplicate id)
  if (typeof payload.id === 'string' && (await rowExists(entry.source_table, payload.id, userId))) {
    delete payload.id;
  }

  if (entry.source_table === 'projects' && typeof payload.slug === 'string') {
    const { data: slugClash } = await db
      .from('projects')
      .select('id')
      .eq('user_id', userId)
      .eq('slug', payload.slug)
      .maybeSingle();
    if (slugClash) {
      payload.slug = `${payload.slug}-restored-${Date.now().toString(36).slice(-4)}`;
    }
  }

  if (entry.source_table === 'skills' && typeof payload.name === 'string') {
    const { data: nameClash } = await db
      .from('skills')
      .select('id')
      .eq('user_id', userId)
      .eq('name', payload.name)
      .maybeSingle();
    if (nameClash) {
      payload.name = `${payload.name} (Restored)`;
    }
  }

  const { data: inserted, error: insertErr } = await db
    .from(entry.source_table)
    .insert(payload)
    .select()
    .single();

  if (insertErr || !inserted) {
    throw new AppError(insertErr?.message || 'Could not restore record', 400, 'RESTORE_FAILED');
  }

  const restoredId = String((inserted as Record<string, unknown>).id);
  const related = entry.related_data ?? {};

  // Restore cascade-deleted children & re-link soft-unlinked references (best-effort)
  try {
    if (entry.source_table === 'projects') {
      const milestones = related.project_milestones as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(milestones) && milestones.length) {
        await db.from('project_milestones').insert(
          milestones.map((m) => ({ ...m, user_id: userId, project_id: restoredId })),
        );
      }
      const relinkPairs: Array<[string, unknown]> = [
        ['tasks', related.linked_task_ids],
        ['notes', related.linked_note_ids],
        ['calendar_events', related.linked_event_ids],
        ['focus_sessions', related.linked_focus_ids],
        ['business_transactions', related.linked_transaction_ids],
      ];
      for (const [childTable, ids] of relinkPairs) {
        if (Array.isArray(ids) && ids.length) {
          await db.from(childTable).update({ project_id: restoredId }).in('id', ids as string[]).eq('user_id', userId).is('project_id', null);
        }
      }
    } else if (entry.source_table === 'tasks') {
      const tags = related.tags as string[] | undefined;
      if (Array.isArray(tags) && tags.length) {
        await db.from('task_tags').insert(
          [...new Set(tags)].map((tag) => ({ user_id: userId, task_id: restoredId, tag })),
        );
      }
      const subtasks = related.subtasks as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(subtasks) && subtasks.length) {
        await db.from('subtasks').insert(
          subtasks.map((s) => ({ ...s, user_id: userId, task_id: restoredId })),
        );
      }
    } else if (entry.source_table === 'notes') {
      const tags = related.tags as string[] | undefined;
      if (Array.isArray(tags) && tags.length) {
        await db.from('note_tags').insert(
          [...new Set(tags)].map((tag) => ({ user_id: userId, note_id: restoredId, tag })),
        );
      }
    } else if (entry.source_table === 'goals') {
      const milestones = related.goal_milestones as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(milestones) && milestones.length) {
        await db.from('goal_milestones').insert(
          milestones.map((m) => ({ ...m, user_id: userId, goal_id: restoredId })),
        );
      }
    } else if (entry.source_table === 'research_projects') {
      const experiments = related.research_experiments as Array<Record<string, unknown>> | undefined;
      if (Array.isArray(experiments) && experiments.length) {
        await db.from('research_experiments').insert(
          experiments.map((ex) => ({ ...ex, user_id: userId, research_project_id: restoredId })),
        );
      }
      const paperIds = related.linked_paper_ids as string[] | undefined;
      if (Array.isArray(paperIds) && paperIds.length) {
        await db.from('research_papers').update({ research_project_id: restoredId }).in('id', paperIds).eq('user_id', userId).is('research_project_id', null);
      }
    } else if (entry.source_table === 'learning_paths') {
      const courseIds = related.linked_course_ids as string[] | undefined;
      if (Array.isArray(courseIds) && courseIds.length) {
        await db.from('courses').update({ learning_path_id: restoredId }).in('id', courseIds).eq('user_id', userId).is('learning_path_id', null);
      }
      const sessionIds = related.linked_learning_session_ids as string[] | undefined;
      if (Array.isArray(sessionIds) && sessionIds.length) {
        await db.from('learning_sessions').update({ learning_path_id: restoredId }).in('id', sessionIds).eq('user_id', userId).is('learning_path_id', null);
      }
    } else if (entry.source_table === 'clients') {
      const txIds = related.linked_client_transaction_ids as string[] | undefined;
      if (Array.isArray(txIds) && txIds.length) {
        await db.from('business_transactions').update({ client_id: restoredId }).in('id', txIds).eq('user_id', userId).is('client_id', null);
      }
    }
  } catch (err) {
    console.warn('[recycle-bin] restored parent but child restore had a warning:', err);
  }

  await removeEntryRecord(itemId, userId, storage);
  logActivity(req, 'restore', entry.entity_type, restoredId, { title: entry.title });

  return {
    restored: true,
    id: restoredId,
    source_table: entry.source_table,
    entity_type: entry.entity_type,
    label: entry.label,
    title: entry.title,
  };
}

export async function permanentlyDeleteRecycleBinItem(itemId: string, userId: string): Promise<void> {
  const { storage } = await getRecycleBinEntry(itemId, userId);
  await removeEntryRecord(itemId, userId, storage);
}

export async function emptyRecycleBin(userId: string, ids?: string[]): Promise<{ deleted: number }> {
  const db = getAdmin();
  let deleted = 0;

  if (Array.isArray(ids) && ids.length > 0) {
    if (await useDedicatedTable()) {
      const { data } = await db.from('recycle_bin').delete().in('id', ids).eq('user_id', userId).select('id');
      deleted += data?.length ?? 0;
    }
    const { data: fb } = await db
      .from('activity_logs')
      .delete()
      .in('id', ids)
      .eq('user_id', userId)
      .eq('action', 'recycle_bin')
      .select('id');
    deleted += fb?.length ?? 0;
    return { deleted };
  }

  if (await useDedicatedTable()) {
    const { data } = await db.from('recycle_bin').delete().eq('user_id', userId).select('id');
    deleted += data?.length ?? 0;
  }
  const { data: fb } = await db
    .from('activity_logs')
    .delete()
    .eq('user_id', userId)
    .eq('action', 'recycle_bin')
    .select('id');
  deleted += fb?.length ?? 0;
  return { deleted };
}

const BULK_DELETABLE_TABLES = new Set<string>([...Object.keys(RESTORABLE_TABLES), 'notifications']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Owner-scoped bulk delete across any allowlisted workspace table.
 * Automatically archives every restorable item (plus its children) into the Recycle Bin before deleting.
 */
export async function bulkDeleteRecords(
  table: string,
  ids: string[],
  userId: string,
  req: Request,
): Promise<{ deleted: number; archived: boolean }> {
  if (!BULK_DELETABLE_TABLES.has(table)) {
    throw new AppError(`Bulk delete is not supported for "${table}".`, 400, 'INVALID_TABLE');
  }
  const uniqueIds = [...new Set(ids.filter((id) => typeof id === 'string' && UUID_RE.test(id)))].slice(0, 200);
  if (uniqueIds.length === 0) {
    return { deleted: 0, archived: isRestorableTable(table) };
  }

  const db = getAdmin();
  const { data: rows, error: fetchErr } = await db
    .from(table)
    .select('*')
    .in('id', uniqueIds)
    .eq('user_id', userId);

  if (fetchErr) throw new AppError(fetchErr.message, 500, 'DATABASE_ERROR');
  const ownedRows = (rows ?? []) as Array<Record<string, unknown>>;
  if (ownedRows.length === 0) {
    return { deleted: 0, archived: isRestorableTable(table) };
  }

  const restorable = isRestorableTable(table);
  if (restorable) {
    for (const row of ownedRows) {
      await archiveBeforeDelete(table, row, userId);
    }
  }

  const ownedIds = ownedRows.map((r) => String(r.id));
  const { error: delErr } = await db
    .from(table)
    .delete()
    .in('id', ownedIds)
    .eq('user_id', userId);

  if (delErr) throw new AppError(delErr.message, 500, 'DATABASE_ERROR');

  const entityLabel = RESTORABLE_TABLES[table]?.entityType ?? table;
  logActivity(req, 'bulk_delete', entityLabel, null, { count: ownedIds.length, table });

  return { deleted: ownedIds.length, archived: restorable };
}

