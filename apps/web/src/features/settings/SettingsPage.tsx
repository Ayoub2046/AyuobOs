import { useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiData } from '../../hooks/useApi';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import { applyTheme, type ThemeMode } from '../../hooks/useTheme';
import { getLanguage, setLanguage, type Language } from '../../services/i18n';
import type { UserSettings } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

type Section = 'profile' | 'account' | 'password' | 'appearance' | 'language' | 'notifications' | 'security' | 'export' | 'deletion';
const sections: { key: Section; label: string; icon: string }[] = [
  { key: 'profile', label: 'Profile', icon: 'bi-person' }, { key: 'account', label: 'Account', icon: 'bi-person-badge' },
  { key: 'password', label: 'Password', icon: 'bi-lock' }, { key: 'appearance', label: 'Appearance', icon: 'bi-palette' },
  { key: 'language', label: 'Language', icon: 'bi-translate' }, { key: 'notifications', label: 'Notifications', icon: 'bi-bell' },
  { key: 'security', label: 'Security', icon: 'bi-shield-lock' }, { key: 'export', label: 'Data export', icon: 'bi-download' },
  { key: 'deletion', label: 'Account deletion', icon: 'bi-trash' },
];

export default function SettingsPage() {
  const [section, setSection] = useState<Section>('appearance');
  const settings = useApiData<UserSettings>('/api/profile/settings');
  const { profile, signOut } = useAuth();
  const toast = useToast();
  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [language, setLanguageState] = useState<Language>('en');
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [exporting, setExporting] = useState(false);

  const currentPrefs = settings.data?.notification_preferences ?? prefs;

  useEffect(() => {
    try {
      const stored = localStorage.getItem('ayuob.theme');
      if (stored === 'light' || stored === 'dark') setThemeState(stored);
    } catch { /* ignore */ }
    setLanguageState(getLanguage());
  }, []);

  async function update(values: Record<string, unknown>, message = 'Settings saved') {
    try { setBusy(true); await api.patch('/api/profile/settings', values); await settings.reload(); toast.success(message); }
    catch (err) { toast.error('Could not save settings', err instanceof Error ? err.message : undefined); }
    finally { setBusy(false); }
  }

  function chooseTheme(mode: ThemeMode) {
    setThemeState(mode); applyTheme(mode); void update({ theme: mode });
  }
  function chooseLanguage(lang: Language) {
    setLanguageState(lang); setLanguage(lang); void update({ language: lang });
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmPassword) { toast.error('Passwords must match and be at least 8 characters'); return; }
    try {
      setBusy(true);
      const supabase = getSupabase();
      if (!supabase) throw new Error('Supabase is not configured');
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword(''); setConfirmPassword(''); toast.success('Password changed');
    } catch (err) { toast.error('Could not change password', err instanceof Error ? err.message : undefined); }
    finally { setBusy(false); }
  }

  async function exportData() {
    try {
      setExporting(true);
      const endpoints: [string, string][] = [
        ['profile', '/api/profile/me'], ['settings', '/api/profile/settings'], ['projects', '/api/projects?page_size=500'],
        ['tasks', '/api/tasks?page_size=500'], ['goals', '/api/goals?page_size=500'], ['notes', '/api/notes?page_size=500'],
        ['calendar', '/api/calendar?page_size=500'], ['learning_sessions', '/api/learning/sessions?page_size=500'],
        ['learning_courses', '/api/learning/courses?page_size=500'], ['skills', '/api/learning/skills?page_size=500'],
        ['research_projects', '/api/research/projects?page_size=500'], ['research_papers', '/api/research/papers?page_size=500'],
        ['clients', '/api/business/clients?page_size=500'], ['business_transactions', '/api/business/transactions?page_size=500'],
        ['focus', '/api/focus?page_size=500'], ['achievements', '/api/achievements?page_size=500'],
        ['notifications', '/api/notifications?page_size=500'],
      ];
      const payload: Record<string, unknown> = { exported_at: new Date().toISOString(), product: 'AYUOB OS' };
      await Promise.all(endpoints.map(async ([key, path]) => { payload[key] = await api.get(path).catch(() => null); }));
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `ayuob-data-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
      toast.success('Data exported', 'JSON file downloaded');
    } catch (err) { toast.error('Could not export data', err instanceof Error ? err.message : undefined); }
    finally { setExporting(false); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="Settings" subtitle="Personalize and secure your workspace" breadcrumbs={['Settings']}>
        <div className="row g-3">
          <div className="col-lg-3"><div className="card-ayuob p-2"><div className="list-group list-group-flush">
            {sections.map((s) => <button key={s.key} className={`list-group-item list-group-item-action border-0 small ${section === s.key ? 'active' : ''}`} onClick={() => setSection(s.key)}><i className={`bi ${s.icon} me-2`} />{s.label}</button>)}
          </div></div></div>
          <div className="col-lg-9"><div className="card-ayuob p-4">
            {settings.loading ? <LoadingSkeleton rows={6} /> : section === 'profile' ? (
              <><h5 className="mb-3">Profile</h5><p className="small text-muted-ayuob">Your name, identity, company, institution, interests and vision are editable on the profile page.</p><a className="btn btn-primary-ayuob btn-sm" href="/profile">Edit profile →</a></>
            ) : section === 'account' ? (
              <><h5 className="mb-3">Account</h5>
                <div className="row small"><div className="col-4 text-muted-ayuob">Email</div><div className="col-8">{profile?.email ?? '—'}</div>
                  <div className="col-4 text-muted-ayuob">Account ID</div><div className="col-8"><code>{profile?.user_id ?? '—'}</code></div>
                  <div className="col-4 text-muted-ayuob">Access level</div><div className="col-8">Owner</div>
                  <div className="col-4 text-muted-ayuob">Member since</div><div className="col-8">{profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : '—'}</div></div>
                <button className="btn btn-outline-secondary btn-sm mt-4" onClick={() => void signOut()}>Log out of this device</button>
              </>
            ) : section === 'password' ? (
              <><h5 className="mb-3">Change password</h5><form onSubmit={changePassword} className="col-md-6">
                <div className="mb-3"><label className="form-label small fw-semibold" htmlFor="new-password">New password</label><input id="new-password" type="password" className="form-control" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
                <div className="mb-3"><label className="form-label small fw-semibold" htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" className="form-control" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
                <button className="btn btn-primary-ayuob btn-sm" disabled={busy}>Update password</button>
              </form></>
            ) : section === 'appearance' ? (
              <><h5 className="mb-3">Appearance</h5><p className="small text-muted-ayuob">Choose how AYUOB OS looks on this device.</p>
                <div className="d-flex gap-2 flex-wrap">{(['light', 'dark', 'system'] as ThemeMode[]).map((m) => <button key={m} className={`btn ${theme === m ? 'btn-primary-ayuob' : 'btn-outline-secondary'} text-capitalize`} onClick={() => chooseTheme(m)}><i className={`bi ${m === 'light' ? 'bi-sun' : m === 'dark' ? 'bi-moon-stars' : 'bi-circle-half'} me-1`} />{m}</button>)}</div>
              </>
            ) : section === 'language' ? (
              <><h5 className="mb-3">Language</h5><div className="d-flex gap-2"><button className={`btn ${language === 'en' ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`} onClick={() => chooseLanguage('en')}>English</button><button className="btn btn-outline-secondary" disabled title="Somali localization is prepared but not yet available">Somali (coming soon)</button></div><p className="small text-muted-ayuob mt-3 mb-0">The translation scaffold is in place; Somali can be added by extending the i18n dictionary.</p></>
            ) : section === 'notifications' ? (
              <><h5 className="mb-3">Notification preferences</h5>
                {Object.entries(currentPrefs).map(([key, value]) => (
                  <div className="form-check form-switch mb-2" key={key}><input className="form-check-input" type="checkbox" id={`pref-${key}`} checked={value} onChange={(e) => { const next = { ...currentPrefs, [key]: e.target.checked }; setPrefs(next); void update({ notification_preferences: next }); }} /><label className="form-check-label small text-capitalize" htmlFor={`pref-${key}`}>{key.replace(/_/g, ' ')}</label></div>
                ))}
                <p className="small text-muted-ayuob mt-3 mb-0">Use “Sync reminders” on the Notifications page to generate alerts from real overdue tasks and deadlines.</p>
              </>
            ) : section === 'security' ? (
              <><h5 className="mb-3">Security</h5><div className="small">
                <div className="d-flex justify-content-between border-bottom border-ayuob py-2"><span>Session verification</span><span className="text-success"><i className="bi bi-check-circle me-1" />Supabase JWT on every API request</span></div>
                <div className="d-flex justify-content-between border-bottom border-ayuob py-2"><span>Row Level Security</span><span className="text-success"><i className="bi bi-check-circle me-1" />Enabled on all user tables</span></div>
                <div className="d-flex justify-content-between border-bottom border-ayuob py-2"><span>Public registration</span><span>Disabled</span></div>
                <div className="d-flex justify-content-between py-2"><span>Service-role key</span><span>Server only</span></div>
              </div><a className="btn btn-outline-secondary btn-sm mt-3" href="/settings" onClick={(e) => { e.preventDefault(); setSection('password'); }}>Change password</a></>
            ) : section === 'export' ? (
              <><h5 className="mb-3">Data export</h5><p className="small text-muted-ayuob">Download all of your own records as a JSON file. Reports also support CSV and PDF exports.</p>
                <button className="btn btn-primary-ayuob btn-sm" onClick={() => void exportData()} disabled={exporting}><i className="bi bi-download me-1" />{exporting ? 'Preparing…' : 'Download my data'}</button>
                <div className="mt-3 d-flex gap-2"><a className="btn btn-outline-secondary btn-sm" href="/reports">CSV / PDF reports</a></div></>
            ) : (
              <><h5 className="mb-3 text-danger">Delete account</h5>
                <div className="alert alert-danger small">This permanently deletes your authentication account and all user-owned records. This cannot be undone.</div>
                <p className="small text-muted-ayuob">Type <strong>DELETE</strong> to confirm.</p>
                <input className="form-control form-control-sm mb-3 col-md-4" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} aria-label="Type DELETE to confirm" />
                <ConfirmDialog title="Delete your account?" message="All projects, tasks, notes, goals and other records will be permanently removed." danger confirmLabel="Delete my account" onConfirm={async () => { await api.del('/api/profile/account'); await signOut(); }} trigger={(open) => <button className="btn btn-danger btn-sm" disabled={deleteConfirm !== 'DELETE'} onClick={open}>Delete account</button>} />
              </>
            )}
          </div></div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
