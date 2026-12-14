import { randomUUID } from 'node:crypto';
import { getAdmin } from './supabase.js';
import { AppError, notFound } from '../utils/response.js';
import { archiveCustomRecycleEntry } from './recycleBin.js';

export type UniversityItemType = 'assignment' | 'presentation' | 'project' | 'video';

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
  tags: string[];
  created_at: string;
  updated_at: string;
}

const FALLBACK_ACTION = 'ayuob_university_item';
let dedicatedTableReady: boolean | null = null;

function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (msg.includes('university_items') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')))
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

export function extractYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  // Direct 11-char video ID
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

function normalizeItem(row: Record<string, unknown>, idOverride?: string, createdAtOverride?: string): UniversityItemRecord {
  const ytUrl = typeof row.youtube_url === 'string' && row.youtube_url.trim() ? row.youtube_url.trim() : null;
  const ytId = (typeof row.youtube_id === 'string' && row.youtube_id.trim()) || extractYouTubeId(ytUrl);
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
    tags: Array.isArray(row.tags) ? (row.tags as unknown[]).map(String).filter(Boolean) : [],
    created_at: createdAtOverride ?? String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? createdAtOverride ?? new Date().toISOString()),
  };
}

export async function listUniversityItems(
  userId: string,
  options: { itemType?: string; search?: string } = {},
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
    rows = (data ?? []).map((r) => normalizeItem(r as Record<string, unknown>));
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

  const q = (options.search ?? '').trim().toLowerCase();
  if (q) {
    rows = rows.filter((r) => {
      const hay = `${r.title} ${r.course_name} ${r.semester ?? ''} ${r.description ?? ''} ${r.tags.join(' ')}`.toLowerCase();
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

  const payload = {
    user_id: userId,
    item_type: input.item_type,
    title: input.title.trim(),
    course_name: input.course_name?.trim() || 'General',
    semester: input.semester?.trim() || null,
    description: input.description?.trim() || null,
    status: input.status?.trim() || (input.item_type === 'video' ? 'To Watch' : 'Pending'),
    due_date: input.due_date || null,
    grade: input.grade?.trim() || null,
    external_url: input.external_url?.trim() || null,
    youtube_url: ytUrl,
    youtube_id: ytId,
    file_path: input.file_path || null,
    file_name: input.file_name || null,
    progress: Math.min(100, Math.max(0, Number(input.progress) || 0)),
    watched: Boolean(input.watched),
    study_notes: input.study_notes ?? null,
    linked_note_id: input.linked_note_id || null,
    tags: Array.isArray(input.tags) ? [...new Set(input.tags.map((t) => t.trim()).filter(Boolean))] : [],
  };

  if (await hasDedicatedTable()) {
    const { data, error } = await db.from('university_items').insert(payload).select('*').single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    return normalizeItem(data as Record<string, unknown>);
  }

  const now = new Date().toISOString();
  const { data, error } = await db
    .from('activity_logs')
    .insert({
      user_id: userId,
      action: FALLBACK_ACTION,
      entity_type: payload.item_type,
      entity_id: randomUUID(),
      metadata: { ...payload, updated_at: now },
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

  if (await hasDedicatedTable()) {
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

  // Archive every deleted University Hub item into Recycle Bin first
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
  if (item.course_name) {
    headerLines.push(`> **Course:** ${item.course_name}${item.semester ? ` · ${item.semester}` : ''}`);
  }
  const body = studyNotes.trim();
  return `${headerLines.join('\n')}\n\n---\n\n${body}`;
}

/**
 * Saves study_notes on a University Hub video AND creates or updates a matched Note directly inside `public.notes`
 * (plus `note_tags`), linking them via `linked_note_id` so they stay matched without duplicates.
 */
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
    ...(current.course_name && current.course_name !== 'General' ? [current.course_name.slice(0, 38)] : []),
    ...(current.tags ?? []),
  ];
  const noteTags = [...new Set(rawTags.map((t) => t.trim()).filter((t) => t.length >= 1 && t.length <= 40))].slice(0, 8);

  let noteId: string | null = null;
  let created = false;

  // Check if previously linked note still exists for this user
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

  // Also check by exact title if not yet linked (prevents duplicates if user clicks multiple times)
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

  // Sync tags cleanly on the linked note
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

