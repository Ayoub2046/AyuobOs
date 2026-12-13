import { useAuthOptional } from '../../hooks/useAuth';

export default function QuickAdd({ compact = false }: { compact?: boolean }) {
  const auth = useAuthOptional();
  const isOwner = auth?.profile?.is_owner === true;

  const actions = [
    { href: '/tasks/new', icon: 'bi-check2-square', label: 'New task' },
    { href: '/projects/new', icon: 'bi-kanban', label: 'New project' },
    { href: '/calendar/new', icon: 'bi-calendar-plus', label: 'Add event' },
    { href: '/goals/new', icon: 'bi-bullseye', label: 'New goal' },
    { href: '/notes/new', icon: 'bi-sticky', label: 'New note' },
    { href: '/learning/new', icon: 'bi-mortarboard', label: 'New learning path' },
    { href: '/learning/courses/new', icon: 'bi-book', label: 'New course' },
    { href: '/research/new', icon: 'bi-eyedropper', label: 'New research project' },
    { href: '/research/papers/new', icon: 'bi-file-earmark-richtext', label: 'New research paper' },
    { href: '/research/experiments/new', icon: 'bi-activity', label: 'New experiment' },
    ...(isOwner ? [{ href: '/business/projects/new', icon: 'bi-briefcase', label: 'New business project' }] : []),
    { href: '/achievements/new', icon: 'bi-trophy', label: 'New achievement' },
    { href: '/focus', icon: 'bi-stopwatch', label: 'Start focus session' },
  ];

  return (
    <div className="dropdown">
      <button
        className={`btn d-flex align-items-center gap-2 ${compact ? 'btn-icon border-0 text-muted-ayuob' : 'btn-accent'}`}
        type="button"
        data-bs-toggle="dropdown"
        aria-expanded="false"
        aria-label="Quick add"
        title="Quick add"
      >
        <i className="bi bi-plus-lg fs-5" /> {!compact && <span className="d-none d-md-inline">Quick add</span>}
      </button>
      <div className="dropdown-menu dropdown-menu-end shadow border-ayuob">
        {actions.map((a) => (
          <a key={a.href} className="dropdown-item" href={a.href}><i className={`bi ${a.icon} me-2`} />{a.label}</a>
        ))}
      </div>
    </div>
  );
}
