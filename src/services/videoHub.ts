import { api } from './api';

export type LinkedEntityType = 'learning_path' | 'project' | 'university_item';

export interface VideoSection {
  id: string;
  title: string;
  timestamp?: string | null;
  completed: boolean;
  completed_at?: string | null;
}

export interface UniversityVideoItem {
  id: string;
  item_type: 'assignment' | 'presentation' | 'project' | 'video';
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
  linked_note_id?: string | null;
  linked_entity_type?: LinkedEntityType | null;
  linked_entity_id?: string | null;
  linked_entity_title?: string | null;
  linked_tracker_id?: string | null;
  auto_track_daily?: boolean;
  video_sections?: VideoSection[];
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface VideoDraftSection {
  title: string;
  timestamp?: string;
}

export interface VideoDraft {
  mode: 'new' | 'existing';
  youtubeUrl: string;
  videoTitle: string;
  existingVideoId: string;
  autoTrackDaily: boolean;
  syncCoursesAsSections: boolean;
  sections: VideoDraftSection[];
}

export function createEmptyVideoDraft(): VideoDraft {
  return {
    mode: 'new',
    youtubeUrl: '',
    videoTitle: '',
    existingVideoId: '',
    autoTrackDaily: true,
    syncCoursesAsSections: true,
    sections: [],
  };
}

export function extractYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export function youtubeThumbUrl(ytId: string): string {
  return `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`;
}

/** Converts "12:30" or "1:04:20" or "45" into total seconds for YouTube embed ?start= */
export function parseTimestampToSeconds(ts?: string | null): number | null {
  if (!ts) return null;
  const clean = ts.trim();
  if (!clean) return null;
  const parts = clean.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 1) return Math.floor(parts[0]);
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return null;
}

export function buildYouTubeEmbedUrl(ytId: string, startSeconds?: number | null, autoplay = false): string {
  const params = new URLSearchParams({ rel: '0' });
  if (typeof startSeconds === 'number' && startSeconds > 0) {
    params.set('start', String(Math.floor(startSeconds)));
  }
  if (autoplay) {
    params.set('autoplay', '1');
  }
  return `https://www.youtube-nocookie.com/embed/${ytId}?${params.toString()}`;
}

/** Parses pasted YouTube chapter lines like "00:00 Introduction" or "14:25 - Functions & Loops" */
export function parseChapterLines(raw: string): VideoDraftSection[] {
  const out: VideoDraftSection[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—|]?\s*(.+)$/);
    if (match) {
      out.push({ timestamp: match[1].trim(), title: match[2].trim().slice(0, 180) });
    } else {
      const trailing = trimmed.match(/^(.+?)\s*[-–—|]\s*(\d{1,2}:\d{2}(?::\d{2})?)$/);
      if (trailing) {
        out.push({ timestamp: trailing[2].trim(), title: trailing[1].trim().slice(0, 180) });
      } else {
        out.push({ title: trimmed.replace(/^[-*•\d.)\s]+/, '').trim().slice(0, 180) });
      }
    }
  }
  return out.filter((s) => s.title.length > 0);
}

export function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function linkedEntityMeta(type?: LinkedEntityType | null): {
  label: string;
  shortLabel: string;
  icon: string;
  bg: string;
  color: string;
  hrefFor: (id?: string | null) => string;
} {
  switch (type) {
    case 'learning_path':
      return {
        label: 'Learning Path',
        shortLabel: 'Learning',
        icon: 'bi-mortarboard-fill',
        bg: '#eff6ff',
        color: '#1d4ed8',
        hrefFor: () => '/learning',
      };
    case 'project':
      return {
        label: 'Project',
        shortLabel: 'Project',
        icon: 'bi-folder-fill',
        bg: '#ecfccb',
        color: '#3f6212',
        hrefFor: (id) => (id ? `/projects/${id}` : '/projects'),
      };
    case 'university_item':
      return {
        label: 'University Project',
        shortLabel: 'University',
        icon: 'bi-bank2',
        bg: '#f3e8ff',
        color: '#7c3aed',
        hrefFor: () => '/university?tab=project',
      };
    default:
      return {
        label: 'General Video',
        shortLabel: 'General',
        icon: 'bi-play-btn-fill',
        bg: '#f1f5f9',
        color: '#475569',
        hrefFor: () => '/university?tab=video',
      };
  }
}

export async function fetchUserVideos(filters?: {
  entityType?: LinkedEntityType;
  entityId?: string;
}): Promise<UniversityVideoItem[]> {
  const query: Record<string, string> = { item_type: 'video' };
  if (filters?.entityType) query.entity_type = filters.entityType;
  if (filters?.entityId) query.entity_id = filters.entityId;
  const data = await api.get<UniversityVideoItem[]>('/api/university', query);
  return Array.isArray(data) ? data : [];
}

export async function connectVideoToEntityApi(payload: {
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
}): Promise<{ video: UniversityVideoItem; tracker_id: string | null; tracker_created: boolean }> {
  return api.post('/api/university/connect-video', payload);
}

export async function trackVideoProgressApi(
  videoId: string,
  payload: {
    video_sections?: VideoSection[];
    watched?: boolean;
    log_today?: boolean;
    auto_track_daily?: boolean;
    study_minutes?: number;
    today_date?: string;
  },
): Promise<{
  item: UniversityVideoItem;
  synced_entity_progress: number | null;
  tracker_checked_today: boolean;
  tracker_id: string | null;
}> {
  return api.post(`/api/university/${videoId}/track-progress`, {
    ...payload,
    today_date: payload.today_date ?? localTodayIso(),
  });
}

export async function syncVideoNoteApi(
  videoId: string,
  studyNotes: string,
  category?: string,
): Promise<{ item: UniversityVideoItem; note_id: string; created: boolean }> {
  return api.post(`/api/university/${videoId}/sync-note`, {
    study_notes: studyNotes,
    ...(category ? { category } : {}),
  });
}
