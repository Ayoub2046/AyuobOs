import { useEffect, useState, type ReactNode } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import MobileBottomNav from './MobileBottomNav';
import PwaInstallBanner from '../pwa/PwaInstallBanner';
import PushNotificationBridge from '../notifications/PushNotificationBridge';
import { ToastProvider } from '../ui/Toast';
import { useAuthOptional } from '../../hooks/useAuth';

interface AppShellProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: string[];
  actions?: ReactNode;
  hideHeader?: boolean;
  children: ReactNode;
}

export default function AppShell({ title, subtitle, breadcrumbs, actions, hideHeader = false, children }: AppShellProps) {
  const auth = useAuthOptional();
  const persistedCollapsed = auth?.settings?.ui_preferences?.sidebar_collapsed === true;
  const [collapsed, setCollapsed] = useState(persistedCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setCollapsed(persistedCollapsed);
  }, [persistedCollapsed]);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (auth) {
        void auth.updateSettings({ ui_preferences: { sidebar_collapsed: next } }).catch(() => undefined);
      }
      return next;
    });
  };

  return (
    <ToastProvider>
      <div className="app-shell">
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <div className={`main-content ${collapsed ? 'sidebar-collapsed' : ''}`}>
          <Navbar
            collapsed={collapsed}
            onToggleCollapse={handleToggleCollapse}
            onOpenMobile={() => setMobileOpen(true)}
          />
          <main className="page-content">
            {!hideHeader && (
              <div className="page-header">
                {breadcrumbs && breadcrumbs.length > 0 && (
                  <nav aria-label="Breadcrumb" className="page-breadcrumb">
                    <ol className="breadcrumb">
                      <li className="breadcrumb-item"><a href="/dashboard">Home</a></li>
                      {breadcrumbs.map((crumb, i) => (
                        <li className={`breadcrumb-item ${i === breadcrumbs.length - 1 ? 'active' : ''}`} key={`${crumb}-${i}`} aria-current={i === breadcrumbs.length - 1 ? 'page' : undefined}>{crumb}</li>
                      ))}
                    </ol>
                  </nav>
                )}
                <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                  <div>
                    <h1 className="page-title">{title}</h1>
                    {subtitle && <p className="page-subtitle">{subtitle}</p>}
                  </div>
                  {actions && <div className="d-flex flex-wrap gap-2 align-items-center">{actions}</div>}
                </div>
              </div>
            )}
            {children}
          </main>
        </div>
        <MobileBottomNav onOpenMenu={() => setMobileOpen(true)} />
        <PwaInstallBanner />
        <PushNotificationBridge />
      </div>
    </ToastProvider>
  );
}
