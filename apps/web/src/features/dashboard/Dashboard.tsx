import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import { MultiLineChart, DoughnutChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import type { ActivityLog, AppNotification, CalendarEvent, Goal, Project, Task } from '../../types';

interface Summary {
  stats: Record<string, number>;
  productivity: { daily: Record<string, number>; weekly: Record<string, number>; by_weekday: Record<string, number> };
  project_status: Record<string, number>;
  task_status: Record<string, number>;
}

interface FocusStats {
  by_day: Record<string, number>;
  total_minutes: number;
  session_count: number;
  break_minutes: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
}

function dayKeys(count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - (count - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}

function deltaText(current: number, previous: number): string {
  if (previous === 0) return current > 0 ? `${current} this week` : 'No activity yet';
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}% vs last week`;
}

function Wave({ color }: { color: string }) {
  return (
    <svg className="wave" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 28 C 40 8, 70 38, 110 24 S 180 4, 220 20 S 270 34, 300 16 L300 40 L0 40 Z" fill={color} opacity="0.22" />
      <path d="M0 30 C 40 10, 70 40, 110 26 S 180 6, 220 22 S 270 36, 300 18" fill="none" stroke={color} strokeWidth="2" opacity="0.6" />
    </svg>
  );
}

function GradientStat({ variant, icon, value, label, hint }: { variant: 'blue' | 'green' | 'purple' | 'gold'; icon: string; value: string | number; label: string; hint: string }) {
  const wave = { blue: '#60a5fa', green: '#4ade80', purple: '#a78bfa', gold: '#fbbf24' }[variant];
  return (
    <div className={`stat-gradient stat-${variant} h-100`}>
      <div className="d-flex justify-content-between align-items-start position-relative" style={{ zIndex: 1 }}>
        <span className="stat-ico"><i className={`bi ${icon}`} /></span>
        <span className="stat-trend">{hint}</span>
      </div>
      <div className="stat-big position-relative" style={{ zIndex: 1 }}>{value}</div>
      <div className="stat-cap position-relative" style={{ zIndex: 1 }}>{label}</div>
      <Wave color={wave} />
    </div>
  );
}

const priorityPill: Record<string, string> = {
  Low: 'priority-low', Medium: 'priority-medium', High: 'priority-high', Critical: 'priority-critical',
};

function statusDot(status: string): string {
  switch (status) {
    case 'In Progress': return '#22c55e';
    case 'Planning': return '#3b82f6';
    case 'On Hold': return '#f59e0b';
    case 'In Review': return '#8b5cf6';
    case 'Completed': return '#16a34a';
    case 'Archived': return '#64748b';
    default: return '#94a3b8';
  }
}

function projectVisual(category: string): { icon: string; className: string } {
  const c = (category || '').toLowerCase();
  if (c.includes('education')) return { icon: 'bi-mortarboard-fill', className: 'bg-primary-subtle text-primary' };
  if (c.includes('artificial') || c.includes('ai') || c.includes('machine')) return { icon: 'bi-robot', className: 'bg-success-subtle text-success' };
  if (c.includes('research') || c.includes('climate')) return { icon: 'bi-flask', className: 'bg-info-subtle text-info' };
  if (c.includes('business')) return { icon: 'bi-briefcase-fill', className: 'bg-warning-subtle text-warning' };
  return { icon: 'bi-folder-fill', className: 'bg-secondary-subtle text-secondary' };
}

const notifStyles: Record<string, { icon: string; className: string }> = {
  overdue: { icon: 'bi-exclamation-lg', className: 'bg-danger-subtle text-danger-emphasis' },
  task_reminder: { icon: 'bi-check2-square', className: 'bg-primary-subtle text-primary-emphasis' },
  upcoming_deadline: { icon: 'bi-calendar-event', className: 'bg-warning-subtle text-warning-emphasis' },
  project_milestone: { icon: 'bi-flag-fill', className: 'bg-success-subtle text-success-emphasis' },
  goal_reminder: { icon: 'bi-bullseye', className: 'bg-info-subtle text-info-emphasis' },
  system: { icon: 'bi-info-circle', className: 'bg-secondary-subtle text-secondary-emphasis' },
};

function activityIcon(entityType: string): { icon: string; className: string } {
  const t = (entityType || '').toLowerCase();
  if (t.includes('task')) return { icon: 'bi-check2-square', className: 'text-success' };
  if (t.includes('project')) return { icon: 'bi-folder-fill', className: 'text-primary' };
  if (t.includes('note')) return { icon: 'bi-sticky-fill', className: 'text-warning' };
  if (t.includes('goal')) return { icon: 'bi-bullseye', className: 'text-info' };
  if (t.includes('focus')) return { icon: 'bi-stopwatch-fill', className: 'text-purple' };
  return { icon: 'bi-activity', className: 'text-muted-ayuob' };
}

export default function Dashboard() {
  const { profile } = useAuth();
  const toast = useToast();
  const [now, setNow] = useState<Date | null>(null);
  const [windowDays, setWindowDays] = useState(7);

  const summary = useApiData<Summary>('/api/analytics/summary');
  const tasks = useApiList<Task>('/api/tasks', { page_size: 200, sort: 'due_date', dir: 'asc' });
  const projects = useApiList<Project>('/api/projects', { page_size: 200 });
  const events = useApiList<CalendarEvent>('/api/calendar', { page_size: 100, from: new Date().toISOString(), to: new Date(Date.now() + 30 * 864e5).toISOString() });
  const activity = useApiList<ActivityLog>('/api/activity', { page_size: 6 });
  const goals = useApiList<Goal>('/api/goals', { page_size: 100 });
  const notifications = useApiList<AppNotification>('/api/notifications', { page_size: 5, sort: 'created_at', dir: 'desc' });
  const focus = useApiData<FocusStats>('/api/focus/stats');

  useEffect(() => setNow(new Date()), []);

  const today = new Date().toISOString().slice(0, 10);
  const stats = summary.data?.stats ?? {};
  const daily = useMemo(() => summary.data?.productivity?.daily ?? {}, [summary.data]);
  const focusByDay = useMemo(() => focus.data?.by_day ?? {}, [focus.data]);

  const firstName = profile?.full_name?.split(' ')[0] || 'there';
  const initials = (profile?.full_name ?? 'AO').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'AO';

  const keys7 = useMemo(() => dayKeys(7), []);
  const last7 = keys7.reduce((sum, k) => sum + (daily[k] ?? 0), 0);
  const prev7 = useMemo(() => {
    const keys = dayKeys(14).slice(0, 7);
    return keys.reduce((sum, k) => sum + (daily[k] ?? 0), 0);
  }, [daily]);

  const todayTasks = useMemo(
    () => tasks.items.filter((t) => (t.due_date === today || t.start_date === today) && !['Completed', 'Cancelled'].includes(t.status)).slice(0, 5),
    [tasks.items, today],
  );
  const activeProjects = useMemo(() => projects.items.filter((p) => !['Completed', 'Archived'].includes(p.status)).slice(0, 4), [projects.items]);
  const upcomingEvents = useMemo(() => [...events.items].sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(0, 4), [events.items]);
  const goalAverage = goals.items.length ? Math.round(goals.items.reduce((sum, g) => sum + Number(g.progress || 0), 0) / goals.items.length) : 0;
  const topGoals = useMemo(() => [...goals.items].sort((a, b) => Number(b.progress) - Number(a.progress)).slice(0, 4), [goals.items]);

  const chartKeys = dayKeys(windowDays);
  const chartLabels = chartKeys.map((k) => new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }));
  const taskSeries = chartKeys.map((k) => daily[k] ?? 0);
  const focusSeries = chartKeys.map((k) => Math.round(((focusByDay[k] ?? 0) / 60) * 10) / 10);

  const quickActions = [
    { href: '/projects/new', icon: 'bi-plus-lg', label: 'New Project', className: 'qa-project' },
    { href: '/tasks?new=1', icon: 'bi-plus-lg', label: 'New Task', className: 'qa-task' },
    { href: '/notes?new=1', icon: 'bi-journal-plus', label: 'Add Note', className: 'qa-note' },
    { href: '/focus', icon: 'bi-play-fill', label: 'Start Focus', className: 'qa-focus' },
    { href: '/goals?new=1', icon: 'bi-trophy', label: 'Set Goal', className: 'qa-goal' },
  ];

  async function completeTask(id: string) {
    try {
      await api.patch(`/api/tasks/${id}/complete`, {});
      toast.success('Task completed');
      await tasks.reload();
      await summary.reload();
    } catch (err) {
      toast.error('Could not complete task', err instanceof Error ? err.message : undefined);
    }
  }

  async function openNotification(n: AppNotification) {
    try {
      if (!n.read) await api.patch(`/api/notifications/${n.id}/read`, { read: true });
    } catch { /* non-fatal */ }
    if (n.link) window.location.href = n.link;
    else await notifications.reload();
  }

  return (
    <div className="dash">
      {/* Greeting hero */}
      <div className="row g-3 align-items-stretch mb-3">
        <div className="col-xl-7">
          <div className="d-flex align-items-center gap-3 h-100">
            <div className="avatar-ring flex-shrink-0">
              {profile?.avatar_url?.startsWith('http')
                ? <img src={profile.avatar_url} alt="" className="avatar-lg" />
                : <span className="avatar-lg avatar-initials">{initials}</span>}
            </div>
            <div className="min-w-0">
              <h2 className="dash-greeting">{now ? greeting(now) : 'Welcome'}, {firstName}! <span aria-hidden="true">👋</span></h2>
              <p className="text-muted-ayuob mb-1 small">Let&apos;s make today productive and achieve more.</p>
              <div className="small text-muted-ayuob">
                <i className="bi bi-calendar3 me-2" />
                {now ? now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '\u00a0'}
              </div>
            </div>
          </div>
        </div>
        <div className="col-xl-5">
          <div className="quote-card h-100">
            <svg className="quote-art" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
              <circle cx="300" cy="42" r="24" fill="#fde68a" opacity="0.85" />
              <path d="M0 160 L90 70 L150 125 L210 60 L290 140 L340 100 L400 160 Z" fill="#8fb3c9" opacity="0.5" />
              <path d="M0 160 L70 100 L130 140 L200 85 L270 145 L330 115 L400 160 Z" fill="#5d87a3" opacity="0.5" />
              <path d="M0 160 L110 120 L190 150 L260 110 L340 145 L400 130 L400 160 Z" fill="#385d78" opacity="0.45" />
              <path d="M318 88 L318 76 M314 80 L322 80" stroke="#334155" strokeWidth="2" />
            </svg>
            <div className="quote-text">“Dream big, build bigger.”</div>
            <div className="quote-author">— {profile?.full_name ?? 'Ayuob Adan Abdi'}</div>
          </div>
        </div>
      </div>

      <ErrorBanner error={summary.error} onRetry={() => void summary.reload()} />

      {/* Stat cards */}
      <div className="row g-3 mb-3">
        <div className="col-6 col-xl-3"><GradientStat variant="blue" icon="bi-folder-fill" value={summary.loading ? '…' : stats.total_projects ?? 0} label="Total Projects" hint={`${stats.active_projects ?? 0} active`} /></div>
        <div className="col-6 col-xl-3"><GradientStat variant="green" icon="bi-check2-circle" value={summary.loading ? '…' : `${stats.task_completion_rate ?? 0}%`} label="Productivity" hint={deltaText(last7, prev7)} /></div>
        <div className="col-6 col-xl-3"><GradientStat variant="purple" icon="bi-clipboard-check-fill" value={summary.loading ? '…' : stats.completed_tasks ?? 0} label="Tasks Completed" hint={`${stats.pending_tasks ?? 0} pending`} /></div>
        <div className="col-6 col-xl-3"><GradientStat variant="gold" icon="bi-trophy-fill" value={summary.loading ? '…' : stats.active_goals ?? 0} label="Goals Active" hint={`${stats.completed_goals ?? 0} completed`} /></div>
      </div>

      {/* Productivity / Today / Notifications */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-xl-5">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-bar-chart-fill text-primary" />Productivity Overview</h3>
              <select className="form-select form-select-sm w-auto" aria-label="Chart range" value={windowDays} onChange={(e) => setWindowDays(Number(e.target.value))}>
                <option value={7}>Last 7 Days</option>
                <option value={14}>Last 14 Days</option>
                <option value={30}>Last 30 Days</option>
              </select>
            </div>
            {summary.loading || focus.loading ? <LoadingSkeleton rows={6} /> : (
              <MultiLineChart
                labels={chartLabels}
                series={[
                  { label: 'Tasks Completed', values: taskSeries, color: '#2563eb', fill: true },
                  { label: 'Focus Hours', values: focusSeries, color: '#22c55e', fill: true },
                ]}
                height={260}
              />
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-check-circle-fill text-success" />Today&apos;s Tasks</h3>
              <a className="dash-link" href="/tasks">View all →</a>
            </div>
            {tasks.loading ? <LoadingSkeleton rows={5} /> : tasks.error ? <ErrorBanner error={tasks.error} onRetry={() => void tasks.reload()} /> : todayTasks.length === 0 ? (
              <EmptyState icon="bi-check2-circle" title="Nothing scheduled today" message="Add a task to plan your day." action={<a className="btn btn-accent btn-sm" href="/tasks?new=1">Create task</a>} />
            ) : (
              <>
                {todayTasks.map((t) => (
                  <div className="dash-task-row d-flex align-items-center gap-2" key={t.id}>
                    <input type="checkbox" className="form-check-input m-0" aria-label={`Complete ${t.title}`} onChange={() => void completeTask(t.id)} />
                    <a href={`/tasks/${t.id}`} className="task-title small flex-grow-1 text-decoration-none text-reset text-truncate">{t.title}</a>
                    <span className={`priority-pill ${priorityPill[t.priority] ?? 'priority-medium'}`}>{t.priority}</span>
                  </div>
                ))}
                <a className="btn btn-outline-secondary btn-sm w-100 mt-3" href="/tasks?new=1"><i className="bi bi-plus-lg me-1" />Add task</a>
              </>
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-bell-fill text-warning" />Notifications</h3>
              <a className="dash-link" href="/notifications">View all →</a>
            </div>
            {notifications.loading ? <LoadingSkeleton rows={4} /> : notifications.items.length === 0 ? (
              <EmptyState icon="bi-bell-slash" title="All caught up" message="No notifications right now." />
            ) : notifications.items.map((n) => {
              const style = notifStyles[n.type] ?? notifStyles.system;
              return (
                <button type="button" key={n.id} className="notif-row w-100 text-start bg-transparent border-0 p-0" onClick={() => void openNotification(n)}>
                  <span className={`notif-ico ${style.className}`}><i className={`bi ${style.icon}`} /></span>
                  <span className="flex-grow-1 min-w-0">
                    <span className={`notif-title d-block ${n.read ? 'text-muted-ayuob' : ''}`}>{n.title}</span>
                    {n.message && <span className="d-block text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>{n.message}</span>}
                  </span>
                  <span className="notif-time">{timeAgo(n.created_at)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Projects / Goals / Events */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-xl-5">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-rocket-takeoff-fill text-primary" />Active Projects</h3>
              <a className="dash-link" href="/projects">View all →</a>
            </div>
            {projects.loading ? <LoadingSkeleton cards={2} /> : activeProjects.length === 0 ? (
              <EmptyState icon="bi-kanban" title="No active projects" message="Create your first project." action={<a className="btn btn-accent btn-sm" href="/projects/new">New project</a>} />
            ) : (
              <div className="row g-2">
                {activeProjects.map((p) => {
                  const visual = projectVisual(p.category);
                  const progress = Math.round(Number(p.progress) || 0);
                  return (
                    <div className="col-12 col-sm-6" key={p.id}>
                      <a href={`/projects/${p.id}`} className="mini-project text-decoration-none text-reset">
                        <span className={`mini-project-icon ${visual.className}`}><i className={`bi ${visual.icon}`} /></span>
                        <span className="flex-grow-1 min-w-0">
                          <span className="name d-block text-truncate">{p.name}</span>
                          <span className="cat d-block text-truncate">{p.category}</span>
                          <span className="d-flex align-items-center gap-2 mt-2">
                            <span className="progress flex-grow-1"><span className="progress-bar" style={{ width: `${progress}%`, backgroundColor: progress >= 100 ? '#22c55e' : '#97f827' }} /></span>
                            <span className="status"><span className="status-dot" style={{ background: statusDot(p.status) }} />{p.status}</span>
                          </span>
                        </span>
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-4">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-bullseye text-danger" />Goals Progress</h3>
              <a className="dash-link" href="/goals">View all →</a>
            </div>
            {goals.loading ? <LoadingSkeleton rows={5} /> : goals.items.length === 0 ? (
              <EmptyState icon="bi-bullseye" title="No goals yet" message="Define your next milestone." action={<a className="btn btn-accent btn-sm" href="/goals?new=1">Create goal</a>} />
            ) : (
              <div className="d-flex align-items-center gap-3">
                <div style={{ width: 150, flexShrink: 0 }}>
                  <DoughnutChart
                    labels={['Progress', 'Remaining']}
                    values={[goalAverage, Math.max(0, 100 - goalAverage)]}
                    colors={['#97F827', 'rgba(100,116,139,0.14)']}
                    showLegend={false}
                    cutout="76%"
                    centerLabel={`${goalAverage}%`}
                    centerSub="Overall"
                    height={150}
                  />
                </div>
                <div className="flex-grow-1 min-w-0">
                  {topGoals.map((g) => {
                    const done = g.status === 'Completed' || Number(g.progress) >= 100;
                    return (
                      <a href="/goals" key={g.id} className="goal-list-item text-decoration-none text-reset">
                        <span className={`goal-check ${done ? 'done' : ''}`}>{done && <i className="bi bi-check-lg" />}</span>
                        <span className="text-truncate">{g.title}</span>
                        <span className="pct">{Math.round(Number(g.progress) || 0)}%</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-calendar3 text-primary" />Upcoming Events</h3>
              <a className="dash-link" href="/calendar">View all →</a>
            </div>
            {events.loading ? <LoadingSkeleton rows={4} /> : upcomingEvents.length === 0 ? (
              <EmptyState icon="bi-calendar" title="No upcoming events" message="Plan your week in the calendar." action={<a className="btn btn-accent btn-sm" href="/calendar">Open calendar</a>} />
            ) : upcomingEvents.map((e) => {
              const d = new Date(e.start_at);
              return (
                <a href="/calendar" key={e.id} className="event-row text-decoration-none text-reset">
                  <span className="event-date"><span className="day">{d.getDate()}</span><span className="month">{MONTHS[d.getMonth()]}</span></span>
                  <span className="min-w-0">
                    <span className="event-title d-block text-truncate">{e.title}</span>
                    <span className="event-meta d-block">
                      {e.all_day ? 'All Day' : `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${e.end_at ? ` – ${new Date(e.end_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`}
                    </span>
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick actions / Recent activity */}
      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-lightning-charge-fill text-warning" />Quick Actions</h3>
            </div>
            <div className="row g-2">
              {quickActions.map((a) => (
                <div className="col-6 col-md" key={a.href}>
                  <a href={a.href} className={`quick-action-btn ${a.className} text-decoration-none`}><i className={`bi ${a.icon}`} />{a.label}</a>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="col-12 col-xl-6">
          <div className="dash-card h-100">
            <div className="dash-card-head">
              <h3 className="dash-card-title"><i className="bi bi-activity text-info" />Recent Activity</h3>
              <a className="dash-link" href="/reports">View all →</a>
            </div>
            {activity.loading ? <LoadingSkeleton rows={4} /> : activity.items.length === 0 ? (
              <EmptyState icon="bi-clock-history" title="No activity yet" message="Your changes will be recorded here." />
            ) : activity.items.map((a) => {
              const style = activityIcon(a.entity_type);
              return (
                <div className="activity-row" key={a.id}>
                  <i className={`bi ${style.icon} ${style.className} mt-1`} />
                  <div className="flex-grow-1 min-w-0">
                    <div className="small text-truncate text-capitalize">{a.action} {a.entity_type}</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>{new Date(a.created_at).toLocaleString()}</div>
                  </div>
                  <span className="notif-time">{timeAgo(a.created_at)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
