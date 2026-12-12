import { useEffect, useState } from 'react';
import GlobalSearch from './GlobalSearch';
import NotificationDropdown from './NotificationDropdown';
import ProfileDropdown from './ProfileDropdown';
import QuickAdd from './QuickAdd';
import { useAuth } from '../../hooks/useAuth';

interface NavbarProps {
  onOpenMobile: () => void;
}

export default function Navbar({ onOpenMobile }: NavbarProps) {
  const { profile } = useAuth();
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => undefined);
    else void document.exitFullscreen().catch(() => undefined);
  }

  return (
    <header className="top-navbar">
      <button type="button" className="btn btn-icon border-ayuob d-lg-none" aria-label="Open navigation" onClick={onOpenMobile}>
        <i className="bi bi-list" />
      </button>
      <div className="flex-grow-1 d-flex">
        <GlobalSearch />
      </div>
      <div className="d-flex align-items-center gap-2 ms-auto">
        <NotificationDropdown />
        <button type="button" className="btn btn-icon d-none d-sm-inline-flex border-0 text-muted-ayuob" aria-label={fullscreen ? 'Exit full screen' : 'Enter full screen'} title="Full screen" onClick={toggleFullscreen}>
          <i className={`bi ${fullscreen ? 'bi-fullscreen-exit' : 'bi-arrows-angle-expand'}`} />
        </button>
        <div className="d-none d-md-block"><QuickAdd compact /></div>
        <ProfileDropdown profile={profile} />
      </div>
    </header>
  );
}
