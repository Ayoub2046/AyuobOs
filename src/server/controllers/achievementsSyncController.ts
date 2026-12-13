import type { Request, Response } from 'express';
import { getAdmin } from '../services/supabase.js';
import { ok, AppError } from '../utils/response.js';

/** Automatic achievements are created only from verified, real events. */
export async function syncAchievements(req: Request, res: Response) {
  const db = getAdmin();
  const { data: existing, error: existingError } = await db.from('achievements')
    .select('source_ref, category').eq('user_id', req.userId).eq('source', 'auto');
  if (existingError) throw new AppError(existingError.message, 500, 'DATABASE_ERROR');
  const seen = new Set((existing ?? []).map((a: { source_ref: string | null; category: string }) => `${a.category}:${a.source_ref}`));

  const [projects, papers, courses, certificates, goals, milestones] = await Promise.all([
    db.from('projects').select('id,name,completed_at').eq('user_id', req.userId).eq('status', 'Completed'),
    db.from('research_papers').select('id,title,publication_date').eq('user_id', req.userId).eq('status', 'Published'),
    db.from('courses').select('id,title,completed_at').eq('user_id', req.userId).eq('status', 'Completed'),
    db.from('courses').select('id,certificate_name,certificate_url').eq('user_id', req.userId).not('certificate_url', 'is', null),
    db.from('goals').select('id,title,completed_at').eq('user_id', req.userId).eq('status', 'Completed'),
    db.from('project_milestones').select('id,title,completed_at').eq('user_id', req.userId).eq('completed', true),
  ]);

  type Candidate = { source_ref: string; title: string; description: string; category: string; earned_at: string | null };
  const candidates: Candidate[] = [];
  const add = (rows: Record<string, unknown>[] | null, category: string, titleKey: string) => {
    for (const row of rows ?? []) {
      candidates.push({
        source_ref: String(row.id),
        title: String(row[titleKey] ?? 'Achievement'),
        description: `${category} verified in AYUOB OS`,
        category,
        earned_at: (row.completed_at as string) ?? (row.publication_date as string) ?? null,
      });
    }
  };
  add(projects.data as Record<string, unknown>[] | null, 'Completed Projects', 'name');
  add(papers.data as Record<string, unknown>[] | null, 'Published Research', 'title');
  add(courses.data as Record<string, unknown>[] | null, 'Completed Courses', 'title');
  add(certificates.data as Record<string, unknown>[] | null, 'Certificates', 'certificate_name');
  add(goals.data as Record<string, unknown>[] | null, 'Major Milestones', 'title');
  add(milestones.data as Record<string, unknown>[] | null, 'Major Milestones', 'title');

  const unique = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = `${c.category}:${c.source_ref}`;
    if (!seen.has(key)) unique.set(key, c);
  }

  let created = 0;
  if (unique.size) {
    const rows = [...unique.values()].map((c) => ({
      user_id: req.userId, title: c.title, description: c.description, category: c.category,
      source: 'auto', source_ref: c.source_ref,
      earned_at: c.earned_at ?? new Date().toISOString(),
    }));
    const { error, data } = await db.from('achievements').insert(rows).select('id');
    if (error) {
      // Unique-index conflicts can occur on concurrent calls; they are harmless.
      if (!/duplicate key/i.test(error.message)) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    } else created = data?.length ?? 0;
  }
  ok(res, { created });
}
