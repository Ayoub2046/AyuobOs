import { useEffect, useState } from 'react';
import GlobalSearch from './GlobalSearch';
import GlobalFocusTimer from '../focus/GlobalFocusTimer';
import NotificationDropdown from './NotificationDropdown';
import ProfileDropdown from './ProfileDropdown';
import QuickAdd from './QuickAdd';
import { useAuth } from '../../hooks/useAuth';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { useToast } from '../ui/Toast';

interface NavbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
}

export default function Navbar({ collapsed, onToggleCollapse, onOpenMobile }: NavbarProps) {
  const { profile } = useAuth();
  const { canInstall, isIos, promptInstall } = usePwaInstall();
  const toast = useToast();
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

  async function handleInstall() {
    const outcome = await promptInstall();
    if (outcome === 'ios') {
      toast.info('Install on iPhone / iPad', 'Tap Share → Add to Home Screen in Safari.');
    } else if (outcome === 'accepted') {
      toast.success('AYUOB OS installed', 'You can now launch it from your home screen.');
    }
  }

  return (
    <header className="top-navbar">
      <button type="button" className="btn btn-icon border-ayuob d-lg-none flex-shrink-0" aria-label="Open navigation" onClick={onOpenMobile}>
        <i className="bi bi-list" />
      </button>
      <button
        type="button"
        className="btn btn-icon border-ayuob d-none d-lg-inline-flex flex-shrink-0"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={onToggleCollapse}
      >
        <i className={`bi ${collapsed ? 'bi-layout-sidebar' : 'bi-layout-sidebar-inset'}`} />
      </button>
      <div className="flex-grow-1 d-flex min-w-0">
        <GlobalSearch />
      </div>
      <div className="d-flex align-items-center gap-1 gap-sm-2 ms-auto flex-shrink-0">
        <GlobalFocusTimer />
        {canInstall && (
          <button
            type="button"
            className="btn btn-sm btn-accent rounded-pill px-2 px-sm-3 d-inline-flex align-items-center gap-1 fw-semibold"
            onClick={() => void handleInstall()}
            title={isIos ? 'Add AYUOB OS to Home Screen' : 'Install AYUOB OS App'}
          >
            <i className="bi bi-download" />
            <span className="d-none d-md-inline">Install App</span>
          </button>
        )}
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
