export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: 'bi-grid-1x2-fill' },
      { href: '/analytics', label: 'Analytics', icon: 'bi-bar-chart-fill' },
      { href: '/reports', label: 'Reports', icon: 'bi-file-earmark-bar-graph-fill' },
    ],
  },
  {
    title: 'Work',
    items: [
      { href: '/projects', label: 'Projects', icon: 'bi-kanban-fill' },
      { href: '/tasks', label: 'Tasks', icon: 'bi-check2-square' },
      { href: '/calendar', label: 'Calendar', icon: 'bi-calendar3' },
      { href: '/focus', label: 'Focus', icon: 'bi-stopwatch-fill' },
    ],
  },
  {
    title: 'Growth',
    items: [
      { href: '/goals', label: 'Goals', icon: 'bi-bullseye' },
      { href: '/learning', label: 'Learning', icon: 'bi-mortarboard-fill' },
      { href: '/research', label: 'Research', icon: 'bi-flask-fill' },
      { href: '/achievements', label: 'Achievements', icon: 'bi-trophy-fill' },
    ],
  },
  {
    title: 'Personal',
    items: [
      { href: '/business', label: 'Business', icon: 'bi-briefcase-fill' },
      { href: '/notes', label: 'Notes', icon: 'bi-sticky-fill' },
      { href: '/notifications', label: 'Notifications', icon: 'bi-bell-fill' },
      { href: '/profile', label: 'Profile', icon: 'bi-person-badge-fill' },
      { href: '/settings', label: 'Settings', icon: 'bi-gear-fill' },
    ],
  },
];
