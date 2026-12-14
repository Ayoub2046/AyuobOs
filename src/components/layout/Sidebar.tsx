import { useCallback, useEffect, useState } from 'react';
import { navItems } from './nav';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../services/api';
import { useBusinessLogoUrl } from '../../services/businessLogo';
import UserAvatar from '../ui/UserAvatar';
import { resolveLearningTrack } from '../../features/learning/learningTracks';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function BrandLogo() {
  return (
    <svg className="brand-logo" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="ayuob-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c1ff72" />
          <stop offset="1" stopColor="#7ce016" />
        </linearGradient>
      </defs>
      <path fillRule="evenodd" fill="url(#ayuob-logo)" d="M20 3 L37 37 H28.6 L25.4 30 H14.6 L11.4 37 H3 Z M20 16.5 L17 25 H23 Z" />
    </svg>
  );
}

export default function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const [path, setPath] = useState('');
  const [unread, setUnread] = useState(0);
  const [pendingTasks, setPendingTasks] = useState(0);
  const [trashCount, setTrashCount] = useState(0);
  const [businessLogoError, setBusinessLogoError] = useState(false);
  const { profile, settings } = useAuth();
  const { mode, toggle } = useTheme();
  const track = resolveLearningTrack(profile, settings);
  const businessLogoUrl = useBusinessLogoUrl(settings?.ui_preferences?.business_logo);

  useEffect(() => {
    setBusinessLogoError(false);
  }, [businessLogoUrl]);

  const refreshCounts = useCallback(() => {
    void api.get<{ count: number }>('/api/notifications/unread-count')
      .then((r) => setUnread(r.count))
      .catch(() => undefined);
    void api.get<{ stats?: { pending_tasks?: number } }>('/api/analytics/summary')
      .then((r) => setPendingTasks(Number(r.stats?.pending_tasks ?? 0)))
      .catch(() => undefined);
    void api.get<{ count: number }>('/api/recycle-bin/count')
      .then((r) => setTrashCount(Number(r.count ?? 0)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setPath(window.location.pathname);
    refreshCounts();
    const onRefresh = () => refreshCounts();
    window.addEventListener('ayuob:refresh-counts', onRefresh);
    return () => window.removeEventListener('ayuob:refresh-counts', onRefresh);
  }, [refreshCounts]);

  function toggleCollapse(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    onToggleCollapse();
  }

  const isOwner = profile?.is_owner === true;
  const role = profile?.professional_identity?.split(',')[0]
    || (isOwner ? 'Super Admin' : track === 'health_science' ? 'Health Science Student' : track === 'agricultural_science' ? 'Agricultural Science Student' : 'Personal Workspace');
  const brandTagline = track === 'health_science'
    ? 'Learn. Research. Heal.'
    : track === 'agricultural_science'
      ? 'Plant. Research. Sustain.'
      : 'Build. Track. Grow.';
  const baseNavItems = isOwner ? navItems : navItems.filter((item) => item.href !== '/business');
  const visibleItems = isOwner
    ? [
      ...baseNavItems.slice(0, -1),
      { href: '/users', label: 'Users & Friends', icon: 'bi-people-fill' },
      baseNavItems[baseNavItems.length - 1],
    ]
    : baseNavItems;

  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={onCloseMobile} role="presentation" />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Main navigation">
        <button
          type="button"
          className="sidebar-edge-toggle d-none d-lg-inline-flex"
          onClick={toggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <i className={`bi ${collapsed ? 'bi-chevron-right' : 'bi-chevron-left'}`} />
        </button>
        <a className="sidebar-brand" href="/dashboard">
          <BrandLogo />
          <span className="nav-label sidebar-brand-text">
            AYUOB OS
            <span className="sidebar-brand-sub">{brandTagline}</span>
          </span>
          <button type="button" className="sidebar-collapse-btn d-none d-lg-inline-flex ms-auto" onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <i className={`bi ${collapsed ? 'bi-chevron-double-right' : 'bi-chevron-double-left'}`} />
          </button>
          <button
            type="button"
            className="sidebar-collapse-btn d-inline-flex d-lg-none ms-auto"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onCloseMobile(); }}
            aria-label="Close navigation"
          >
            <i className="bi bi-x-lg" />
          </button>
        </a>

        <nav className="sidebar-nav">
          {visibleItems.map((item) => {
            const active = path === item.href || (item.href !== '/dashboard' && path.startsWith(`${item.href}/`));
            return (
              <a
                key={item.href}
                href={item.href}
                className={`nav-link-ayuob ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                onClick={onCloseMobile}
              >
                <i className={`bi ${item.icon}`} />
                <span className="nav-label">{item.label}</span>
                {item.href === '/tasks' && pendingTasks > 0 && (
                  <span className="nav-badge nav-badge-tasks">{pendingTasks > 99 ? '99+' : pendingTasks}</span>
                )}
                {item.href === '/business' && isOwner && <span className="nav-badge nav-badge-brand">JSOM TECH</span>}
                {item.href === '/users' && <span className="nav-badge nav-badge-brand">Admin</span>}
                {item.href === '/notifications' && unread > 0 && (
                  <span className="nav-badge nav-badge-count">{unread > 99 ? '99+' : unread}</span>
                )}
                {item.href === '/recycle-bin' && trashCount > 0 && (
                  <span className="nav-badge nav-badge-tasks">{trashCount > 99 ? '99+' : trashCount}</span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {isOwner ? (
            <a href="/business" className="jsom-card" aria-label="JSOM TECH workspace">
              <span className={`jsom-icon ${businessLogoUrl && !businessLogoError ? 'jsom-icon-custom' : ''}`}>
                {businessLogoUrl && !businessLogoError ? (
                  <img
                    src={businessLogoUrl}
                    alt="JSOM TECH logo"
                    className="jsom-icon-img"
                    onError={() => setBusinessLogoError(true)}
                  />
                ) : (
                  <i className="bi bi-rocket-takeoff-fill" />
                )}
              </span>
              <span>
                <span className="jsom-title">JSOM TECH</span>
                <span className="jsom-sub">Innovating Tomorrow</span>
              </span>
            </a>
          ) : track === 'health_science' ? (
            <a href="/learning" className="jsom-card" aria-label="Health Science learning hub">
              <span className="jsom-icon" style={{ background: 'linear-gradient(135deg, #0d9488, #14b8a6)' }}>
                <i className="bi bi-heart-pulse-fill" />
              </span>
              <span>
                <span className="jsom-title">Study Smart, Serve Better</span>
                <span className="jsom-sub">Health Science Student</span>
              </span>
            </a>
          ) : track === 'agricultural_science' ? (
            <a href="/learning" className="jsom-card" aria-label="Agricultural Science learning hub">
              <span className="jsom-icon" style={{ background: 'linear-gradient(135deg, #15803d, #65a30d)' }}>
                <i className="bi bi-tree-fill" />
              </span>
              <span>
                <span className="jsom-title">Grow Smart, Feed Tomorrow</span>
                <span className="jsom-sub">Agricultural Science</span>
              </span>
            </a>
          ) : (
            <a href="/dashboard" className="jsom-card" aria-label="Personal workspace">
              <span className="jsom-icon"><i className="bi bi-shield-lock-fill" /></span>
              <span>
                <span className="jsom-title">{profile?.company || 'Private Space'}</span>
                <span className="jsom-sub">Isolated Dashboard</span>
              </span>
            </a>
          )}

          <div className="theme-row">
            <span className="nav-label"><i className="bi bi-moon-stars me-2" />Dark Mode</span>
            <div className="form-check form-switch m-0">
              <input className="form-check-input" type="checkbox" role="switch" id="theme-switch" checked={mode === 'dark'} onChange={toggle} aria-label="Toggle dark mode" />
            </div>
          </div>

          <a href="/profile" className={`sidebar-profile ${path.startsWith('/profile') ? 'active' : ''}`} aria-label="Open profile">
            <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="avatar" />
            <span className="nav-label flex-grow-1 min-w-0">
              <span className="name text-truncate">{profile?.full_name ?? 'AYUOB OS Owner'}</span>
              <span className="role text-truncate">{role}</span>
            </span>
            <i className="bi bi-chevron-down nav-label small opacity-50" />
          </a>
        </div>
      </aside>
    </>
  );
}
