import type { CalendarEvent, RestDaysConfig, Task } from '../types';
import { addDaysIso, getUpcomingWorkdays, isRestDay } from './restDays';

export interface ScoredTask {
  task: Task;
  score: number;
  estimatedMinutes: number;
  reasons: string[];
  bucket: 'mit' | 'core' | 'quick_win' | 'backlog';
  isOverdue: boolean;
  isDueToday: boolean;
  dueOnRestDay: boolean;
}

export interface PlannedTimeBlock {
  task: Task;
  score: number;
  reasons: string[];
  estimatedMinutes: number;
  startAtIso: string;
  endAtIso: string;
  startLabel: string;
  endLabel: string;
  isMit: boolean;
}

export interface SmartDayPlan {
  todayIso: string;
  todayIsRestDay: boolean;
  budgetMinutes: number;
  plannedMinutes: number;
  capacityPct: number;
  healthStatus: 'rest' | 'balanced' | 'focused' | 'heavy' | 'overloaded';
  healthLabel: string;
  mit: ScoredTask | null;
  rankedTasks: ScoredTask[];
  blocks: PlannedTimeBlock[];
  overdueTasks: Task[];
  todayDueTasks: Task[];
  restDayDueTasks: Task[];
  suggestedSpread: Array<{ task: Task; targetDate: string }>;
}

const PRIORITY_SCORE: Record<string, number> = {
  Critical: 45,
  High: 30,
  Medium: 16,
  Low: 6,
};

function diffDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function formatClock(dt: Date): string {
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function scoreTaskForToday(
  task: Task,
  todayIso: string,
  restConfig?: Partial<RestDaysConfig> | null,
): ScoredTask {
  const reasons: string[] = [];
  let score = PRIORITY_SCORE[task.priority] ?? 12;

  if (task.priority === 'Critical') reasons.push('Critical');
  else if (task.priority === 'High') reasons.push('High Priority');

  const due = task.due_date ? task.due_date.slice(0, 10) : '';
  const isOverdue = Boolean(due && due < todayIso);
  const isDueToday = Boolean(due && due === todayIso);
  const dueOnRestDay = Boolean(due && isRestDay(due, restConfig));

  if (isOverdue) {
    const lateDays = Math.abs(diffDays(due, todayIso));
    score += Math.min(48, 32 + lateDays * 3);
    reasons.push(lateDays === 1 ? 'Overdue 1d' : `Overdue ${lateDays}d`);
  } else if (isDueToday) {
    score += 28;
    reasons.push('Due Today');
  } else if (due) {
    const ahead = diffDays(todayIso, due);
    if (ahead === 1) {
      score += 18;
      reasons.push('Due Tomorrow');
    } else if (ahead <= 3) {
      score += 10;
      reasons.push(`Due in ${ahead}d`);
    }
  }

  if (task.status === 'In Progress') {
    score += 14;
    reasons.push('In Progress');
  } else if (task.status === 'Review') {
    score += 10;
    reasons.push('In Review');
  }

  const rawEst = Number(task.estimated_minutes) || 0;
  const estimatedMinutes = rawEst > 0 ? Math.min(180, Math.max(15, rawEst)) : 35;
  if (rawEst > 0 && rawEst <= 30) {
    score += 8;
    reasons.push(`Quick Win (${rawEst}m)`);
  }

  if (dueOnRestDay) {
    reasons.push('Due on Rest Day');
  }

  const bucket: ScoredTask['bucket'] =
    score >= 60 ? 'mit' : estimatedMinutes <= 30 ? 'quick_win' : score >= 30 ? 'core' : 'backlog';

  return {
    task,
    score: Math.min(100, Math.round(score)),
    estimatedMinutes,
    reasons: reasons.slice(0, 3),
    bucket,
    isOverdue,
    isDueToday,
    dueOnRestDay,
  };
}

/**
 * Builds an energy-aware, conflict-free timeboxed day plan + overdue rescue schedule.
 * Automatically jumps around existing calendar events and respects configured Rest Days.
 */
export function buildSmartDayPlan(
  allTasks: Task[],
  existingEvents: CalendarEvent[],
  todayIso: string,
  budgetMinutes: number,
  startHour: number,
  restConfig?: Partial<RestDaysConfig> | null,
): SmartDayPlan {
  const activeTasks = allTasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status));
  const todayIsRestDay = isRestDay(todayIso, restConfig);

  const rankedTasks = activeTasks
    .map((t) => scoreTaskForToday(t, todayIso, restConfig))
    .sort((a, b) => b.score - a.score || a.estimatedMinutes - b.estimatedMinutes);

  const overdueTasks = activeTasks
    .filter((t) => t.due_date && t.due_date.slice(0, 10) < todayIso)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''));

  const todayDueTasks = activeTasks.filter((t) => t.due_date && t.due_date.slice(0, 10) === todayIso);
  const restDayDueTasks = activeTasks.filter((t) => t.due_date && isRestDay(t.due_date.slice(0, 10), restConfig));

  // Existing busy windows today (epoch ms)
  const busyWindows = existingEvents
    .filter((ev) => !ev.all_day && ev.start_at)
    .map((ev) => {
      const start = new Date(ev.start_at).getTime();
      const end = ev.end_at ? new Date(ev.end_at).getTime() : start + 45 * 60_000;
      return { start, end };
    })
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end))
    .sort((a, b) => a.start - b.start);

  const [yr, mo, da] = todayIso.split('-').map(Number);
  let cursorMs = new Date(yr, (mo || 1) - 1, da || 1, startHour, 0, 0, 0).getTime();
  const dayCapMs = new Date(yr, (mo || 1) - 1, da || 1, 22, 30, 0, 0).getTime();

  const blocks: PlannedTimeBlock[] = [];
  let plannedMinutes = 0;

  for (const item of rankedTasks) {
    if (blocks.length >= 8) break;
    if (plannedMinutes > 0 && plannedMinutes + item.estimatedMinutes > budgetMinutes) {
      // Allow a quick win if there is at least 15m remaining
      if (item.estimatedMinutes > 30 || plannedMinutes + item.estimatedMinutes > budgetMinutes + 15) continue;
    }

    const durMs = item.estimatedMinutes * 60_000;
    // Advance cursor past any overlapping existing calendar event
    let safety = 0;
    while (safety < 24) {
      safety += 1;
      const conflict = busyWindows.find((w) => cursorMs < w.end && cursorMs + durMs > w.start);
      if (!conflict) break;
      cursorMs = conflict.end + 10 * 60_000; // 10-min buffer after existing event
    }
    if (cursorMs + durMs > dayCapMs) break;

    const startDt = new Date(cursorMs);
    const endDt = new Date(cursorMs + durMs);
    blocks.push({
      task: item.task,
      score: item.score,
      reasons: item.reasons,
      estimatedMinutes: item.estimatedMinutes,
      startAtIso: startDt.toISOString(),
      endAtIso: endDt.toISOString(),
      startLabel: formatClock(startDt),
      endLabel: formatClock(endDt),
      isMit: blocks.length === 0,
    });
    plannedMinutes += item.estimatedMinutes;
    cursorMs = endDt.getTime() + 15 * 60_000; // 15-min recovery break between deep work blocks
  }

  const totalUrgentMinutes = [...overdueTasks, ...todayDueTasks].reduce(
    (sum, t) => sum + (Number(t.estimated_minutes) > 0 ? Number(t.estimated_minutes) : 35),
    0,
  );
  const capacityPct = budgetMinutes > 0 ? Math.min(200, Math.round((totalUrgentMinutes / budgetMinutes) * 100)) : 0;

  let healthStatus: SmartDayPlan['healthStatus'] = 'balanced';
  let healthLabel = 'Balanced Workload';
  if (todayIsRestDay) {
    healthStatus = 'rest';
    healthLabel = 'Rest & Recharge Day';
  } else if (capacityPct > 115) {
    healthStatus = 'overloaded';
    healthLabel = 'Burnout Risk — Reschedule Overflow';
  } else if (capacityPct > 85) {
    healthStatus = 'heavy';
    healthLabel = 'Heavy Day — Protect Focus Blocks';
  } else if (plannedMinutes > 0) {
    healthStatus = 'focused';
    healthLabel = 'Focused & Achievable';
  }

  // Spread overdue (or today's tasks on a Rest Day) evenly across next 3 non-rest working days
  const rescuePool = todayIsRestDay ? [...overdueTasks, ...todayDueTasks] : overdueTasks;
  const next3Workdays = getUpcomingWorkdays(todayIso, 3, restConfig, true);
  const suggestedSpread = rescuePool.map((task, idx) => ({
    task,
    targetDate: next3Workdays[idx % next3Workdays.length] ?? addDaysIso(todayIso, 1),
  }));

  return {
    todayIso,
    todayIsRestDay,
    budgetMinutes,
    plannedMinutes,
    capacityPct,
    healthStatus,
    healthLabel,
    mit: rankedTasks[0] ?? null,
    rankedTasks,
    blocks,
    overdueTasks,
    todayDueTasks,
    restDayDueTasks,
    suggestedSpread,
  };
}
