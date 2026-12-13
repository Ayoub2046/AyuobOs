import { useEffect, useState } from 'react';

interface MobileBottomNavProps {
  onOpenMenu: () => void;
}

const mobileTabs = [
  { href: '/dashboard', label: 'Home', icon: 'bi-house-door-fill' },
  { href: '/tasks', label: 'Tasks', icon: 'bi-check2-square' },
  { href: '/calendar', label: 'Calendar', icon: 'bi-calendar3' },
  { href: '/focus', label: 'Focus', icon: 'bi-stopwatch-fill' },
];

export default function MobileBottomNav({ onOpenMenu }: MobileBottomNavProps) {
  const [path, setPath] = useState('');

  useEffect(() => {
    setPath(window.location.pathname);
  }, []);

  return (
    <nav className="mobile-bottom-nav d-lg-none" aria-label="Mobile quick navigation">
      {mobileTabs.map((item) => {
        const active = path === item.href || (item.href !== '/dashboard' && path.startsWith(`${item.href}/`));
        return (
          <a
            key={item.href}
            href={item.href}
            className={`mobile-bottom-item ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <i className={`bi ${item.icon}`} />
            <span>{item.label}</span>
          </a>
        );
      })}
      <button type="button" className="mobile-bottom-item" onClick={onOpenMenu} aria-label="Open all pages">
        <i className="bi bi-grid-fill" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
