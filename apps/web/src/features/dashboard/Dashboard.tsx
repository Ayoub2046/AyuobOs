import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList } from '../../hooks/useApi';
import StatCard from '../../components/ui/StatCard';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import ProgressBar from '../../components/ui/ProgressBar';
import ProjectCard from '../../components/projects/ProjectCard';
import TaskCard from '../../components/tasks/TaskCard';
import { LineChart, DoughnutChart, BarChart } from '../../components/charts';
import type { ActivityLog, CalendarEvent, Goal, Project, Task } from '../../types';

interface Summary {
  stats: Record<string, number>;
  productivity: { daily: Record<string, number>; weekly: Record<string, number>; by_weekday: Record<string, number> };
  project_status: Record<string, number>;
  task_status: Record<string, number>;
}

function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const { profile } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const summary = useApiData<Summary>('/api/analytics/summary');
  const tasks = useApiList<Task>('/api/tasks', { page_size: 100, sort: 'due_date', dir: 'asc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 100 });
  const events = useApiList<CalendarEvent>('/api/calendar', { page_size: 100, from: new Date().toISOString(), to: new Date(Date.now() + 14 * 864e5).toISOString() });
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 8 });
  const goals = useApiList<Goal>('/api/goals', { page_size: 100 });

  const stats = summary.data?.stats ?? {};
  const todayTasks = useMemo(() => tasks.items.filter((t) =>
    (t.due_date === today || t.start_date === today) && !['Completed', 'Cancelled'].includes(t.status)).slice(0, 6), [tasks.items, today]);
  const activeProjects = useMemo(() => projects.items.filter((p) => !['Completed', 'Archived'].includes(p.status)).slice(0, 6), [projects.items]);

  const deadlines = useMemo(() => {
    const p = projects.items.filter((x) => x.deadline && x.deadline >= today && x.status !== 'Completed').map((x) => ({ id: x.id, title: x.name, date: x.deadline!, href: `/projects/${x.id}`, kind: 'Project' }));
    const t = tasks.items.filter((x) => x.due_date && x.due_date >= today && x.status !== 'Completed' && x.status !== 'Cancelled').map((x) => ({ id: x.id, title: x.title, date: x.due_date!, href: `/tasks/${x.id}`, kind: 'Task' }));
    return [...p, ...t].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [projects.items, tasks.items, today]);

  const daily = summary.data?.productivity?.daily ?? {};
  const dailyLabels = Object.keys(daily).slice(-14);
  const dailyValues = dailyLabels.map((k) => daily[k] ?? 0);
  const weekday = summary.data?.productivity?.by_weekday ?? {};
  const statusCounts = summary.data?.project_status ?? {};
  const weeklyProductivity = Object.values(daily).slice(-7).reduce((a, b) => a + b, 0);

  const quickActions = [
    { href: '/tasks?new=1', icon: 'bi-check2-square', label: 'Create task' },
    { href: '/projects/new', icon: 'bi-kanban', label: 'Create project' },
    { href: '/notes?new=1', icon: 'bi-sticky', label: 'Add note' },
    { href: '/focus', icon: 'bi-stopwatch', label: 'Start focus' },
    { href: '/goals?new=1', icon: 'bi-bullseye', label: 'Create goal' },
  ];

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-end mb-4 gap-3">
        <div>
          <div className="small text-muted-ayuob text-capitalize">{now ? now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '\u00a0'}</div>
          <h2 className="mb-1">{now ? greeting(now) : 'Welcome'}, {profile?.full_name?.split(' ')[0] || 'there'} <span style={{ color: '#97f827' }}>👋</span></h2>
          <div className="text-muted-ayuob small">Here is what is happening across your workspace today.</div>
        </div>
        <a className="btn btn-primary-ayuob btn-sm" href="/analytics"><i className="bi bi-graph-up me-2" />View analytics</a>
      </div>

      <ErrorBanner error={summary.error} onRetry={() => void summary.reload()} />

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Total projects" value={stats.total_projects ?? 0} icon="bi-kanban" hint="All time" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Active projects" value={stats.active_projects ?? 0} icon="bi-activity" hint="In progress" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Completed projects" value={stats.completed_projects ?? 0} icon="bi-check2-circle" hint="Last 30 days" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Pending tasks" value={stats.pending_tasks ?? 0} icon="bi-list-task" hint="Not completed" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Completed tasks" value={stats.completed_tasks ?? 0} icon="bi-check2-square" hint="Last 30 days" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Overdue tasks" value={stats.overdue_tasks ?? 0} icon="bi-exclamation-triangle" hint="Needs attention" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Active goals" value={stats.active_goals ?? 0} icon="bi-bullseye" hint="In progress" /></div>
        <div className="col-6 col-md-4 col-xl-2"><StatCard label="Weekly productivity" value={weeklyProductivity} icon="bi-graph-up" hint="Tasks completed (7d)" /></div>
      </div>

      <div className="row g-3">
        <div className="col-12 col-xl-7">
          <div className="card-ayuob h-100">
            <div className="card-header d-flex justify-content-between align-items-center"><span>Today's tasks</span><a href="/tasks" className="small">View all →</a></div>
            <div className="card-body">
              {tasks.loading ? <LoadingSkeleton rows={4} /> : tasks.error ? <ErrorBanner error={tasks.error} onRetry={() => void tasks.reload()} /> : todayTasks.length === 0 ? (
                <EmptyState icon="bi-check2-circle" title="Nothing scheduled for today" message="Add a task to plan your day." action={<a className="btn btn-accent btn-sm" href="/tasks?new=1">Create task</a>} />
              ) : todayTasks.map((t) => <TaskCard key={t.id} task={t} compact onChanged={() => void tasks.reload()} />)}
            </div>
          </div>
        </div>
        <div className="col-12 col-xl-5">
          <div className="card-ayuob h-100">
            <div className="card-header d-flex justify-content-between align-items-center"><span>Quick actions</span><i className="bi bi-lightning-charge text-accent" /></div>
            <div className="card-body">
              <div className="row g-2">
                {quickActions.map((a) => (
                  <div className="col-6" key={a.href}>
                    <a href={a.href} className="card-ayuob p-3 d-flex align-items-center gap-2 h-100 text-decoration-none text-reset">
                      <i className={`bi ${a.icon} fs-5`} style={{ color: '#002244' }} /><span className="small fw-semibold">{a.label}</span>
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-xl-7">
          <div className="card-ayuob h-100">
            <div className="card-header d-flex justify-content-between align-items-center"><span>Active projects</span><a href="/projects" className="small">All projects →</a></div>
            <div className="card-body">
              {projects.loading ? <LoadingSkeleton cards={3} /> : projects.error ? <ErrorBanner error={projects.error} onRetry={() => void projects.reload()} /> : activeProjects.length === 0 ? (
                <EmptyState icon="bi-kanban" title="No active projects" message="Create your first project to start tracking progress." action={<a className="btn btn-accent btn-sm" href="/projects/new">New project</a>} />
              ) : (
                <div className="row g-3">{activeProjects.map((p) => <div className="col-12 col-md-6" key={p.id}><ProjectCard project={p} /></div>)}</div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-xl-5">
          <div className="card-ayuob h-100">
            <div className="card-header">Productivity overview <span className="small text-muted-ayuob fw-normal">· completed tasks / day</span></div>
            <div className="card-body">
              {summary.loading ? <LoadingSkeleton rows={5} /> : dailyLabels.length === 0 ? <EmptyState icon="bi-bar-chart" title="No activity yet" message="Complete tasks to see productivity trends." /> : <LineChart labels={dailyLabels} values={dailyValues} />}
            </div>
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="card-ayuob h-100">
            <div className="card-header">Upcoming deadlines</div>
            <div className="card-body">
              {deadlines.length === 0 ? <EmptyState icon="bi-calendar-check" title="No upcoming deadlines" message="Deadlines you set will appear here." /> : (
                <div className="list-group list-group-flush">
                  {deadlines.map((d) => (
                    <a href={d.href} key={`${d.kind}-${d.id}`} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center px-0 border-ayuob">
                      <span><span className="d-block small fw-semibold">{d.title}</span><span className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{d.kind}</span></span>
                      <span className="small text-muted-ayuob">{new Date(d.date).toLocaleDateString()}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="card-ayuob h-100">
            <div className="card-header">Weekly schedule</div>
            <div className="card-body">
              {events.loading ? <LoadingSkeleton rows={4} /> : events.items.length === 0 ? (
                <EmptyState icon="bi-calendar3" title="No events scheduled" message="Plan your week in the calendar." action={<a className="btn btn-outline-secondary btn-sm" href="/calendar">Open calendar</a>} />
              ) : (
                <div className="list-group list-group-flush">
                  {events.items.slice(0, 6).map((e) => (
                    <a href="/calendar" key={e.id} className="list-group-item list-group-item-action px-0 border-ayuob">
                      <span className="d-block small fw-semibold">{e.title}</span>
                      <span className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{new Date(e.start_at).toLocaleString()} · {e.type}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-xl-4">
          <div className="card-ayuob h-100">
            <div className="card-header">Recent activity</div>
            <div className="card-body">
              {activity.loading ? <LoadingSkeleton rows={4} /> : activity.items.length === 0 ? <EmptyState icon="bi-clock-history" title="No activity yet" message="Your changes will be recorded here." /> : (
                <div className="timeline">
                  {activity.items.slice(0, 6).map((a) => (
                    <div className="timeline-item small" key={a.id}>
                      <span className="text-capitalize fw-semibold">{a.action} {a.entity_type}</span>
                      <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{new Date(a.created_at).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <div className="card-ayuob h-100">
            <div className="card-header">Weekly activity pattern</div>
            <div className="card-body">{Object.keys(weekday).length ? <BarChart labels={Object.keys(weekday)} values={Object.values(weekday)} label="Completed tasks" height={200} color="#1A2853" /> : <EmptyState icon="bi-bar-chart" title="No data" />}</div>
          </div>
        </div>
        <div className="col-12 col-lg-6">
          <div className="card-ayuob h-100">
            <div className="card-header">Project status distribution</div>
            <div className="card-body">{Object.keys(statusCounts).length ? <DoughnutChart labels={Object.keys(statusCounts)} values={Object.values(statusCounts)} height={200} /> : <EmptyState icon="bi-pie-chart" title="No projects yet" />}</div>
          </div>
        </div>
      </div>

      <div className="card-ayuob mt-3">
        <div className="card-header">Goals in focus</div>
        <div className="card-body">
          {goals.loading ? <LoadingSkeleton rows={3} /> : goals.items.length === 0 ? (
            <EmptyState icon="bi-bullseye" title="No goals yet" message="Define your next milestone." action={<a className="btn btn-accent btn-sm" href="/goals?new=1">Create goal</a>} />
          ) : (
            <div className="row g-3">{goals.items.filter((g) => g.status !== 'Completed').slice(0, 4).map((g) => (
              <div className="col-12 col-md-6" key={g.id}><a href="/goals" className="text-decoration-none text-reset d-block"><ProgressBar value={Number(g.progress)} label={g.title} /></a></div>
            ))}</div>
          )}
        </div>
      </div>
    </>
  );
}
