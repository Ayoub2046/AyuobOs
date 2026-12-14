import { randomUUID } from 'node:crypto';
import { getAdmin } from './supabase.js';
import { AppError, notFound } from '../utils/response.js';
import { archiveCustomRecycleEntry } from './recycleBin.js';
import { createTracker, listTrackersAndLogs, toggleTrackerDay } from './trackerStore.js';

export type UniversityItemType = 'assignment' | 'presentation' | 'project' | 'video';
export type LinkedEntityType = 'learning_path' | 'project' | 'university_item';

export interface VideoSection {
  id: string;
  title: string;
  timestamp?: string | null;
  completed: boolean;
  completed_at?: string | null;
}

export interface UniversityItemRecord {
  id: string;
  user_id: string;
  item_type: UniversityItemType;
  title: string;
  course_name: string;
  semester: string | null;
  description: string | null;
  status: string;
  due_date: string | null;
  grade: string | null;
  external_url: string | null;
  youtube_url: string | null;
  youtube_id: string | null;
  file_path: string | null;
  file_name: string | null;
  progress: number;
  watched: boolean;
  study_notes: string | null;
  linked_note_id: string | null;
  linked_entity_type: LinkedEntityType | null;
  linked_entity_id: string | null;
  linked_entity_title: string | null;
  linked_tracker_id: string | null;
  auto_track_daily: boolean;
  video_sections: VideoSection[];
  tags: string[];
  created_at: string;
  updated_at: string;
}

const FALLBACK_ACTION = 'ayuob_university_item';
const META_ACTION = 'ayuob_university_meta';

const EXTENDED_KEYS = [
  'linked_note_id',
  'linked_entity_type',
  'linked_entity_id',
  'linked_entity_title',
  'linked_tracker_id',
  'auto_track_daily',
  'video_sections',
] as const;

let dedicatedTableReady: boolean | null = null;
let extendedColumnsReady: boolean | null = null;

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('university_items') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')))
  );
}

function isMissingColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    msg.includes('column') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find'))
  );
}

async function hasDedicatedTable(): Promise<boolean> {
  if (dedicatedTableReady !== null) return dedicatedTableReady;
  const { error } = await getAdmin().from('university_items').select('id').limit(1);
  if (!error) {
    dedicatedTableReady = true;
    return true;
  }
  if (isMissingTable(error)) {
    dedicatedTableReady = false;
    return false;
  }
  return false;
}

async function hasExtendedColumns(): Promise<boolean> {
  if (!(await hasDedicatedTable())) return false;
  if (extendedColumnsReady !== null) return extendedColumnsReady;
  const { error } = await getAdmin()
    .from('university_items')
    .select('linked_note_id, linked_entity_type, linked_entity_id, linked_entity_title, linked_tracker_id, auto_track_daily, video_sections')
    .limit(1);
  if (!error) {
    extendedColumnsReady = true;
    return true;
  }
  if (isMissingColumn(error)) {
    extendedColumnsReady = false;
    return false;
  }
  return false;
}

async function loadMetaMap(userId: string): Promise<Map<string, Record<string, unknown>>> {
  const { data } = await getAdmin()
    .from('activity_logs')
    .select('entity_id, metadata')
    .eq('user_id', userId)
    .eq('action', META_ACTION)
    .limit(1000);
  const map = new Map<string, Record<string, unknown>>();
  for (const row of data ?? []) {
    if (row.entity_id) {
      map.set(String(row.entity_id), (row.metadata as Record<string, unknown>) ?? {});
    }
  }
  return map;
}

async function upsertMetaRecord(userId: string, itemId: string, patch: Record<string, unknown>): Promise<void> {
  const db = getAdmin();
  const { data: existing } = await db
    .from('activity_logs')
    .select('id, metadata')
    .eq('user_id', userId)
    .eq('action', META_ACTION)
    .eq('entity_id', itemId)
    .maybeSingle();

  const merged = { ...((existing?.metadata as Record<string, unknown>) ?? {}), ...patch };
  if (existing?.id) {
    await db.from('activity_logs').update({ metadata: merged }).eq('id', existing.id).eq('user_id', userId);
  } else {
    await db.from('activity_logs').insert({
      user_id: userId,
      action: META_ACTION,
      entity_type: 'university_item',
      entity_id: itemId,
      metadata: merged,
    });
  }
}

export function extractYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const match = u.pathname.match(/\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    /* ignore malformed URL */
  }
  const fallback = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/);
  return fallback ? fallback[1] : null;
}

export function normalizeVideoSections(raw: unknown): VideoSection[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoSection[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const title = String(obj.title ?? '').trim();
    if (!title) continue;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : randomUUID();
    const ts = typeof obj.timestamp === 'string' && obj.timestamp.trim() ? obj.timestamp.trim().slice(0, 16) : null;
    const completed = Boolean(obj.completed);
    const completedAt =
      completed && typeof obj.completed_at === 'string' && obj.completed_at.trim()
        ? obj.completed_at.trim()
        : completed
          ? new Date().toISOString()
          : null;
    out.push({ id, title: title.slice(0, 200), timestamp: ts, completed, completed_at: completedAt });
  }
  return out.slice(0, 100);
}

function normalizeLinkedEntityType(val: unknown): LinkedEntityType | null {
  if (val === 'learning_path' || val === 'project' || val === 'university_item') return val;
  return null;
}

function normalizeItem(row: Record<string, unknown>, idOverride?: string, createdAtOverride?: string): UniversityItemRecord {
  const ytUrl = typeof row.youtube_url === 'string' && row.youtube_url.trim() ? row.youtube_url.trim() : null;
  const ytId = (typeof row.youtube_id === 'string' && row.youtube_id.trim()) || extractYouTubeId(ytUrl);
  const linkedType = normalizeLinkedEntityType(row.linked_entity_type);
  const linkedId = typeof row.linked_entity_id === 'string' && row.linked_entity_id.trim() ? row.linked_entity_id.trim() : null;
  const linkedTitle =
    typeof row.linked_entity_title === 'string' && row.linked_entity_title.trim() ? row.linked_entity_title.trim() : null;

  return {
    id: idOverride ?? String(row.id),
    user_id: String(row.user_id),
    item_type: (['assignment', 'presentation', 'project', 'video'].includes(String(row.item_type))
      ? String(row.item_type)
      : 'assignment') as UniversityItemType,
    title: String(row.title ?? 'Untitled'),
    course_name: typeof row.course_name === 'string' && row.course_name.trim() ? row.course_name.trim() : 'General',
    semester: typeof row.semester === 'string' && row.semester.trim() ? row.semester.trim() : null,
    description: typeof row.description === 'string' ? row.description : null,
    status: typeof row.status === 'string' && row.status.trim() ? row.status.trim() : 'Pending',
    due_date: typeof row.due_date === 'string' && row.due_date.trim() ? row.due_date.trim() : null,
    grade: typeof row.grade === 'string' && row.grade.trim() ? row.grade.trim() : null,
    external_url: typeof row.external_url === 'string' && row.external_url.trim() ? row.external_url.trim() : null,
    youtube_url: ytUrl,
    youtube_id: ytId,
    file_path: typeof row.file_path === 'string' && row.file_path.trim() ? row.file_path.trim() : null,
    file_name: typeof row.file_name === 'string' && row.file_name.trim() ? row.file_name.trim() : null,
    progress: Math.min(100, Math.max(0, Number(row.progress) || 0)),
    watched: Boolean(row.watched),
    study_notes: typeof row.study_notes === 'string' ? row.study_notes : null,
    linked_note_id: typeof row.linked_note_id === 'string' && row.linked_note_id.trim() ? row.linked_note_id.trim() : null,
    linked_entity_type: linkedId ? linkedType : null,
    linked_entity_id: linkedType ? linkedId : null,
    linked_entity_title: linkedType && linkedId ? linkedTitle : null,
    linked_tracker_id:
      typeof row.linked_tracker_id === 'string' && row.linked_tracker_id.trim() ? row.linked_tracker_id.trim() : null,
    auto_track_daily: row.auto_track_daily !== false,
    video_sections: normalizeVideoSections(row.video_sections),
    tags: Array.isArray(row.tags) ? (row.tags as unknown[]).map(String).filter(Boolean) : [],
    created_at: createdAtOverride ?? String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? createdAtOverride ?? new Date().toISOString()),
  };
}

export async function listUniversityItems(
  userId: string,
  options: { itemType?: string; search?: string; entityType?: string; entityId?: string } = {},
): Promise<UniversityItemRecord[]> {
  const db = getAdmin();
  let rows: UniversityItemRecord[] = [];

  if (await hasDedicatedTable()) {
    let query = db.from('university_items').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (options.itemType && ['assignment', 'presentation', 'project', 'video'].includes(options.itemType)) {
      query = query.eq('item_type', options.itemType);
    }
    const { data, error } = await query.limit(500);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');

    const useExtCols = await hasExtendedColumns();
    const metaMap = useExtCols ? null : await loadMetaMap(userId);
    rows = (data ?? []).map((r) => {
      const rec = r as Record<string, unknown>;
      const extra = metaMap ? metaMap.get(String(rec.id)) ?? {} : {};
      return normalizeItem({ ...rec, ...extra });
    });
  } else {
    const { data, error } = await db
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('action', FALLBACK_ACTION)
      .order('created_at', { ascending: false })
      .limit(500);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    rows = (data ?? []).map((r) =>
      normalizeItem({ ...((r.metadata as Record<string, unknown>) ?? {}), user_id: r.user_id }, String(r.id), String(r.created_at)),
    );
    if (options.itemType && ['assignment', 'presentation', 'project', 'video'].includes(options.itemType)) {
      rows = rows.filter((r) => r.item_type === options.itemType);
    }
  }

  if (options.entityType && ['learning_path', 'project', 'university_item'].includes(options.entityType)) {
    rows = rows.filter((r) => r.linked_entity_type === options.entityType);
  }
  if (options.entityId) {
    rows = rows.filter((r) => r.linked_entity_id === options.entityId);
  }

  const q = (options.search ?? '').trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) => {
      const hay = `${r.title} ${r.course_name} ${r.semester ?? ''} ${r.description ?? ''} ${r.linked_entity_title ?? ''} ${r.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }
  return rows;
}

export async function createUniversityItem(
  userId: string,
  input: Partial<UniversityItemRecord> & { item_type: UniversityItemType; title: string },
): Promise<UniversityItemRecord> {
  const db = getAdmin();
  const ytUrl = input.youtube_url?.trim() || null;
  const ytId = extractYouTubeId(ytUrl);
  if (input.item_type === 'video' && ytUrl && !ytId) {
    throw new AppError('Please enter a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).', 400, 'INVALID_YOUTUBE_URL');
  }

  const sections = normalizeVideoSections(input.video_sections);
  const computedProgress =
    sections.length > 0
      ? Math.round((sections.filter((s) => s.completed).length / sections.length) * 100)
      : Math.min(100, Math.max(0, Number(input.progress) || 0));
  const computedWatched = sections.length > 0 ? computedProgress === 100 : Boolean(input.watched);

  const linkedType = normalizeLinkedEntityType(input.linked_entity_type);
  const linkedId = input.linked_entity_id?.trim() || null;

  const fullPayload = {
    user_id: userId,
    item_type: input.item_type,
    title: input.title.trim(),
    course_name: input.course_name?.trim() || 'General',
    semester: input.semester?.trim() || null,
    description: input.description?.trim() || null,
    status: input.status?.trim() || (input.item_type === 'video' ? (computedWatched ? 'Watched' : 'To Watch') : 'Pending'),
    due_date: input.due_date || null,
    grade: input.grade?.trim() || null,
    external_url: input.external_url?.trim() || null,
    youtube_url: ytUrl,
    youtube_id: ytId,
    file_path: input.file_path || null,
    file_name: input.file_name || null,
    progress: computedProgress,
    watched: computedWatched,
    study_notes: input.study_notes ?? null,
    linked_note_id: input.linked_note_id || null,
    linked_entity_type: linkedId ? linkedType : null,
    linked_entity_id: linkedType ? linkedId : null,
    linked_entity_title: linkedType && linkedId ? (input.linked_entity_title?.trim() || null) : null,
    linked_tracker_id: input.linked_tracker_id?.trim() || null,
    auto_track_daily: input.auto_track_daily !== false,
    video_sections: sections,
    tags: Array.isArray(input.tags) ? [...new Set(input.tags.map((t) => t.trim()).filter(Boolean))] : [],
  };

  if (await hasDedicatedTable()) {
    const useExt = await hasExtendedColumns();
    if (useExt) {
      const { data, error } = await db.from('university_items').insert(fullPayload).select('*').single();
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
      return normalizeItem(data as Record<string, unknown>);
    }

    const corePayload: Record<string, unknown> = { ...fullPayload };
    const extraPayload: Record<string, unknown> = {};
    for (const key of EXTENDED_KEYS) {
      extraPayload[key] = corePayload[key];
      delete corePayload[key];
    }
    const { data, error } = await db.from('university_items').insert(corePayload).select('*').single();
    if (error || !data) throw new AppError(error?.message || 'Could not save university item', 400, 'DATABASE_ERROR');
    const savedId = String((data as Record<string, unknown>).id);
    await upsertMetaRecord(userId, savedId, extraPayload);
    return normalizeItem({ ...(data as Record<string, unknown>), ...extraPayload });
  }

  const now = new Date().toISOString();
  const { data, error } = await db
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: FALLBACK_ACTION,
      entity_type: fullPayload.item_type,
      entity_id: randomUUID(),
      metadata: { ...fullPayload, updated_at: now },
    })
    .select('*')
    .single();
  if (error || !data) throw new AppError(error?.message || 'Could not save university item', 400, 'DATABASE_ERROR');
  return normalizeItem({ ...(data.metadata as Record<string, unknown>), user_id: userId }, String(data.id), String(data.created_at));
}

export async function updateUniversityItem(
  id: string,
  userId: string,
  patch: Partial<UniversityItemRecord>,
): Promise<UniversityItemRecord> {
  const db = getAdmin();
  const cleanPatch: Record<string, unknown> = { ...patch, updated_at: new Date().toISOString() };
  delete cleanPatch.id;
  delete cleanPatch.user_id;
  delete cleanPatch.created_at;

  if (typeof patch.youtube_url === 'string') {
    const ytUrl = patch.youtube_url.trim() || null;
    const ytId = extractYouTubeId(ytUrl);
    if (ytUrl && !ytId) {
      throw new AppError('Please enter a valid YouTube video URL.', 400, 'INVALID_YOUTUBE_URL');
    }
    cleanPatch.youtube_url = ytUrl;
    cleanPatch.youtube_id = ytId;
  }
  if (patch.video_sections !== undefined) {
    cleanPatch.video_sections = normalizeVideoSections(patch.video_sections);
  }
  if (patch.linked_entity_type === null || patch.linked_entity_id === null) {
    cleanPatch.linked_entity_type = null;
    cleanPatch.linked_entity_id = null;
    cleanPatch.linked_entity_title = null;
  }

  if (await hasDedicatedTable()) {
    const useExt = await hasExtendedColumns();
    if (useExt) {
      const { data, error } = await db
        .from('university_items')
        .update(cleanPatch)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
      if (!data) notFound('Item not found');
      return normalizeItem(data as Record<string, unknown>);
    }

    const corePatch: Record<string, unknown> = { ...cleanPatch };
    const extraPatch: Record<string, unknown> = {};
    for (const key of EXTENDED_KEYS) {
      if (key in corePatch) {
        extraPatch[key] = corePatch[key];
        delete corePatch[key];
      }
    }
    const { data, error } = await db
      .from('university_items')
      .update(corePatch)
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    if (!data) notFound('Item not found');
    if (Object.keys(extraPatch).length > 0) {
      await upsertMetaRecord(userId, id, extraPatch);
    }
    const metaMap = await loadMetaMap(userId);
    return normalizeItem({ ...(data as Record<string, unknown>), ...(metaMap.get(id) ?? {}) });
  }

  const { data: existing, error: getErr } = await db
    .from('activity_logs')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .eq('action', FALLBACK_ACTION)
    .maybeSingle();
  if (getErr) throw new AppError(getErr.message, 500, 'DATABASE_ERROR');
  if (!existing) notFound('Item not found');

  const merged = { ...((existing.metadata as Record<string, unknown>) ?? {}), ...cleanPatch };
  const { data, error } = await db
    .from('activity_logs')
    .update({ metadata: merged })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error || !data) throw new AppError(error?.message || 'Could not update item', 400, 'DATABASE_ERROR');
  return normalizeItem({ ...(data.metadata as Record<string, unknown>), user_id: userId }, String(data.id), String(data.created_at));
}

export async function deleteUniversityItems(ids: string[], userId: string): Promise<{ deleted: number }> {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (!uniqueIds.length) return { deleted: 0 };
  const db = getAdmin();

  const allOwned = await listUniversityItems(userId);
  const toArchive = allOwned.filter((item) => uniqueIds.includes(item.id));
  for (const item of toArchive) {
    await archiveCustomRecycleEntry({
      sourceTable: 'university_items',
      entityType: 'university item',
      originalId: item.id,
      title: item.title,
      subtitle: `${item.item_type} · ${item.course_name}${item.semester ? ` · ${item.semester}` : ''}`,
      payload: item as unknown as Record<string, unknown>,
      relatedData: {},
      userId,
    });
  }

  if (await hasDedicatedTable()) {
    await db
      .from('activity_logs')
      .delete()
      .in('entity_id', uniqueIds)
      .eq('user_id', userId)
      .eq('action', META_ACTION);
    const { data, error } = await db
      .from('university_items')
      .delete()
      .in('id', uniqueIds)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    return { deleted: data?.length ?? 0 };
  }

  const { data, error } = await db
    .from('activity_logs')
    .delete()
    .in('id', uniqueIds)
    .eq('user_id', userId)
    .eq('action', FALLBACK_ACTION)
    .select('id');
  if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
  return { deleted: data?.length ?? 0 };
}

/* ============================================================================
   UNIFIED VIDEO CONNECTION & AUTO-TRACKING ENGINE
   ============================================================================ */

async function ensureLinkedTracker(
  userId: string,
  opts: {
    existingTrackerId?: string | null;
    entityType?: LinkedEntityType | null;
    entityId?: string | null;
    title: string;
  },
): Promise<{ trackerId: string; created: boolean }> {
  const { trackers, hidden_trackers } = await listTrackersAndLogs(userId);
  const all = [...trackers, ...hidden_trackers];

  if (opts.existingTrackerId) {
    const byId = all.find((t) => t.id === opts.existingTrackerId);
    if (byId) return { trackerId: byId.id, created: false };
  }
  if (opts.entityType === 'learning_path' && opts.entityId) {
    const byLp = all.find((t) => t.learning_path_id === opts.entityId);
    if (byLp) return { trackerId: byLp.id, created: false };
  }
  if (opts.entityType === 'project' && opts.entityId) {
    const byProj = all.find((t) => t.project_id === opts.entityId);
    if (byProj) return { trackerId: byProj.id, created: false };
  }
  const cleanTitle = opts.title.trim().toLowerCase();
  const byTitle = all.find((t) => t.title.trim().toLowerCase() === cleanTitle);
  if (byTitle) return { trackerId: byTitle.id, created: false };

  const created = await createTracker(userId, {
    title: opts.title.trim().slice(0, 180) || 'Video Study',
    item_type: opts.entityType === 'learning_path' ? 'lesson' : 'project',
    project_id: opts.entityType === 'project' ? (opts.entityId || null) : null,
    learning_path_id: opts.entityType === 'learning_path' ? (opts.entityId || null) : null,
    color:
      opts.entityType === 'learning_path'
        ? '#2563eb'
        : opts.entityType === 'university_item'
          ? '#7c3aed'
          : '#22c55e',
    assigned_days: [0, 1, 2, 3, 4, 5, 6],
    monthly_target: 20,
  });
  return { trackerId: created.id, created: true };
}

export interface ConnectVideoInput {
  entity_type: LinkedEntityType;
  entity_id: string;
  entity_title: string;
  course_name?: string;
  existing_video_id?: string | null;
  youtube_url?: string | null;
  video_title?: string | null;
  description?: string | null;
  sections?: Array<{ title: string; timestamp?: string | null; completed?: boolean }>;
  auto_track_daily?: boolean;
  ensure_tracker?: boolean;
  tags?: string[];
}

/**
 * Connects a new YouTube URL OR an existing Video Studio video to any Learning Path, Project, or University item.
 * Optionally ensures a matching Daily Tracker row so watching/completing sections auto-checks today.
 */
export async function connectVideoToEntity(
  userId: string,
  input: ConnectVideoInput,
): Promise<{ video: UniversityItemRecord; tracker_id: string | null; tracker_created: boolean }> {
  const autoTrack = input.auto_track_daily !== false;
  const shouldEnsureTracker = input.ensure_tracker !== false && autoTrack;

  let trackerId: string | null = null;
  let trackerCreated = false;
  if (shouldEnsureTracker) {
    const ensured = await ensureLinkedTracker(userId, {
      entityType: input.entity_type,
      entityId: input.entity_id,
      title: input.entity_title,
    });
    trackerId = ensured.trackerId;
    trackerCreated = ensured.created;
  }

  const incomingSections: VideoSection[] = (input.sections ?? [])
    .map((s) => ({
      id: randomUUID(),
      title: String(s.title ?? '').trim(),
      timestamp: s.timestamp?.trim() || null,
      completed: Boolean(s.completed),
      completed_at: s.completed ? new Date().toISOString() : null,
    }))
    .filter((s) => s.title.length > 0);

  let video: UniversityItemRecord;

  if (input.existing_video_id) {
    const all = await listUniversityItems(userId, { itemType: 'video' });
    const existing = all.find((v) => v.id === input.existing_video_id);
    if (!existing) notFound('Selected video not found');

    const nextSections = existing.video_sections.length > 0 ? existing.video_sections : incomingSections;
    video = await updateUniversityItem(existing.id, userId, {
      linked_entity_type: input.entity_type,
      linked_entity_id: input.entity_id,
      linked_entity_title: input.entity_title.trim(),
      linked_tracker_id: trackerId ?? existing.linked_tracker_id,
      auto_track_daily: autoTrack,
      video_sections: nextSections,
    });
  } else {
    const ytUrl = input.youtube_url?.trim() || '';
    const ytId = extractYouTubeId(ytUrl);
    if (!ytUrl || !ytId) {
      throw new AppError('Please provide a valid YouTube URL or pick an existing video.', 400, 'INVALID_YOUTUBE_URL');
    }

    // Avoid creating duplicate video entries for the same YouTube video & same entity
    const allVideos = await listUniversityItems(userId, { itemType: 'video' });
    const dup = allVideos.find(
      (v) => v.youtube_id === ytId && v.linked_entity_type === input.entity_type && v.linked_entity_id === input.entity_id,
    );

    if (dup) {
      video = await updateUniversityItem(dup.id, userId, {
        title: input.video_title?.trim() || dup.title,
        linked_entity_title: input.entity_title.trim(),
        linked_tracker_id: trackerId ?? dup.linked_tracker_id,
        auto_track_daily: autoTrack,
        ...(incomingSections.length > 0 && dup.video_sections.length === 0 ? { video_sections: incomingSections } : {}),
      });
    } else {
      const entityTag =
        input.entity_type === 'learning_path'
          ? 'Learning Path'
          : input.entity_type === 'project'
            ? 'Project Video'
            : 'University Project';
      const mergedTags = [...new Set([entityTag, ...(input.tags ?? [])].map((t) => t.trim()).filter(Boolean))];

      video = await createUniversityItem(userId, {
        item_type: 'video',
        title: input.video_title?.trim() || `${input.entity_title.trim()} — Video`,
        course_name: input.course_name?.trim() || input.entity_title.trim(),
        description: input.description?.trim() || `Connected to ${entityTag}: ${input.entity_title.trim()}`,
        status: 'To Watch',
        youtube_url: ytUrl,
        linked_entity_type: input.entity_type,
        linked_entity_id: input.entity_id,
        linked_entity_title: input.entity_title.trim(),
        linked_tracker_id: trackerId,
        auto_track_daily: autoTrack,
        video_sections: incomingSections,
        tags: mergedTags,
      });
    }
  }

  // If connected to a University Project/Assignment/Presentation, also attach the YouTube link on that card
  if (input.entity_type === 'university_item' && video.youtube_url) {
    try {
      await updateUniversityItem(input.entity_id, userId, {
        youtube_url: video.youtube_url,
        linked_tracker_id: trackerId,
      });
    } catch {
      /* non-blocking */
    }
  }

  return { video, tracker_id: trackerId ?? video.linked_tracker_id, tracker_created: trackerCreated };
}

export interface TrackVideoProgressInput {
  video_sections?: Array<{ id?: string; title: string; timestamp?: string | null; completed?: boolean; completed_at?: string | null }>;
  watched?: boolean;
  log_today?: boolean;
  auto_track_daily?: boolean;
  study_minutes?: number;
  today_date?: string;
}

/**
 * Updates video chapters/sections and/or watched state, then automatically:
 * 1) Recalculates video progress % & watched status
 * 2) Syncs progress back to the connected Learning Path (plus matching courses), University Project, or manual Project
 * 3) Auto-checks off TODAY in Daily Tracker (creating the tracker row automatically if missing)
 */
export async function trackVideoProgress(
  videoId: string,
  userId: string,
  input: TrackVideoProgressInput,
): Promise<{
  item: UniversityItemRecord;
  synced_entity_progress: number | null;
  tracker_checked_today: boolean;
  tracker_id: string | null;
}> {
  const all = await listUniversityItems(userId);
  const current = all.find((x) => x.id === videoId);
  if (!current) notFound('Video not found');

  let nextSections =
    input.video_sections !== undefined ? normalizeVideoSections(input.video_sections) : [...current.video_sections];

  let nextProgress = current.progress;
  let nextWatched = current.watched;

  if (input.video_sections !== undefined) {
    if (nextSections.length > 0) {
      const doneCount = nextSections.filter((s) => s.completed).length;
      nextProgress = Math.round((doneCount / nextSections.length) * 100);
      nextWatched = doneCount === nextSections.length;
    } else if (input.watched !== undefined) {
      nextWatched = Boolean(input.watched);
      nextProgress = nextWatched ? 100 : 0;
    }
  } else if (input.watched !== undefined) {
    nextWatched = Boolean(input.watched);
    if (nextWatched) {
      nextSections = nextSections.map((s) => ({
        ...s,
        completed: true,
        completed_at: s.completed_at ?? new Date().toISOString(),
      }));
      nextProgress = 100;
    } else {
      nextSections = nextSections.map((s) => ({ ...s, completed: false, completed_at: null }));
      nextProgress = 0;
    }
  }

  const nextStatus = nextWatched ? 'Watched' : nextProgress > 0 ? 'Watching' : 'To Watch';
  const effectiveAutoTrack = input.auto_track_daily !== undefined ? input.auto_track_daily : current.auto_track_daily;

  const madeForwardProgress = nextProgress > current.progress || (nextWatched && !current.watched);
  const shouldCheckToday = Boolean(input.log_today) || (effectiveAutoTrack && madeForwardProgress);

  let trackerId = current.linked_tracker_id;
  let trackerCheckedToday = false;

  if (shouldCheckToday) {
    try {
      const ensured = await ensureLinkedTracker(userId, {
        existingTrackerId: trackerId,
        entityType: current.linked_entity_type,
        entityId: current.linked_entity_id,
        title: current.linked_entity_title || current.title,
      });
      trackerId = ensured.trackerId;
      const todayKey =
        input.today_date && /^\d{4}-\d{2}-\d{2}$/.test(input.today_date)
          ? input.today_date
          : new Date().toISOString().slice(0, 10);
      await toggleTrackerDay(trackerId, todayKey, userId, true);
      trackerCheckedToday = true;
    } catch (err) {
      console.warn('[video-auto-track] daily tracker check-in failed:', err);
    }
  }

  const updatedVideo = await updateUniversityItem(videoId, userId, {
    video_sections: nextSections,
    progress: nextProgress,
    watched: nextWatched,
    status: nextStatus,
    linked_tracker_id: trackerId,
    auto_track_daily: effectiveAutoTrack,
  });

  // Compute aggregate progress across all videos connected to this same entity
  let syncedEntityProgress: number | null = null;
  if (updatedVideo.linked_entity_type && updatedVideo.linked_entity_id) {
    const siblings = all
      .filter(
        (x) =>
          x.item_type === 'video' &&
          x.linked_entity_type === updatedVideo.linked_entity_type &&
          x.linked_entity_id === updatedVideo.linked_entity_id,
      )
      .map((x) => (x.id === updatedVideo.id ? updatedVideo : x));

    if (!siblings.some((x) => x.id === updatedVideo.id)) siblings.push(updatedVideo);
    const avg = Math.round(siblings.reduce((sum, v) => sum + (Number(v.progress) || 0), 0) / Math.max(1, siblings.length));
    syncedEntityProgress = Math.min(100, Math.max(0, avg));

    const db = getAdmin();
    try {
      if (updatedVideo.linked_entity_type === 'learning_path') {
        const lpStatus = syncedEntityProgress >= 100 ? 'Completed' : syncedEntityProgress > 0 ? 'In Progress' : 'Not Started';
        await db
          .from('learning_paths')
          .update({ progress: syncedEntityProgress, status: lpStatus, updated_at: new Date().toISOString() })
          .eq('id', updatedVideo.linked_entity_id)
          .eq('user_id', userId);

        // Also sync matching courses under this learning path when video section names match course titles
        if (nextSections.length > 0) {
          const { data: lpCourses } = await db
            .from('courses')
            .select('id, title')
            .eq('learning_path_id', updatedVideo.linked_entity_id)
            .eq('user_id', userId);
          for (const course of lpCourses ?? []) {
            const matchedSection = nextSections.find(
              (s) => s.title.trim().toLowerCase() === String(course.title ?? '').trim().toLowerCase(),
            );
            if (matchedSection) {
              await db
                .from('courses')
                .update({
                  progress: matchedSection.completed ? 100 : 0,
                  status: matchedSection.completed ? 'Completed' : 'Not Started',
                  completed_at: matchedSection.completed ? new Date().toISOString() : null,
                })
                .eq('id', course.id)
                .eq('user_id', userId);
            }
          }
        }

        // Optional study session logging
        if (input.study_minutes && input.study_minutes > 0) {
          const todayKey =
            input.today_date && /^\d{4}-\d{2}-\d{2}$/.test(input.today_date)
              ? input.today_date
              : new Date().toISOString().slice(0, 10);
          await db.from('learning_sessions').insert({
            user_id: userId,
            learning_path_id: updatedVideo.linked_entity_id,
            title: `Watched: ${updatedVideo.title}`.slice(0, 200),
            session_date: todayKey,
            duration_minutes: Math.min(480, Math.max(1, Math.round(input.study_minutes))),
            notes: `Auto-logged from YouTube Video Studio (${nextProgress}% complete)`,
            resource_url: updatedVideo.youtube_url,
          });
        }
      } else if (updatedVideo.linked_entity_type === 'university_item') {
        const targetUni = all.find((x) => x.id === updatedVideo.linked_entity_id);
        if (targetUni) {
          const nextUniStatus =
            syncedEntityProgress >= 100
              ? targetUni.item_type === 'project'
                ? 'Completed'
                : targetUni.status
              : syncedEntityProgress > 0 && ['Planning', 'Pending', 'Draft'].includes(targetUni.status)
                ? 'In Progress'
                : targetUni.status;
          await updateUniversityItem(targetUni.id, userId, {
            progress: syncedEntityProgress,
            status: nextUniStatus,
          });
        }
      } else if (updatedVideo.linked_entity_type === 'project') {
        // Only update project progress when in manual mode so auto_tasks/auto_milestones DB triggers remain authoritative
        const { data: proj } = await db
          .from('projects')
          .select('id, progress_mode')
          .eq('id', updatedVideo.linked_entity_id)
          .eq('user_id', userId)
          .maybeSingle();
        if (proj && proj.progress_mode === 'manual') {
          await db
            .from('projects')
            .update({ progress: syncedEntityProgress, updated_at: new Date().toISOString() })
            .eq('id', proj.id)
            .eq('user_id', userId);
        }
      }
    } catch (err) {
      console.warn('[video-auto-track] entity progress sync warning:', err);
    }
  }

  return {
    item: updatedVideo,
    synced_entity_progress: syncedEntityProgress,
    tracker_checked_today: trackerCheckedToday,
    tracker_id: trackerId,
  };
}

/* ============================================================================
   VIDEO STUDY NOTES <-> MAIN NOTES SYNC
   ============================================================================ */

const VALID_NOTE_CATEGORIES = new Set(['Personal', 'Technical', 'Academic', 'Research', 'Business', 'Meeting', 'Ideas']);

function inferNoteCategory(courseName: string, requested?: string): string {
  if (requested && VALID_NOTE_CATEGORIES.has(requested)) return requested;
  const c = (courseName || '').toLowerCase();
  if (c.includes('research') || c.includes('paper') || c.includes('thesis')) return 'Research';
  if (c.includes('code') || c.includes('dev') || c.includes('ai') || c.includes('ml') || c.includes('cs') || c.includes('computer') || c.includes('python') || c.includes('software')) {
    return 'Technical';
  }
  if (c.includes('business') || c.includes('startup') || c.includes('finance')) return 'Business';
  return 'Academic';
}

function buildSyncedVideoNoteMarkdown(item: UniversityItemRecord, studyNotes: string): string {
  const headerLines: string[] = [];
  if (item.youtube_url) {
    headerLines.push(`> **YouTube Video:** [${item.title}](${item.youtube_url})`);
  } else {
    headerLines.push(`> **Video Lecture:** ${item.title}`);
  }
  if (item.linked_entity_type && item.linked_entity_title) {
    const label =
      item.linked_entity_type === 'learning_path'
        ? 'Learning Path'
        : item.linked_entity_type === 'project'
          ? 'Project'
          : 'University Project';
    headerLines.push(`> **Connected ${label}:** ${item.linked_entity_title}`);
  }
  if (item.course_name) {
    headerLines.push(`> **Course / Topic:** ${item.course_name}${item.semester ? ` · ${item.semester}` : ''}`);
  }
  if (item.video_sections.length > 0) {
    const done = item.video_sections.filter((s) => s.completed).length;
    headerLines.push(`> **Video Progress:** ${done}/${item.video_sections.length} sections (${item.progress}%)`);
  }
  const body = studyNotes.trim();
  return `${headerLines.join('\n')}\n\n---\n\n${body}`;
}

export async function syncVideoNoteToNotes(
  itemId: string,
  userId: string,
  studyNotes: string,
  categoryOverride?: string,
): Promise<{ item: UniversityItemRecord; note_id: string; created: boolean }> {
  const all = await listUniversityItems(userId);
  const current = all.find((x) => x.id === itemId);
  if (!current) notFound('Video not found');

  const db = getAdmin();
  const noteTitle = `${current.title} — Video Notes`.slice(0, 290);
  const noteCategory = inferNoteCategory(current.course_name, categoryOverride);
  const noteContent = buildSyncedVideoNoteMarkdown(current, studyNotes);

  const rawTags = [
    'Video Notes',
    ...(current.linked_entity_title ? [current.linked_entity_title.slice(0, 38)] : []),
    ...(current.course_name && current.course_name !== 'General' ? [current.course_name.slice(0, 38)] : []),
    ...(current.tags ?? []),
  ];
  const noteTags = [...new Set(rawTags.map((t) => t.trim()).filter((t) => t.length >= 1 && t.length <= 40))].slice(0, 8);

  let noteId: string | null = null;
  let created = false;

  if (current.linked_note_id) {
    const { data: existingNote } = await db
      .from('notes')
      .select('id')
      .eq('id', current.linked_note_id)
      .eq('user_id', userId)
      .maybeSingle();
    if (existingNote?.id) {
      noteId = String(existingNote.id);
    }
  }

  if (!noteId) {
    const { data: byTitle } = await db
      .from('notes')
      .select('id')
      .eq('user_id', userId)
      .eq('title', noteTitle)
      .maybeSingle();
    if (byTitle?.id) {
      noteId = String(byTitle.id);
    }
  }

  if (noteId) {
    const { error: updErr } = await db
      .from('notes')
      .update({
        title: noteTitle,
        content: noteContent,
        category: noteCategory,
        updated_at: new Date().toISOString(),
      })
      .eq('id', noteId)
      .eq('user_id', userId);
    if (updErr) throw new AppError(updErr.message, 400, 'DATABASE_ERROR');
  } else {
    const { data: inserted, error: insErr } = await db
      .from('notes')
      .insert({
        user_id: userId,
        title: noteTitle,
        content: noteContent,
        category: noteCategory,
        pinned: false,
        archived: false,
      })
      .select('id')
      .single();
    if (insErr || !inserted) throw new AppError(insErr?.message || 'Could not create note', 400, 'DATABASE_ERROR');
    noteId = String(inserted.id);
    created = true;
  }

  await db.from('note_tags').delete().eq('note_id', noteId).eq('user_id', userId);
  if (noteTags.length) {
    await db.from('note_tags').insert(noteTags.map((tag) => ({ user_id: userId, note_id: noteId, tag })));
  }

  const updatedItem = await updateUniversityItem(itemId, userId, {
    study_notes: studyNotes,
    linked_note_id: noteId,
  });

  return { item: updatedItem, note_id: noteId, created };
}
