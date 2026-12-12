import { useEffect, useState } from 'react';
import { navGroups } from './nav';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [path, setPath] = useState('');

  useEffect(() => {
    setPath(window.location.pathname);
    try { setCollapsed(localStorage.getItem('ayuob.sidebar.collapsed') === 'true'); } catch { /* ignore */ }
  }, []);

  function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem('ayuob.sidebar.collapsed', String(next)); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('ayuob:sidebar', { detail: next }));
  }

  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={onCloseMobile} role="presentation" />}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Main navigation">
        <a className="sidebar-brand" href="/dashboard">
          <span className="brand-mark">A</span>
          <span className="nav-label sidebar-brand-text">AYUOB OS <span className="text-accent" style={{ fontSize: '0.6rem', display: 'block' }}>Build. Track. Grow.</span></span>
        </a>

        <nav className="sidebar-nav">
          {navGroups.map((group) => (
            <div key={group.title}>
              <div className="nav-section-title">{group.title}</div>
              {group.items.map((item) => {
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
                  </a>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="nav-link-ayuob w-100 border-0 bg-transparent" onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <i className={`bi ${collapsed ? 'bi-chevron-double-right' : 'bi-chevron-double-left'}`} />
            <span className="nav-label">Collapse sidebar</span>
          </button>
        </div>
      </aside>
    </>
  );
}
