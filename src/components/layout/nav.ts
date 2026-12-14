export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'bi-house-door-fill' },
  { href: '/projects', label: 'Projects', icon: 'bi-folder-fill' },
  { href: '/tasks', label: 'Tasks', icon: 'bi-list-check' },
  { href: '/calendar', label: 'Calendar', icon: 'bi-calendar3' },
  { href: '/goals', label: 'Goals', icon: 'bi-bullseye' },
  { href: '/tracker', label: 'Daily Tracker', icon: 'bi-calendar2-check-fill' },
  { href: '/learning', label: 'Learning', icon: 'bi-mortarboard-fill' },
  { href: '/university', label: 'University Hub', icon: 'bi-bank2' },
  { href: '/research', label: 'Research', icon: 'bi-search' },
  { href: '/business', label: 'Business', icon: 'bi-building-fill' },
  { href: '/notes', label: 'Notes', icon: 'bi-file-earmark-text-fill' },
  { href: '/focus', label: 'Focus Timer', icon: 'bi-stopwatch-fill' },
  { href: '/analytics', label: 'Analytics', icon: 'bi-bar-chart-fill' },
  { href: '/achievements', label: 'Achievements', icon: 'bi-trophy-fill' },
  { href: '/reports', label: 'Reports', icon: 'bi-file-earmark-bar-graph-fill' },
  { href: '/notifications', label: 'Notifications', icon: 'bi-bell-fill' },
  { href: '/recycle-bin', label: 'Recycle Bin', icon: 'bi-trash3-fill' },
  { href: '/settings', label: 'Settings', icon: 'bi-gear-fill' },
];

export const navGroups: NavGroup[] = [
  { title: 'Workspace', items: navItems },
];
