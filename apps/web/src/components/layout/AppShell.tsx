import { useEffect, useState, type ReactNode } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { ToastProvider } from '../ui/Toast';

interface AppShellProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: string[];
  actions?: ReactNode;
  children: ReactNode;
}

export default function AppShell({ title, subtitle, breadcrumbs, actions, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem('ayuob.sidebar.collapsed') === 'true'); } catch { /* ignore */ }
    function onSidebar(e: Event) { setCollapsed((e as CustomEvent<boolean>).detail); }
    window.addEventListener('ayuob:sidebar', onSidebar);
    return () => window.removeEventListener('ayuob:sidebar', onSidebar);
  }, []);

  return (
    <ToastProvider>
      <div className="app-shell">
        <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
        <div className={`main-content ${collapsed ? 'sidebar-collapsed' : ''}`}>
          <Navbar breadcrumbs={breadcrumbs} onOpenMobile={() => setMobileOpen(true)} />
          <main className="page-content">
            <div className="page-header d-flex flex-wrap justify-content-between align-items-start gap-3">
              <div>
                <h1 className="page-title">{title}</h1>
                {subtitle && <p className="page-subtitle">{subtitle}</p>}
              </div>
              {actions && <div className="d-flex flex-wrap gap-2 align-items-center">{actions}</div>}
            </div>
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
