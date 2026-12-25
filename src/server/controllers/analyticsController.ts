import type { Request, Response } from 'express';
import { allRecords } from '../services/crud.js';
import { ok } from '../utils/response.js';

type Row = Record<string, any>;

function range(req: Request) {
  const q = req.query as Record<string, string>;
  const to = q.to && !Number.isNaN(Date.parse(q.to)) ? new Date(q.to) : new Date();
  const from = q.from && !Number.isNaN(Date.parse(q.from))
    ? new Date(q.from)
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from, to, fromISO: from.toISOString(), toISO: to.toISOString() };
}

function inRange(value: string | null | undefined, fromISO: string, toISO: string): boolean {
  if (!value) return false;
  return value >= fromISO && value <= toISO;
}

function countBy(rows: Row[], key: string): Record<string, number> {
  const result: Record<string, number> = {};
  for (const row of rows) {
    const value = String(row[key] ?? 'Unknown');
    result[value] = (result[value] ?? 0) + 1;
  }
  return result;
}

/** Every number below is derived from the authenticated owner's real rows. */
async function compute(req: Request) {
  const { from, to, fromISO, toISO } = range(req);
  const today = new Date().toISOString().slice(0, 10);
  const [tasks, projects, goals, focus, learning, notes] = await Promise.all([
    allRecords<Row>('tasks', req.userId),
    allRecords<Row>('projects', req.userId),
    allRecords<Row>('goals', req.userId),
    allRecords<Row>('focus_sessions', req.userId),
    allRecords<Row>('learning_sessions', req.userId),
    allRecords<Row>('notes', req.userId),
  ]);

  const allCompletedTasks = tasks.filter((t) => t.status === 'Completed');
  const completedTasks = allCompletedTasks.filter((t) => inRange(t.completed_at || t.updated_at, fromISO, toISO));
  const activeProjects = projects.filter((p) => !['Completed', 'Archived'].includes(p.status));
  const completedProjects = projects.filter((p) => p.status === 'Completed' && inRange(p.completed_at, fromISO, toISO));
  const pendingTasks = tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status));
  const overdueTasks = tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status) && t.due_date && t.due_date < today);
  const focusInRange = focus.filter((s) => s.session_type === 'focus' && s.completed && inRange(s.started_at, fromISO, toISO));
  const learningInRange = learning.filter((s) => inRange(`${s.session_date}T12:00:00Z`, fromISO, toISO));
  const completedGoals = goals.filter((g) => g.status === 'Completed' && inRange(g.completed_at, fromISO, toISO));

  const daily: Record<string, number> = {};
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) daily[d.toISOString().slice(0, 10)] = 0;
  for (const t of completedTasks) {
    const ts = String(t.completed_at || t.updated_at || '');
    const day = ts.slice(0, 10);
    if (day in daily) daily[day] += 1;
  }

  const weekly: Record<string, number> = {};
  for (const [day, value] of Object.entries(daily)) {
    const d = new Date(`${day}T00:00:00Z`);
    const offset = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - offset);
    const week = d.toISOString().slice(0, 10);
    weekly[week] = (weekly[week] ?? 0) + value;
  }

  const byWeekday: Record<string, number> = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const [day, value] of Object.entries(daily)) {
    byWeekday[weekdays[new Date(`${day}T00:00:00Z`).getUTCDay()]] += value;
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const timeByProject: Record<string, number> = {};
  for (const s of focusInRange) {
    const name = s.project_id ? projectNames.get(s.project_id) ?? 'Unknown project' : 'Unassigned';
    timeByProject[name] = (timeByProject[name] ?? 0) + s.duration_minutes;
  }

  const taskTotal = tasks.length || 1;
  const goalTotal = goals.length || 1;
  return {
    period: { from: fromISO, to: toISO },
    stats: {
      total_projects: projects.length,
      active_projects: activeProjects.length,
      completed_projects: completedProjects.length,
      project_completion_rate: Math.round((completedProjects.length / (projects.length || 1)) * 100),
      average_project_progress: projects.length ? Math.round(projects.reduce((s, p) => s + Number(p.progress || 0), 0) / projects.length) : 0,
      total_tasks: tasks.length,
      pending_tasks: pendingTasks.length,
      completed_tasks: allCompletedTasks.length,
      completed_tasks_in_range: completedTasks.length,
      overdue_tasks: overdueTasks.length,
      task_completion_rate: Math.round((allCompletedTasks.length / taskTotal) * 100),
      active_goals: goals.filter((g) => g.status === 'In Progress').length,
      completed_goals: completedGoals.length,
      goal_completion_rate: Math.round((completedGoals.length / goalTotal) * 100),
      learning_minutes: learningInRange.reduce((s, x) => s + Number(x.duration_minutes || 0), 0),
      study_sessions: learning.length,
      study_minutes_total: learning.reduce((s, x) => s + Number(x.duration_minutes || 0), 0),
      focus_minutes: focusInRange.reduce((s, x) => s + Number(x.duration_minutes || 0), 0),
      focus_sessions: focusInRange.length,
      notes_created: notes.filter((n) => inRange(n.created_at, fromISO, toISO)).length,
    },
    productivity: { daily, weekly, by_weekday: byWeekday },
    project_status: countBy(projects, 'status'),
    task_status: countBy(tasks, 'status'),
    time_per_project: timeByProject,
  };
}

export const analyticsController = {
  async summary(req: Request, res: Response) { ok(res, await compute(req)); },
  async productivity(req: Request, res: Response) { const a = await compute(req); ok(res, a.productivity); },
  async projects(req: Request, res: Response) { const a = await compute(req); ok(res, { status: a.project_status, stats: a.stats }); },
  async tasks(req: Request, res: Response) { const a = await compute(req); ok(res, { status: a.task_status, stats: a.stats }); },
  async learning(req: Request, res: Response) { const a = await compute(req); ok(res, { minutes: a.stats.learning_minutes, stats: a.stats }); },
  async focus(req: Request, res: Response) { const a = await compute(req); ok(res, { minutes: a.stats.focus_minutes, sessions: a.stats.focus_sessions, time_per_project: a.time_per_project }); },
  async goals(req: Request, res: Response) { const a = await compute(req); ok(res, { stats: a.stats }); },
};
