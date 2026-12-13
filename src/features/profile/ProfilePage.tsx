import { useEffect, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { getSupabase } from '../../services/supabase';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import type { LearningTrack } from '../../types';
import { LEARNING_TRACK_OPTIONS, resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE } from '../learning/trackWorkspaceConfig';

interface FormState {
  full_name: string;
  professional_identity: string;
  company: string;
  academic_institution: string;
  interests: string;
  programming_languages: string;
  long_term_vision: string;
  daily_available_minutes: number;
  avatar_url: string;
  phone: string;
  location: string;
  bio: string;
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfilePageContent />
    </ProtectedRoute>
  );
}

function ProfilePageContent() {
  const { profile, settings, refreshProfile, updateSettings } = useAuth();
  const activeTrack = resolveLearningTrack(profile, settings);
  const trackWs = TRACK_WORKSPACE[activeTrack];
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const toast = useToast();

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 8) { setPwdError('Password must be at least 8 characters.'); return; }
    if (newPwd !== confirmPwd) { setPwdError('Passwords do not match.'); return; }
    try {
      setPwdBusy(true);
      await api.post('/api/profile/password', { new_password: newPwd });
      setNewPwd('');
      setConfirmPwd('');
      setShowPwd(false);
      setPwdOpen(false);
      toast.success('Password updated successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update password';
      setPwdError(msg);
      toast.error('Could not update password', msg);
    } finally {
      setPwdBusy(false);
    }
  }

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name,
        professional_identity: profile.professional_identity,
        company: profile.company,
        academic_institution: profile.academic_institution,
        interests: (profile.interests ?? []).join('\n'),
        programming_languages: (profile.programming_languages ?? []).join('\n'),
        long_term_vision: profile.long_term_vision,
        daily_available_minutes: profile.daily_available_minutes,
        avatar_url: profile.avatar_url ?? '',
        phone: profile.phone ?? '',
        location: profile.location ?? '',
        bio: profile.bio ?? '',
      });
    }
  }, [profile]);

  useEffect(() => {
    const url = profile?.avatar_url;
    if (!url) { setAvatarSrc(null); return; }
    if (url.startsWith('http')) { setAvatarSrc(url); return; }
    void api.get<{ signedUrl: string }>('/api/profile/avatar-url', { path: url })
      .then((r) => setAvatarSrc(r.signedUrl))
      .catch(() => setAvatarSrc(null));
  }, [profile?.avatar_url]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form?.full_name.trim()) { setError('Name is required.'); return; }
    try {
      setBusy(true);
      await api.patch('/api/profile/me', {
        ...form,
        interests: form.interests.split('\n').map((s) => s.trim()).filter(Boolean),
        programming_languages: form.programming_languages.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      toast.success('Profile updated');
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setBusy(false);
    }
  }

  async function uploadAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('File too large', 'Maximum upload size is 5 MB'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/avif'].includes(file.type)) {
      toast.error('Unsupported file type', 'Please select a JPG, PNG, WebP, AVIF, or SVG image.');
      return;
    }
    try {
      setUploading(true);
      const upload = await api.post<{ path: string; signedUrl?: string; signedUploadUrl?: string; token?: string }>('/api/profile/avatar-url', {});
      const supabase = getSupabase();

      if (supabase && upload.token) {
        const { error: uploadErr } = await supabase.storage
          .from('ayuob-files')
          .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
        if (uploadErr) throw uploadErr;
      } else {
        const targetUrl = upload.signedUrl || upload.signedUploadUrl;
        if (!targetUrl) throw new Error('Server did not return a signed upload URL');
        const response = await fetch(targetUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(detail || `Upload failed (${response.status})`);
        }
      }

      await api.patch('/api/profile/me', { avatar_url: upload.path });
      await refreshProfile();
      toast.success('Profile picture updated');
    } catch (err) {
      toast.error('Could not upload picture', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  }

  const initials = (profile?.full_name ?? 'AO').split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();

  return (
    <AppShell title="Profile" subtitle="Your identity, interests and long-term vision" breadcrumbs={['Profile']} hideHeader>
        <nav aria-label="Breadcrumb" className="subpage-crumb">
          <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <a href="/settings">Settings</a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <span className="fw-semibold text-reset">Profile</span>
        </nav>

        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-dark" aria-hidden="true">
              <i className="bi bi-person-badge-fill" />
            </span>
            <div>
              <h1 className="page-title fw-bold">My Profile</h1>
              <p className="page-subtitle mb-0">Manage your personal identity, academic profile, skills and long-term vision.</p>
            </div>
          </div>
          <a href="/settings" className="btn btn-outline-secondary btn-sm rounded-3 px-3 py-2 fw-semibold">
            <i className="bi bi-gear me-1" />Back to Settings
          </a>
        </div>

        {!profile || !form ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <div className="row g-3">
            <div className="col-lg-4">
              <div className="dash-card text-center">
                <div className="position-relative d-inline-block mb-3">
                  <div className="avatar-ring">
                    {avatarSrc
                      ? <img src={avatarSrc} alt="Profile" className="rounded-circle object-fit-cover" style={{ width: 108, height: 108, border: '3px solid var(--ayuob-card)' }} />
                      : <div className="avatar" style={{ width: 108, height: 108, fontSize: '2rem' }}>{initials}</div>}
                  </div>
                  <label
                    htmlFor="avatar-file"
                    className="position-absolute bottom-0 end-0 rounded-circle d-inline-flex align-items-center justify-content-center cursor-pointer"
                    style={{ width: 32, height: 32, background: '#97f827', color: '#08172b', border: '3px solid var(--ayuob-card)' }}
                    title="Change picture"
                  >
                    <i className={`bi ${uploading ? 'bi-hourglass-split' : 'bi-camera-fill'}`} />
                  </label>
                  <input id="avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml,image/avif" disabled={uploading} className="visually-hidden" onChange={(e) => void uploadAvatar(e)} />
                </div>

                <h5 className="fw-bold mb-1">{profile.full_name}</h5>
                <div className="small text-muted-ayuob">{profile.professional_identity || '—'}</div>
                <div className="mt-2">
                  <span className="badge rounded-pill fw-semibold" style={{ background: '#e6fbcc', color: '#14532d' }}>
                    {profile.company || (profile.is_owner ? 'JSOM TECH' : 'Personal Workspace')}
                  </span>
                </div>
                <div className="form-text mt-2">JPG, PNG, WebP or SVG · max 5 MB</div>

                <div className="border-top border-ayuob mt-4 pt-3 text-start small">
                  <div className="d-flex justify-content-between mb-2">
                    <span className="text-muted-ayuob">Email</span>
                    <span className="fw-medium">{profile.email ?? '—'}</span>
                  </div>
                  <div className="d-flex justify-content-between mb-2">
                    <span className="text-muted-ayuob">Location</span>
                    <span className="fw-medium">{profile.location || '—'}</span>
                  </div>
                  <div className="d-flex justify-content-between mb-2">
                    <span className="text-muted-ayuob">Institution</span>
                    <span className="text-end fw-medium">{profile.academic_institution || '—'}</span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted-ayuob">Role</span>
                    <span className="badge rounded-pill bg-success-subtle text-success-emphasis">{profile.is_owner ? 'Super Admin' : 'Member'}</span>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-top border-ayuob">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm w-100 rounded-3 fw-semibold"
                    onClick={() => { setPwdError(null); setPwdOpen(true); }}
                  >
                    <i className="bi bi-key-fill me-1" />Update Password
                  </button>
                </div>
              </div>
            </div>

            <div className="col-lg-8">
              <div className="dash-card">
                <div className="dash-card-head">
                  <h3 className="dash-card-title">
                    <i className="bi bi-pencil-square text-primary" />
                    Edit Profile Details
                  </h3>
                </div>
                <form onSubmit={save} noValidate>
                  {error && <div className="alert alert-danger small">{error}</div>}
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-name">Full name</label>
                      <input id="pf-name" className="form-control" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-identity">Professional identity</label>
                      <input id="pf-identity" className="form-control" value={form.professional_identity} onChange={(e) => setForm({ ...form, professional_identity: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-company">{trackWs.profileOrgLabel}</label>
                      <input id="pf-company" className="form-control" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-institution">Academic institution</label>
                      <input id="pf-institution" className="form-control" value={form.academic_institution} onChange={(e) => setForm({ ...form, academic_institution: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-interests">Interests <span className="fw-normal text-muted-ayuob">(one per line)</span></label>
                      <textarea id="pf-interests" className="form-control" rows={4} value={form.interests} onChange={(e) => setForm({ ...form, interests: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-langs">{trackWs.profileSkillsLabel} <span className="fw-normal text-muted-ayuob">(one per line)</span></label>
                      <textarea id="pf-langs" className="form-control" rows={4} value={form.programming_languages} onChange={(e) => setForm({ ...form, programming_languages: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-vision">Long-term vision</label>
                      <textarea id="pf-vision" className="form-control" rows={3} value={form.long_term_vision} onChange={(e) => setForm({ ...form, long_term_vision: e.target.value })} />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold" htmlFor="pf-time">Daily available time (minutes)</label>
                      <input id="pf-time" type="number" min={0} max={1440} className="form-control" value={form.daily_available_minutes} onChange={(e) => setForm({ ...form, daily_available_minutes: Number(e.target.value) })} />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold" htmlFor="pf-phone">Phone</label>
                      <input id="pf-phone" className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold" htmlFor="pf-location">Location</label>
                      <input id="pf-location" className="form-control" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold" htmlFor="pf-avatar">Avatar URL / path</label>
                      <input id="pf-avatar" className="form-control" value={form.avatar_url} onChange={(e) => setForm({ ...form, avatar_url: e.target.value })} />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold" htmlFor="pf-track">Learning Hub Study Track</label>
                      <select
                        id="pf-track"
                        className="form-select"
                        value={activeTrack}
                        onChange={(e) => {
                          const nextTrack = e.target.value as LearningTrack;
                          void updateSettings({ ui_preferences: { learning_track: nextTrack } })
                            .then(() => toast.success('Study track updated', 'Your Learning Hub is now tailored to your field.'))
                            .catch((err) => toast.error('Could not update study track', err instanceof Error ? err.message : undefined));
                        }}
                      >
                        {LEARNING_TRACK_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label} — {opt.desc}</option>
                        ))}
                      </select>
                      <div className="form-text">Customizes your Learning Hub, courses, study sessions &amp; skills for your field of study.</div>
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold" htmlFor="pf-bio">Bio</label>
                      <textarea id="pf-bio" className="form-control" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
                    </div>
                  </div>
                  <div className="d-flex justify-content-end mt-4">
                    <button type="submit" className="btn btn-accent rounded-3 px-4 fw-semibold" disabled={busy}>
                      {busy ? 'Saving…' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        <Modal open={pwdOpen} onClose={() => { setPwdOpen(false); setPwdError(null); }} title="Update Password">
          <form onSubmit={updatePassword}>
            {pwdError && <div className="alert alert-danger py-2 px-3 small">{pwdError}</div>}
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="pf-new-pwd">New password (min 8 characters)</label>
              <div className="input-group">
                <input
                  id="pf-new-pwd"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="form-control"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary border-ayuob"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                >
                  <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="pf-confirm-pwd">Confirm new password</label>
              <input
                id="pf-confirm-pwd"
                type={showPwd ? 'text' : 'password'}
                autoComplete="new-password"
                className="form-control"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setPwdOpen(false); setPwdError(null); }}>Cancel</button>
              <button type="submit" className="btn btn-accent btn-sm fw-semibold px-3" disabled={pwdBusy}>
                {pwdBusy ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </Modal>
    </AppShell>
  );
}
