import { useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiData } from '../../hooks/useApi';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import { applyTheme, type ThemeMode } from '../../hooks/useTheme';
import { setLanguage, type Language } from '../../services/i18n';
import type { UserSettings } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import Modal from '../../components/ui/Modal';
import UserAvatar from '../../components/ui/UserAvatar';
import LoginBackgroundManager from '../../components/auth/LoginBackgroundManager';
import BusinessLogoManager from '../../components/business/BusinessLogoManager';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

const accentOptions = ['#97f827', '#2563eb', '#7c3aed', '#f59e0b', '#0ea5e9', '#10b981'];
const timezones = [
  'Africa/Mogadishu',
  'Africa/Nairobi',
  'UTC',
  'Europe/London',
  'Asia/Dubai',
  'America/New_York',
  'America/Los_Angeles',
];

const defaultNotifPrefs: Record<string, boolean> = {
  motivation_alerts: true,
  missing_work_reminders: true,
  daily_tracker: true,
  upcoming_deadline: true,
  overdue: true,
  task_reminder: true,
  calendar_event: true,
  project_milestone: true,
  goal_reminder: true,
};

const notifPrefLabels: Record<string, string> = {
  motivation_alerts: 'Motivation Celebration Alerts',
  missing_work_reminders: 'Every-5-Min Missing Work Reminders',
  daily_tracker: 'Daily Tracker Habits',
  upcoming_deadline: 'Project Deadlines',
  overdue: 'Overdue Tasks',
  task_reminder: 'Upcoming Tasks',
  task_reminders: 'Task Reminders',
  calendar_event: 'Calendar Events',
  project_milestone: 'Project Milestones',
  goal_reminder: 'Goal Targets',
  system: 'System Alerts',
  email_notifications: 'Email Notifications',
  weekly_summary: 'Weekly Summary',
};

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <SettingsPageContent />
    </ProtectedRoute>
  );
}

function SettingsPageContent() {
  const settings = useApiData<UserSettings>('/api/profile/settings');
  const { profile, updateSettings, signOut } = useAuth();
  const { canInstall, isIos, installed, promptInstall } = usePwaInstall();
  const toast = useToast();

  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [accent, setAccent] = useState('#97f827');
  const [density, setDensity] = useState<'compact' | 'comfortable' | 'spacious'>('comfortable');
  const [language, setLanguageState] = useState<Language>('en');
  const [timezone, setTimezone] = useState('Africa/Mogadishu');
  const [dailyGoal, setDailyGoal] = useState(100);
  const [prefs, setPrefs] = useState<Record<string, boolean>>(defaultNotifPrefs);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savedBanner, setSavedBanner] = useState('All changes saved');

  useEffect(() => {
    if (!settings.data) return;
    if (settings.data.theme) setThemeState(settings.data.theme);
    if (settings.data.language) setLanguageState(settings.data.language);
    if (settings.data.timezone) setTimezone(settings.data.timezone);
    if (settings.data.daily_goal_minutes) setDailyGoal(settings.data.daily_goal_minutes);
    if (settings.data.notification_preferences && Object.keys(settings.data.notification_preferences).length > 0) {
      setPrefs({ ...defaultNotifPrefs, ...settings.data.notification_preferences });
    }
    const ui = settings.data.ui_preferences;
    if (ui?.accent_color) setAccent(ui.accent_color);
    if (ui?.density) setDensity(ui.density);
  }, [settings.data]);

  async function update(values: Record<string, unknown>, message = 'Settings saved') {
    try {
      setBusy(true);
      setSavedBanner('Saving…');
      const saved = await updateSettings(values);
      settings.setData(saved);
      setSavedBanner('All changes saved successfully!');
      toast.success(message);
    } catch (err) {
      setSavedBanner('Save failed');
      toast.error('Could not save settings', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  function chooseTheme(mode: ThemeMode) {
    setThemeState(mode);
    applyTheme(mode);
    void update({ theme: mode }, `Theme set to ${mode}`);
  }

  function chooseAccent(hex: string) {
    setAccent(hex);
    void update({ ui_preferences: { accent_color: hex } }, 'Accent color updated');
  }

  function chooseDensity(next: 'compact' | 'comfortable' | 'spacious') {
    setDensity(next);
    void update({ ui_preferences: { density: next } }, `Layout density set to ${next}`);
  }

  function chooseLanguage(lang: Language) {
    setLanguageState(lang);
    setLanguage(lang);
    void update({ language: lang });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    try {
      setBusy(true);
      await api.post('/api/profile/password', { new_password: newPassword });
      setNewPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setPasswordOpen(false);
      toast.success('Password updated successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update password';
      setPasswordError(msg);
      toast.error('Could not change password', msg);
    } finally {
      setBusy(false);
    }
  }

  async function exportData() {
    try {
      setExporting(true);
      const endpoints: [string, string][] = [
        ['profile', '/api/profile/me'],
        ['settings', '/api/profile/settings'],
        ['projects', '/api/projects?page_size=500'],
        ['tasks', '/api/tasks?page_size=500'],
        ['goals', '/api/goals?page_size=500'],
        ['notes', '/api/notes?page_size=500'],
        ['calendar', '/api/calendar?page_size=500'],
        ['learning_sessions', '/api/learning/sessions?page_size=500'],
        ['learning_courses', '/api/learning/courses?page_size=500'],
        ['skills', '/api/learning/skills?page_size=500'],
        ['research_projects', '/api/research/projects?page_size=500'],
        ['research_papers', '/api/research/papers?page_size=500'],
        ['clients', '/api/business/clients?page_size=500'],
        ['business_transactions', '/api/business/transactions?page_size=500'],
        ['focus', '/api/focus?page_size=500'],
        ['achievements', '/api/achievements?page_size=500'],
        ['notifications', '/api/notifications?page_size=500'],
      ];
      const payload: Record<string, unknown> = { exported_at: new Date().toISOString(), product: 'AYUOB OS' };
      await Promise.all(endpoints.map(async ([key, path]) => { payload[key] = await api.get(path).catch(() => null); }));
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `ayuob-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Data exported', 'JSON file downloaded');
    } catch (err) {
      toast.error('Could not export data', err instanceof Error ? err.message : undefined);
    } finally {
      setExporting(false);
    }
  }

  const githubEnabled = settings.data?.github_enabled === true;
  const financeEnabled = settings.data?.financial_modules_enabled === true;

  return (
    <AppShell title="Settings" subtitle="Manage your account, preferences, and AYUOB OS configuration." breadcrumbs={['Settings']} hideHeader>
        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-lime" aria-hidden="true">
              <i className="bi bi-gear-fill" />
            </span>
            <div>
              <h1 className="page-title fw-bold">Settings</h1>
              <p className="page-subtitle mb-0">Manage your account, preferences, and AYUOB OS configuration.</p>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            {profile?.is_owner && (
              <a href="/users" className="btn btn-primary-ayuob btn-sm rounded-3 px-3 py-2 fw-semibold">
                <i className="bi bi-people-fill me-1" />Manage Users &amp; Friends
              </a>
            )}
            <span
              className="badge rounded-3 px-3 py-2 fw-semibold d-inline-flex align-items-center gap-2"
              style={{ background: 'rgba(132, 230, 31, 0.2)', color: '#14532d', fontSize: '0.78rem' }}
            >
              <i className="bi bi-check-circle-fill text-success" />
              {savedBanner}
            </span>
          </div>
        </div>

        {settings.loading ? (
          <LoadingSkeleton cards={6} />
        ) : (
          <>
            {/* Row 1: Account Profile + Preferences + Appearance */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-4">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-person-fill text-primary" />
                      Account Profile
                    </h3>
                    <a href="/profile" className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold" style={{ fontSize: '0.74rem' }}>
                      Edit Profile <i className="bi bi-pencil ms-1" />
                    </a>
                  </div>

                  <div className="d-flex align-items-center gap-3 mb-3">
                    <div className="position-relative flex-shrink-0">
                      <UserAvatar name={profile?.full_name} avatarUrl={profile?.avatar_url} className="avatar-lg" />
                      <a
                        href="/profile"
                        aria-label="Change avatar"
                        className="position-absolute bottom-0 end-0 rounded-circle d-inline-flex align-items-center justify-content-center"
                        style={{ width: 26, height: 26, background: '#97f827', color: '#08172b', border: '2px solid var(--ayuob-card)', fontSize: '0.72rem' }}
                      >
                        <i className="bi bi-camera-fill" />
                      </a>
                    </div>
                    <div className="min-w-0">
                      <div className="fw-bold" style={{ fontSize: '1rem' }}>{profile?.full_name || 'AYUOB OS Member'}</div>
                      <div className="small text-muted-ayuob text-truncate mb-2">{profile?.professional_identity || (profile?.is_owner ? 'Student & Developer' : 'Personal Workspace')}</div>
                      <div className="text-muted-ayuob d-flex flex-column gap-1" style={{ fontSize: '0.74rem' }}>
                        <span className="text-truncate"><i className="bi bi-envelope me-2" />{profile?.email ?? '—'}</span>
                        <span className="text-truncate"><i className="bi bi-geo-alt me-2" />{profile?.location || (profile?.is_owner ? 'Baidoa, Somalia' : 'Not set')}</span>
                        <span><i className="bi bi-calendar3 me-2" />Joined: {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="row g-2 mt-auto pt-3 border-top border-ayuob small">
                    <div className="col-5">
                      <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>Workspace</div>
                      <div className="fw-semibold text-truncate">{profile?.company || (profile?.is_owner ? 'JSOM TECH' : 'Personal')}</div>
                    </div>
                    <div className="col-7">
                      <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>Institution</div>
                      <div className="fw-semibold text-truncate">{profile?.academic_institution || (profile?.is_owner ? 'Zamzam University' : '—')}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-sliders text-primary" />
                      Preferences
                    </h3>
                  </div>

                  <div className="d-flex flex-column gap-3">
                    <div>
                      <label className="form-label small fw-semibold mb-1" htmlFor="set-lang">
                        <i className="bi bi-globe me-2 text-muted-ayuob" />Language
                      </label>
                      <select
                        id="set-lang"
                        className="form-select form-select-sm rounded-3"
                        value={language}
                        onChange={(e) => chooseLanguage(e.target.value as Language)}
                      >
                        <option value="en">English</option>
                        <option value="so" disabled>Somali (coming soon)</option>
                      </select>
                    </div>

                    <div>
                      <label className="form-label small fw-semibold mb-1" htmlFor="set-tz">
                        <i className="bi bi-clock me-2 text-muted-ayuob" />Timezone
                      </label>
                      <select
                        id="set-tz"
                        className="form-select form-select-sm rounded-3"
                        value={timezone}
                        onChange={(e) => { setTimezone(e.target.value); void update({ timezone: e.target.value }); }}
                      >
                        {timezones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="form-label small fw-semibold mb-1" htmlFor="set-goal">
                        <i className="bi bi-stopwatch me-2 text-muted-ayuob" />Daily Focus Goal (minutes)
                      </label>
                      <div className="input-group input-group-sm">
                        <input
                          id="set-goal"
                          type="number"
                          min={15}
                          max={720}
                          className="form-control rounded-start-3"
                          value={dailyGoal}
                          onChange={(e) => setDailyGoal(Number(e.target.value))}
                        />
                        <button
                          type="button"
                          className="btn btn-primary-ayuob rounded-end-3"
                          disabled={busy}
                          onClick={() => void update({ daily_goal_minutes: Math.max(15, dailyGoal) }, 'Daily focus goal saved')}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-palette-fill text-primary" />
                      Appearance
                    </h3>
                  </div>

                  <div className="small fw-semibold mb-2">Theme</div>
                  <div className="row g-2 mb-3">
                    {([
                      ['dark', 'Dark', 'bi-moon-stars-fill', true],
                      ['light', 'Light', 'bi-sun-fill', false],
                      ['system', 'System', 'bi-display', false],
                    ] as [ThemeMode, string, string, boolean][]).map(([m, label, icon, isDarkCard]) => (
                      <div className="col-4" key={m}>
                        <button
                          type="button"
                          className={`theme-option-card ${isDarkCard ? 'theme-option-dark' : ''} ${theme === m ? 'active' : ''}`}
                          onClick={() => chooseTheme(m)}
                        >
                          {theme === m && (
                            <i className="bi bi-check-circle-fill position-absolute top-0 end-0 m-1" style={{ color: '#84e61f', fontSize: '0.85rem' }} />
                          )}
                          <i className={`bi ${icon} fs-4 d-block mb-1 ${m === 'light' ? 'text-warning' : ''}`} />
                          <span className="small fw-semibold">{label}</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="small fw-semibold mb-2">Accent Color</div>
                  <div className="d-flex align-items-center gap-2 mb-3">
                    {accentOptions.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Accent ${hex}`}
                        className={`accent-swatch ${accent === hex ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() => chooseAccent(hex)}
                      />
                    ))}
                  </div>

                  <div className="small fw-semibold mb-2">Layout Density</div>
                  <div className="row g-2">
                    {(['compact', 'comfortable', 'spacious'] as const).map((d) => (
                      <div className="col-4" key={d}>
                        <button
                          type="button"
                          className={`btn btn-sm w-100 rounded-3 text-capitalize fw-semibold ${density === d ? 'border-success bg-success-subtle text-success-emphasis' : 'btn-outline-secondary'}`}
                          onClick={() => chooseDensity(d)}
                        >
                          {d}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Super Admin: Business Logo & Login Page Background Customization */}
            {profile?.is_owner === true && (
              <div className="row g-3 mb-3 align-items-stretch">
                <div className="col-12 col-xl-6">
                  <div className="dash-card h-100">
                    <div className="dash-card-head">
                      <div>
                        <h3 className="dash-card-title mb-0">
                          <i className="bi bi-building-fill text-primary" />
                          Business Logo
                        </h3>
                        <div className="small text-muted-ayuob mt-1">
                          Upload or link your company logo shown in the Business workspace and sidebar.
                        </div>
                      </div>
                      <span className="badge rounded-pill" style={{ background: '#e6fbcc', color: '#14532d', fontSize: '0.7rem' }}>
                        JSOM TECH
                      </span>
                    </div>
                    <BusinessLogoManager
                      brandName="JSOM TECH"
                      compact
                      onUpdated={(saved) => settings.setData(saved)}
                    />
                  </div>
                </div>
                <div className="col-12 col-xl-6">
                  <div className="dash-card h-100">
                    <div className="dash-card-head">
                      <div>
                        <h3 className="dash-card-title mb-0">
                          <i className="bi bi-image-fill text-primary" />
                          Login Page Background
                        </h3>
                        <div className="small text-muted-ayuob mt-1">
                          Customize the full-screen wallpaper shown on <code>/login</code>. Stored in Supabase Storage &amp; Postgres.
                        </div>
                      </div>
                      <span className="badge rounded-pill" style={{ background: '#e6fbcc', color: '#14532d', fontSize: '0.7rem' }}>
                        Super Admin
                      </span>
                    </div>
                    <LoginBackgroundManager compact />
                  </div>
                </div>
              </div>
            )}

            {/* Mobile & Desktop App Install (PWA) */}
            <div className="row g-3 mb-3">
              <div className="col-12">
                <div className="dash-card d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-3 min-w-0">
                    <img src="/icons/icon-192.png" alt="AYUOB OS App Icon" width={52} height={52} className="rounded-4 flex-shrink-0 shadow-sm" />
                    <div className="min-w-0">
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <h3 className="dash-card-title mb-0">AYUOB OS Mobile &amp; Desktop App (PWA)</h3>
                        <span
                          className="badge rounded-pill"
                          style={installed
                            ? { background: '#dcfce7', color: '#166534', fontSize: '0.68rem' }
                            : { background: 'rgba(37,99,235,0.12)', color: '#1d4ed8', fontSize: '0.68rem' }}
                        >
                          {installed ? 'Installed ✓' : 'Installable PWA'}
                        </span>
                      </div>
                      <p className="small text-muted-ayuob mb-0 mt-1">
                        {installed
                          ? 'AYUOB OS is running in standalone app mode on this device.'
                          : isIos
                            ? 'On iPhone / iPad Safari: tap the Share button → Add to Home Screen for full-screen mobile access.'
                            : 'Install AYUOB OS directly on your phone or computer for instant full-screen launch and offline support.'}
                      </p>
                    </div>
                  </div>
                  <div className="d-flex gap-2 flex-shrink-0">
                    {installed ? (
                      <span className="btn btn-sm btn-outline-success rounded-pill px-3 disabled">
                        <i className="bi bi-check-circle-fill me-1" />App Installed
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-accent btn-sm rounded-pill px-4 fw-semibold"
                        onClick={async () => {
                          const outcome = await promptInstall();
                          if (outcome === 'ios') {
                            toast.info('Add to Home Screen', 'Tap Safari Share → Add to Home Screen.');
                          } else if (outcome === 'unavailable') {
                            toast.info('Install via browser menu', 'Open your browser menu (⋮) and choose "Install app" or "Add to Home Screen".');
                          } else if (outcome === 'accepted') {
                            toast.success('AYUOB OS installed!');
                          }
                        }}
                      >
                        <i className="bi bi-download me-1" />
                        {canInstall ? 'Install App' : 'How to Install'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: Security + Integrations */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-6">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-shield-fill-check text-primary" />
                      Security
                    </h3>
                  </div>

                  <div className="row g-3 align-items-center">
                    <div className="col-12 col-md-4 text-center">
                      <div
                        className="rounded-circle d-inline-flex align-items-center justify-content-center mb-2 position-relative"
                        style={{ width: 78, height: 78, background: 'rgba(37, 99, 235, 0.1)', color: '#0c2444', fontSize: '2.2rem' }}
                      >
                        <i className="bi bi-shield-lock-fill" />
                        <i className="bi bi-check-circle-fill position-absolute bottom-0 end-0" style={{ color: '#84e61f', fontSize: '1.25rem' }} />
                      </div>
                      <div className="fw-bold small">Your account is secure</div>
                      <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>JWT + Supabase RLS active</div>
                    </div>

                    <div className="col-12 col-md-8">
                      <div className="d-flex flex-column gap-2">
                        <div className="d-flex align-items-center justify-content-between py-2 border-bottom border-ayuob">
                          <div>
                            <div className="fw-semibold small">Change Password</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>Update your password regularly</div>
                          </div>
                          <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-3" onClick={() => setPasswordOpen(true)}>
                            Change →
                          </button>
                        </div>

                        <div className="d-flex align-items-center justify-content-between py-2 border-bottom border-ayuob">
                          <div>
                            <div className="fw-semibold small">Row Level Security</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>Enforced on all user-owned tables</div>
                          </div>
                          <span className="badge rounded-pill bg-success-subtle text-success fw-semibold">Enabled</span>
                        </div>

                        <div className="d-flex align-items-center justify-content-between py-2">
                          <div>
                            <div className="fw-semibold small">Full Data Backup (JSON)</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>Download all AYUOB OS records</div>
                          </div>
                          <button type="button" className="btn btn-sm btn-outline-secondary rounded-pill px-3" disabled={exporting} onClick={() => void exportData()}>
                            {exporting ? 'Exporting…' : 'Export →'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-xl-6">
                <div className="dash-card">
                  <div className="dash-card-head mb-2">
                    <div>
                      <h3 className="dash-card-title">
                        <i className="bi bi-puzzle-fill text-primary" />
                        Integrations
                      </h3>
                      <div className="text-muted-ayuob small">Connect your favorite tools and workspace modules.</div>
                    </div>
                  </div>

                  <div className="row g-2 mt-1">
                    {profile?.is_owner && (
                      <div className="col-6 col-sm-3">
                        <button
                          type="button"
                          className="integration-tile w-100"
                          onClick={() => void update({ github_enabled: !githubEnabled }, `GitHub ${!githubEnabled ? 'enabled' : 'disabled'}`)}
                        >
                          <i className="bi bi-github fs-4" />
                          <span className="fw-bold small">GitHub</span>
                          <span className="small" style={{ color: githubEnabled ? '#16a34a' : 'var(--ayuob-muted)', fontSize: '0.68rem' }}>
                            {githubEnabled ? '● Connected' : 'Connect'}
                          </span>
                        </button>
                      </div>
                    )}
                    <div className="col-6 col-sm-3">
                      <div className="integration-tile">
                        <i className="bi bi-cloud-check-fill fs-4 text-success" />
                        <span className="fw-bold small">Cloud Sync</span>
                        <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Active</span>
                      </div>
                    </div>
                    {profile?.is_owner && (
                      <div className="col-6 col-sm-3">
                        <button
                          type="button"
                          className="integration-tile w-100"
                          onClick={() => void update({ financial_modules_enabled: !financeEnabled }, `Private finance ${!financeEnabled ? 'enabled' : 'hidden'}`)}
                        >
                          <i className="bi bi-cash-coin fs-4 text-warning" />
                          <span className="fw-bold small">Finance</span>
                          <span className="small" style={{ color: financeEnabled ? '#16a34a' : 'var(--ayuob-muted)', fontSize: '0.68rem' }}>
                            {financeEnabled ? '● Enabled' : 'Private'}
                          </span>
                        </button>
                      </div>
                    )}
                    {profile?.is_owner && (
                      <div className="col-6 col-sm-3">
                        <div className="integration-tile">
                          <i className="bi bi-triangle-fill fs-4" />
                          <span className="fw-bold small">Vercel</span>
                          <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Connected</span>
                        </div>
                      </div>
                    )}
                    <div className="col-6 col-sm-3">
                      <a href="/reports" className="integration-tile text-decoration-none text-reset">
                        <i className="bi bi-file-earmark-pdf-fill fs-4 text-danger" />
                        <span className="fw-bold small">Reports</span>
                        <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Active</span>
                      </a>
                    </div>
                    <div className="col-6 col-sm-3">
                      <a href="/calendar" className="integration-tile text-decoration-none text-reset">
                        <i className="bi bi-calendar3 fs-4 text-primary" />
                        <span className="fw-bold small">Calendar</span>
                        <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Active</span>
                      </a>
                    </div>
                    <div className="col-6 col-sm-3">
                      <a href="/focus" className="integration-tile text-decoration-none text-reset">
                        <i className="bi bi-stopwatch-fill fs-4 text-purple" />
                        <span className="fw-bold small">Pomodoro</span>
                        <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Active</span>
                      </a>
                    </div>
                    <div className="col-6 col-sm-3">
                      <a href="/notes" className="integration-tile text-decoration-none text-reset">
                        <i className="bi bi-markdown-fill fs-4 text-info" />
                        <span className="fw-bold small">Notes KB</span>
                        <span className="small text-success" style={{ fontSize: '0.68rem' }}>● Active</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 3: Notifications + System Information + Danger Zone */}
            <div className="row g-3 align-items-stretch">
              <div className="col-12 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head mb-2">
                    <div>
                      <h3 className="dash-card-title">
                        <i className="bi bi-bell-fill text-primary" />
                        Firebase Push &amp; Alerts
                      </h3>
                      <div className="text-muted-ayuob small">Choose which reminders push to your devices.</div>
                    </div>
                    <a href="/notifications" className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" style={{ fontSize: '0.72rem' }}>
                      Devices &amp; Test →
                    </a>
                  </div>
                  <div className="d-flex align-items-center gap-3 mt-3">
                    <span
                      className="rounded-4 d-none d-sm-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: 58, height: 58, background: 'rgba(37, 99, 235, 0.1)', color: '#0c2444', fontSize: '1.7rem' }}
                    >
                      <i className="bi bi-bell-fill" />
                    </span>
                    <div className="flex-grow-1 d-flex flex-column gap-2">
                      {Object.keys(defaultNotifPrefs).map((key) => {
                        const value = prefs[key] !== false;
                        return (
                          <div className="d-flex align-items-center justify-content-between gap-2" key={key}>
                            <label className="small fw-semibold mb-0" htmlFor={`pref-${key}`}>
                              {notifPrefLabels[key] || key.replace(/_/g, ' ')}
                            </label>
                            <div className="form-check form-switch m-0">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                id={`pref-${key}`}
                                checked={value}
                                onChange={(e) => {
                                  const next = { ...prefs, [key]: e.target.checked };
                                  setPrefs(next);
                                  void update({ notification_preferences: next });
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-7 col-xl-5">
                <div className="dash-card">
                  <div className="dash-card-head mb-2">
                    <h3 className="dash-card-title">
                      <i className="bi bi-info-circle-fill text-primary" />
                      System Information
                    </h3>
                  </div>
                  <div className="row g-3 align-items-center">
                    <div className="col-sm-6 small">
                      <div className="d-flex justify-content-between py-1 border-bottom border-ayuob">
                        <span className="text-muted-ayuob">AYUOB OS Version</span>
                        <strong>v1.0.0</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1 border-bottom border-ayuob">
                        <span className="text-muted-ayuob">Database</span>
                        <strong>Supabase</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1 border-bottom border-ayuob">
                        <span className="text-muted-ayuob">Access Level</span>
                        <strong>{profile?.is_owner ? 'Super Admin' : 'Member'}</strong>
                      </div>
                      <div className="d-flex justify-content-between py-1">
                        <span className="text-muted-ayuob">Environment</span>
                        <strong>Production</strong>
                      </div>
                    </div>
                    <div className="col-sm-6">
                      <div
                        className="rounded-4 p-3 text-center"
                        style={{ background: 'linear-gradient(135deg, #e7fcd2 0%, #c1ff72 100%)', color: '#08172b' }}
                      >
                        <i className="bi bi-rocket-takeoff-fill fs-2 d-block mb-1" />
                        <div className="fw-bold">AYUOB OS</div>
                        <div style={{ fontSize: '0.72rem', opacity: 0.8 }}>Build. Track. Grow.</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-5 col-xl-3">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head mb-2">
                    <h3 className="dash-card-title text-danger">
                      <i className="bi bi-exclamation-triangle-fill" />
                      Danger Zone
                    </h3>
                  </div>
                  <p className="text-muted-ayuob small mb-3">
                    These actions are permanent and cannot be undone.
                  </p>
                  <div className="d-flex flex-column gap-2 mt-auto">
                    <button type="button" className="btn btn-outline-danger btn-sm rounded-3 fw-semibold" onClick={() => setDeleteOpen(true)}>
                      <i className="bi bi-trash3 me-1" />Delete Account
                    </button>
                    <button type="button" className="btn btn-outline-secondary btn-sm rounded-3 fw-semibold" onClick={() => void signOut()}>
                      <i className="bi bi-power me-1" />Sign Out Everywhere
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Change Password Modal */}
        <Modal open={passwordOpen} onClose={() => { setPasswordOpen(false); setPasswordError(null); }} title="Change Password">
          <form onSubmit={changePassword}>
            {passwordError && <div className="alert alert-danger py-2 px-3 small">{passwordError}</div>}
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="new-password">New password (min 8 characters)</label>
              <div className="input-group">
                <input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="form-control"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary border-ayuob"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="confirm-password">Confirm new password</label>
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className="form-control"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setPasswordOpen(false); setPasswordError(null); }}>Cancel</button>
              <button type="submit" className="btn btn-primary-ayuob btn-sm" disabled={busy}>
                {busy ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Delete Account Modal */}
        <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Account">
          <div className="alert alert-danger small">
            This permanently deletes your authentication account and all user-owned records. This cannot be undone.
          </div>
          <p className="small text-muted-ayuob">Type <strong>DELETE</strong> to confirm.</p>
          <input
            className="form-control form-control-sm mb-3"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            aria-label="Type DELETE to confirm"
          />
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setDeleteOpen(false)}>Cancel</button>
            <ConfirmDialog
              title="Delete your account?"
              message="All projects, tasks, notes, goals and other records will be permanently removed."
              danger
              confirmLabel="Delete my account"
              onConfirm={async () => { await api.del('/api/profile/account'); await signOut(); }}
              trigger={(open) => (
                <button type="button" className="btn btn-danger btn-sm" disabled={deleteConfirm !== 'DELETE'} onClick={open}>
                  Delete Account
                </button>
              )}
            />
          </div>
        </Modal>
    </AppShell>
  );
}
