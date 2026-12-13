import { api } from './api';

export type BulkDeleteTable =
  | 'projects'
  | 'project_milestones'
  | 'tasks'
  | 'subtasks'
  | 'calendar_events'
  | 'goals'
  | 'goal_milestones'
  | 'learning_paths'
  | 'courses'
  | 'learning_sessions'
  | 'skills'
  | 'research_projects'
  | 'research_papers'
  | 'research_experiments'
  | 'notes'
  | 'clients'
  | 'business_transactions'
  | 'focus_sessions'
  | 'achievements'
  | 'notifications';

const PATH_TO_TABLE: Record<string, BulkDeleteTable> = {
  '/api/projects': 'projects',
  '/api/milestones': 'project_milestones',
  '/api/milestones/goals': 'goal_milestones',
  '/api/tasks': 'tasks',
  '/api/subtasks': 'subtasks',
  '/api/calendar': 'calendar_events',
  '/api/goals': 'goals',
  '/api/learning/paths': 'learning_paths',
  '/api/learning/courses': 'courses',
  '/api/learning/sessions': 'learning_sessions',
  '/api/learning/skills': 'skills',
  '/api/research/projects': 'research_projects',
  '/api/research/papers': 'research_papers',
  '/api/research/experiments': 'research_experiments',
  '/api/notes': 'notes',
  '/api/business/clients': 'clients',
  '/api/business/transactions': 'business_transactions',
  '/api/focus': 'focus_sessions',
  '/api/achievements': 'achievements',
  '/api/notifications': 'notifications',
};

export function tableFromApiPath(apiPath: string): BulkDeleteTable | null {
  const clean = apiPath.split('?')[0].replace(/\/$/, '');
  return PATH_TO_TABLE[clean] ?? null;
}

export async function bulkDeleteItems(
  table: BulkDeleteTable,
  ids: string[],
): Promise<{ deleted: number; archived: boolean }> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return { deleted: 0, archived: table !== 'notifications' };
  const result = await api.post<{ deleted: number; archived: boolean }>('/api/recycle-bin/bulk-delete', {
    table,
    ids: unique,
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('ayuob:refresh-counts'));
  }
  return result;
}
