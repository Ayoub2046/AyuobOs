import { useEffect, useState } from 'react';
import { navGroups } from './nav';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../services/api';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const labelOverrides: Record<string, string> = { '/focus': 'Focus Timer' };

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

export default function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [path, setPath] = useState('');
  const [unread, setUnread] = useState(0);
  const { profile } = useAuth();
  const { mode, toggle } = useTheme();

  useEffect(() => {
    setPath(window.location.pathname);
    try { setCollapsed(localStorage.getItem('ayuob.sidebar.collapsed') === 'true'); } catch { /* ignore */ }
    void api.get<{ count: number }>('/api/notifications/unread-count').then((r) => setUnread(r.count)).catch(() => undefined);
  }, []);

  function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem('ayuob.sidebar.collapsed', String(next)); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('ayuob:sidebar', { detail: next }));
  }

  const items = navGroups.flatMap((group) => group.items);
  const initials = (profile?.full_name ?? 'AO').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'AO';
  const role = profile?.professional_identity?.split(',')[0] || 'Owner';

  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={onCloseMobile} role="presentation" />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Main navigation">
        <a className="sidebar-brand" href="/dashboard">
          <BrandLogo />
          <span className="nav-label sidebar-brand-text">
            AYUOB OS
            <span className="sidebar-brand-sub">Build. Track. Grow.</span>
          </span>
          <button type="button" className="sidebar-collapse-btn d-none d-lg-inline-flex ms-auto" onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <i className={`bi ${collapsed ? 'bi-chevron-double-right' : 'bi-chevron-double-left'}`} />
          </button>
        </a>

        <nav className="sidebar-nav">
          {items.map((item) => {
            const active = path === item.href || (item.href !== '/dashboard' && path.startsWith(`${item.href}/`));
            return (
              <a
                key={item.href}
                href={item.href}
                className={`nav-link-ayuob ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                title={labelOverrides[item.href] ?? item.label}
                onClick={onCloseMobile}
              >
                <i className={`bi ${item.icon}`} />
                <span className="nav-label">{labelOverrides[item.href] ?? item.label}</span>
                {item.href === '/business' && <span className="nav-badge nav-badge-brand">JSOM TECH</span>}
                {item.href === '/notifications' && unread > 0 && <span className="nav-badge nav-badge-count">{unread > 99 ? '99+' : unread}</span>}
              </a>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <a href="/business" className="jsom-card" aria-label="JSOM TECH workspace">
            <span className="jsom-icon"><i className="bi bi-rocket-takeoff-fill" /></span>
            <span>
              <span className="jsom-title">JSOM TECH</span>
              <span className="jsom-sub">Innovating Tomorrow</span>
            </span>
          </a>

          <div className="theme-row">
            <span className="nav-label"><i className="bi bi-moon-stars me-2" />Dark Mode</span>
            <div className="form-check form-switch m-0">
              <input className="form-check-input" type="checkbox" role="switch" id="theme-switch" checked={mode === 'dark'} onChange={toggle} aria-label="Toggle dark mode" />
            </div>
          </div>

          <a href="/profile" className="sidebar-profile" aria-label="Open profile">
            {profile?.avatar_url?.startsWith('http')
              ? <img src={profile.avatar_url} alt="" className="avatar" />
              : <span className="avatar">{initials}</span>}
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
