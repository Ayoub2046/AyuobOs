/**
 * Lightweight i18n scaffold. English is the shipped language; Somali can be
 * added by extending the dictionary below. Language preference is stored in
 * user_settings and cached in localStorage.
 */

export type Language = 'en' | 'so';

const en: Record<string, string> = {
  'app.name': 'AYUOB OS',
  'app.tagline': 'Build. Track. Grow.',
  'nav.dashboard': 'Dashboard',
  'nav.projects': 'Projects',
  'nav.tasks': 'Tasks',
  'nav.calendar': 'Calendar',
  'nav.goals': 'Goals',
  'nav.learning': 'Learning',
  'nav.research': 'Research',
  'nav.business': 'Business',
  'nav.notes': 'Notes',
  'nav.focus': 'Focus',
  'nav.analytics': 'Analytics',
  'nav.achievements': 'Achievements',
  'nav.reports': 'Reports',
  'nav.notifications': 'Notifications',
  'nav.profile': 'Profile',
  'nav.settings': 'Settings',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.create': 'Create',
  'common.loading': 'Loading…',
  'common.noData': 'No data yet',
  'common.search': 'Search',
  'common.logout': 'Log out',
};

// Somali translations will be added here. Missing keys fall back to English.
const so: Record<string, string> = {
  'app.name': 'AYUOB OS',
  'nav.dashboard': 'Dashboard',
};

const dictionaries: Record<Language, Record<string, string>> = { en, so };

export function t(key: string, language: Language = 'en'): string {
  return dictionaries[language]?.[key] ?? en[key] ?? key;
}

export function getLanguage(): Language {
  try { return (localStorage.getItem('ayuob.language') as Language) || 'en'; } catch { return 'en'; }
}

export function setLanguage(language: Language): void {
  try { localStorage.setItem('ayuob.language', language); } catch { /* ignore */ }
}
