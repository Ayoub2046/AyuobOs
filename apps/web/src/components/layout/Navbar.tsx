import { useEffect, useState } from 'react';
import GlobalSearch from './GlobalSearch';
import NotificationDropdown from './NotificationDropdown';
import ProfileDropdown from './ProfileDropdown';
import QuickAdd from './QuickAdd';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';

interface NavbarProps {
  breadcrumbs?: string[];
  onOpenMobile: () => void;
}

export default function Navbar({ breadcrumbs, onOpenMobile }: NavbarProps) {
  const { profile } = useAuth();
  const { mode, toggle } = useTheme();
  const [autoCrumbs, setAutoCrumbs] = useState<string[]>([]);

  useEffect(() => {
    setAutoCrumbs(window.location.pathname.split('/').filter(Boolean).map((s) => s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())));
  }, []);

  const crumbs = breadcrumbs?.length ? breadcrumbs : autoCrumbs;

  return (
    <header className="top-navbar">
      <button type="button" className="btn btn-light border-ayuob d-lg-none" aria-label="Open navigation" onClick={onOpenMobile}>
        <i className="bi bi-list" />
      </button>
      <nav aria-label="Breadcrumb" className="d-none d-xl-block">
        <ol className="breadcrumb mb-0 small">
          <li className="breadcrumb-item"><a href="/dashboard">Home</a></li>
          {crumbs.map((crumb, i) => (
            <li className={`breadcrumb-item ${i === crumbs.length - 1 ? 'active' : ''}`} key={`${crumb}-${i}`} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{crumb}</li>
          ))}
        </ol>
      </nav>
      <div className="ms-auto d-flex align-items-center gap-2">
        <div className="d-none d-md-block"><GlobalSearch /></div>
        <button type="button" className="btn btn-light border-ayuob" aria-label="Toggle dark mode" title="Toggle dark mode" onClick={toggle}>
          <i className={`bi ${mode === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
        </button>
        <NotificationDropdown profileName={profile?.full_name} />
        <div className="d-none d-sm-block"><QuickAdd /></div>
        <ProfileDropdown profile={profile} />
      </div>
    </header>
  );
}
