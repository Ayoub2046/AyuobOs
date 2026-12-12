import type { Request, Response } from 'express';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';

interface SearchResult { type: string; title: string; subtitle: string | null; href: string; icon: string }

const sources: { table: string; label: string; icon: string; prefix: string }[] = [
  { table: 'projects', label: 'Project', icon: 'bi-kanban', prefix: '/projects/' },
  { table: 'tasks', label: 'Task', icon: 'bi-check2-square', prefix: '/tasks/' },
  { table: 'notes', label: 'Note', icon: 'bi-sticky', prefix: '/notes' },
  { table: 'goals', label: 'Goal', icon: 'bi-bullseye', prefix: '/goals' },
  { table: 'research_papers', label: 'Paper', icon: 'bi-file-earmark-text', prefix: '/research' },
  { table: 'clients', label: 'Client', icon: 'bi-people', prefix: '/business' },
  { table: 'courses', label: 'Course', icon: 'bi-mortarboard', prefix: '/learning' },
];

export async function search(req: Request, res: Response) {
  const q = typeof req.query.q === 'string' ? req.query.q.replace(/[\\%]/g, '').trim() : '';
  if (q.length < 2) { ok(res, []); return; }
  const db = getAdmin();
  const results: SearchResult[] = [];
  await Promise.all(sources.map(async (source) => {
    const titleColumn = source.table === 'projects' || source.table === 'clients' ? 'name' : 'title';
    const { data, error } = await db.from(source.table)
      .select(`id, ${titleColumn}`)
      .eq('user_id', req.userId)
      .ilike(titleColumn, `%${q}%`)
      .limit(5);
    if (error) return;
    for (const row of data ?? []) {
      results.push({
        type: source.label,
        title: String((row as Record<string, unknown>)[titleColumn] ?? ''),
        subtitle: null,
        href: `${source.prefix}${source.prefix.endsWith('/') ? row.id : ''}`,
        icon: source.icon,
      });
    }
  }));
  ok(res, results.slice(0, 20));
}
