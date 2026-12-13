import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import PastelStatCard from '../../components/ui/PastelStatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import Modal from '../../components/ui/Modal';
import UserAvatar from '../../components/ui/UserAvatar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import type { LearningTrack } from '../../types';
import { LEARNING_TRACK_OPTIONS } from '../learning/learningTracks';

interface ManagedUser {
  user_id: string;
  full_name: string;
  email: string;
  professional_identity: string;
  location: string | null;
  is_owner: boolean;
  active: boolean;
  learning_track?: LearningTrack;
  created_at: string;
  last_sign_in_at: string | null;
  tasks_count: number;
  projects_count: number;
}

function generatePassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

export default function UsersPage() {
  return (
    <ProtectedRoute ownerOnly>
      <UsersPageContent />
    </ProtectedRoute>
  );
}

function UsersPageContent() {
  const users = useApiList<ManagedUser>('/api/admin/users');
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleTitle, setRoleTitle] = useState('Personal Workspace');
  const [location, setLocation] = useState('');
  const [showPwd, setShowPwd] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string } | null>(null);
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  const metrics = useMemo(() => {
    const total = users.items.length;
    const owners = users.items.filter((u) => u.is_owner).length;
    const friends = total - owners;
    const activeFriends = users.items.filter((u) => !u.is_owner && u.active).length;
    return { total, owners, friends, activeFriends };
  }, [users.items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users.items;
    return users.items.filter((u) =>
      u.full_name.toLowerCase().includes(q)
      || u.email.toLowerCase().includes(q)
      || (u.professional_identity ?? '').toLowerCase().includes(q),
    );
  }, [users.items, search]);

  function openCreate() {
    setFullName('');
    setEmail('');
    setPassword(generatePassword(12));
    setRoleTitle('Personal Workspace');
    setLocation('');
    setFormError(null);
    setCreateOpen(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setFormError('Full name, valid email, and a password of at least 8 characters are required.');
      return;
    }
    try {
      setBusy(true);
      await api.post('/api/admin/users', {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        professional_identity: roleTitle.trim() || 'Personal Workspace',
        location: location.trim() || undefined,
      });
      setCreatedCreds({ name: fullName.trim(), email: email.trim().toLowerCase(), password });
      setCreateOpen(false);
      toast.success('Friend account created', `${fullName.trim()} now has their own isolated dashboard.`);
      await users.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create user');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || resetPwd.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    try {
      setBusy(true);
      await api.patch(`/api/admin/users/${resetTarget.user_id}`, { password: resetPwd });
      toast.success('Password updated', `New password saved for ${resetTarget.full_name}`);
      setCreatedCreds({ name: resetTarget.full_name, email: resetTarget.email, password: resetPwd });
      setResetTarget(null);
      setResetPwd('');
    } catch (err) {
      toast.error('Could not reset password', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(u: ManagedUser) {
    try {
      await api.patch(`/api/admin/users/${u.user_id}`, { active: !u.active });
      toast.success(u.active ? 'Account suspended' : 'Account reactivated', u.full_name);
      await users.reload();
    } catch (err) {
      toast.error('Could not update account', err instanceof Error ? err.message : undefined);
    }
  }

  async function deleteUser(u: ManagedUser) {
    try {
      await api.del(`/api/admin/users/${u.user_id}`);
      toast.success('Account deleted', `${u.full_name} and their isolated data were removed.`);
      await users.reload();
    } catch (err) {
      toast.error('Could not delete user', err instanceof Error ? err.message : undefined);
    }
  }

  function copyCredentials(creds: { name: string; email: string; password: string }) {
    const loginUrl = `${window.location.origin}/login`;
    const text = `AYUOB OS Login for ${creds.name}\nURL: ${loginUrl}\nEmail: ${creds.email}\nPassword: ${creds.password}`;
    void navigator.clipboard?.writeText(text).then(() => toast.success('Login details copied to clipboard'));
  }

  async function updateUserTrack(user: ManagedUser, track: LearningTrack) {
    try {
      const opt = LEARNING_TRACK_OPTIONS.find((t) => t.id === track);
      await api.patch(`/api/admin/users/${user.user_id}`, {
        learning_track: track,
        ...(opt && !user.is_owner ? { professional_identity: opt.defaultRole } : {}),
      });
      toast.success('Study track updated', `${user.full_name} → ${opt?.shortLabel ?? track}`);
      await users.reload();
    } catch (err) {
      toast.error('Could not update study track', err instanceof Error ? err.message : undefined);
    }
  }

  return (
    <AppShell title="Users & Friends" subtitle="Create isolated accounts for friends to manage their own daily tasks." breadcrumbs={['Users & Friends']} hideHeader>
        <nav aria-label="Breadcrumb" className="subpage-crumb">
          <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
          <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
          <span className="fw-semibold text-reset">Users &amp; Friends</span>
        </nav>

        {/* Header Row */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div className="d-flex align-items-center gap-3">
            <span className="subpage-icon subpage-icon-lime" aria-hidden="true">
              <i className="bi bi-people-fill" />
            </span>
            <div>
              <h1 className="page-title fw-bold">Users &amp; Friends</h1>
              <p className="page-subtitle mb-0">
                Create private accounts for your friends — each user manages their own dashboard with zero data mixing.
              </p>
            </div>
          </div>

          <a
            href="/users/new"
            className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-2 fw-semibold text-decoration-none"
          >
            <i className="bi bi-person-plus-fill" />
            <span>Create Friend Account</span>
          </a>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard variant="blue" icon="bi-people-fill" value={users.loading ? '…' : metrics.total} label="Total Accounts" badge="Managed" />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard variant="green" icon="bi-person-check-fill" value={users.loading ? '…' : metrics.activeFriends} label="Active Friends" badge={`${metrics.friends} total`} />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard variant="purple" icon="bi-shield-lock-fill" value={users.loading ? '…' : metrics.owners} label="Super Admins" badge="Owner" />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard variant="amber" icon="bi-lock-fill" value="100%" label="Data Isolation" badge="RLS + user_id" />
          </div>
        </div>

        {/* Data Isolation Notice */}
        <div
          className="rounded-4 p-3 mb-3 d-flex align-items-start gap-3"
          style={{ background: 'rgba(132, 230, 31, 0.13)', border: '1px solid rgba(34, 197, 94, 0.25)' }}
        >
          <i className="bi bi-shield-fill-check text-success fs-4 flex-shrink-0" />
          <div className="small">
            <strong>Strict Per-User Isolation:</strong> Every friend account signs in with their own credentials and only sees their own tasks, projects, calendar, goals, notes, learning, focus timer, and analytics. Their personal records are strictly separated by <code>user_id</code> and Supabase Row Level Security — they never mix with your Super Admin workspace.
          </div>
        </div>

        <ErrorBanner error={users.error} onRetry={() => void users.reload()} />

        {/* Accounts Table */}
        <div className="dash-card">
          <div className="dash-card-head">
            <h3 className="dash-card-title">
              <i className="bi bi-person-lines-fill text-primary" />
              Workspace Accounts ({visible.length})
            </h3>
            <div className="input-group input-group-sm" style={{ maxWidth: 280 }}>
              <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob"><i className="bi bi-search" /></span>
              <input
                type="search"
                className="form-control border-start-0"
                placeholder="Search accounts…"
                aria-label="Search accounts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {users.loading ? (
            <LoadingSkeleton rows={5} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon="bi-people"
              title="No matching accounts"
              message="Create a friend account so they can manage their daily life tasks in their own private dashboard."
              action={<button type="button" className="btn btn-accent btn-sm" onClick={openCreate}>Create Friend Account</button>}
            />
          ) : (
            <div className="table-responsive">
              <table className="table table-ayuob table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Study Track</th>
                    <th>Status</th>
                    <th>Private Space</th>
                    <th>Last Sign-In</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((u) => (
                    <tr key={u.user_id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <UserAvatar name={u.full_name} className="avatar" />
                          <div className="min-w-0">
                            <div className="fw-semibold small text-truncate">{u.full_name}</div>
                            <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.73rem' }}>{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {u.is_owner ? (
                          <span className="badge rounded-pill fw-semibold" style={{ background: '#0c2444', color: '#97f827', fontSize: '0.68rem' }}>
                            <i className="bi bi-shield-fill me-1" />Super Admin
                          </span>
                        ) : (
                          <span className="badge rounded-pill bg-primary-subtle text-primary fw-semibold" style={{ fontSize: '0.68rem' }}>
                            Friend / Member
                          </span>
                        )}
                      </td>
                      <td>
                        <select
                          className="form-select form-select-sm rounded-pill"
                          style={{ minWidth: 165, fontSize: '0.76rem' }}
                          aria-label={`Study track for ${u.full_name}`}
                          value={u.learning_track || 'tech'}
                          onChange={(e) => void updateUserTrack(u, e.target.value as LearningTrack)}
                        >
                          {LEARNING_TRACK_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>{t.shortLabel}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {u.active ? (
                          <span className="badge rounded-pill bg-success-subtle text-success fw-semibold" style={{ fontSize: '0.68rem' }}>Active</span>
                        ) : (
                          <span className="badge rounded-pill bg-danger-subtle text-danger fw-semibold" style={{ fontSize: '0.68rem' }}>Suspended</span>
                        )}
                      </td>
                      <td className="small text-muted-ayuob">
                        {u.tasks_count} tasks · {u.projects_count} projects
                      </td>
                      <td className="small text-muted-ayuob">
                        {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : 'Never signed in'}
                      </td>
                      <td className="text-end">
                        {u.is_owner ? (
                          <div className="d-inline-flex align-items-center gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary rounded-3"
                              title="Update my password"
                              onClick={() => { setResetTarget(u); setResetPwd(''); }}
                            >
                              <i className="bi bi-key me-1" />Password
                            </button>
                            <span className="small text-muted-ayuob">Protected</span>
                          </div>
                        ) : (
                          <div className="d-inline-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary rounded-3"
                              title="Reset password"
                              onClick={() => { setResetTarget(u); setResetPwd(generatePassword(12)); }}
                            >
                              <i className="bi bi-key" />
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm rounded-3 ${u.active ? 'btn-outline-warning' : 'btn-outline-success'}`}
                              title={u.active ? 'Suspend account' : 'Reactivate account'}
                              onClick={() => void toggleActive(u)}
                            >
                              <i className={`bi ${u.active ? 'bi-pause-circle' : 'bi-play-circle'}`} />
                            </button>
                            <ConfirmDialog
                              title="Delete friend account?"
                              message={<>Permanently delete <strong>{u.full_name}</strong> ({u.email}) and all of their private tasks, projects, and notes? Your Super Admin data is unaffected.</>}
                              danger
                              confirmLabel="Delete account"
                              onConfirm={() => deleteUser(u)}
                              trigger={(open) => (
                                <button type="button" className="btn btn-sm btn-outline-danger rounded-3" title="Delete account" onClick={open}>
                                  <i className="bi bi-trash3" />
                                </button>
                              )}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create Friend Modal */}
        <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Friend Account">
          <form onSubmit={handleCreate} noValidate>
            {formError && <div className="alert alert-danger small">{formError}</div>}
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="cu-name">Full Name *</label>
              <input id="cu-name" className="form-control" placeholder="e.g. Mohamed Ali" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="cu-email">Email Address *</label>
              <input id="cu-email" type="email" className="form-control" placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="mb-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label className="form-label small fw-semibold mb-0" htmlFor="cu-pass">Temporary Password *</label>
                <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setPassword(generatePassword(12))}>
                  Generate new
                </button>
              </div>
              <div className="input-group">
                <input
                  id="cu-pass"
                  type={showPwd ? 'text' : 'password'}
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="btn btn-outline-secondary" onClick={() => setShowPwd((v) => !v)} aria-label="Toggle password">
                  <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
              <div className="form-text">Minimum 8 characters. Your friend can change it anytime in Settings.</div>
            </div>
            <div className="row g-3 mb-4">
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="cu-role">Label / Identity</label>
                <input id="cu-role" className="form-control" placeholder="Student, Developer…" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="cu-loc">Location (optional)</label>
                <input id="cu-loc" className="form-control" placeholder="Baidoa, Somalia" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCreateOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-accent btn-sm px-3 fw-semibold" disabled={busy}>
                {busy ? 'Creating…' : 'Create Isolated Account'}
              </button>
            </div>
          </form>
        </Modal>

        {/* Share Credentials Modal */}
        <Modal open={createdCreds !== null} onClose={() => setCreatedCreds(null)} title="Share Login Credentials">
          {createdCreds && (
            <div>
              <div className="alert alert-success small">
                <strong>{createdCreds.name}</strong> can sign in right away at <code>{window.location.origin}/login</code>. Their workspace is completely separate from yours.
              </div>
              <div className="p-3 rounded-3 bg-body-tertiary border border-ayuob small mb-3">
                <div className="mb-1"><span className="text-muted-ayuob">Email:</span> <strong>{createdCreds.email}</strong></div>
                <div><span className="text-muted-ayuob">Password:</span> <code>{createdCreds.password}</code></div>
              </div>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setCreatedCreds(null)}>Close</button>
                <button type="button" className="btn btn-accent btn-sm fw-semibold" onClick={() => copyCredentials(createdCreds)}>
                  <i className="bi bi-clipboard-check me-1" />Copy Login Details
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* Reset Password Modal */}
        <Modal open={resetTarget !== null} onClose={() => setResetTarget(null)} title={`Reset Password · ${resetTarget?.full_name ?? ''}`}>
          {resetTarget && (
            <form onSubmit={handleResetPassword}>
              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="form-label small fw-semibold mb-0" htmlFor="rp-pass">New Password</label>
                  <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setResetPwd(generatePassword(12))}>
                    Generate new
                  </button>
                </div>
                <input id="rp-pass" type="text" className="form-control" value={resetPwd} onChange={(e) => setResetPwd(e.target.value)} />
              </div>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setResetTarget(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary-ayuob btn-sm" disabled={busy}>
                  {busy ? 'Saving…' : 'Set Password'}
                </button>
              </div>
            </form>
          )}
        </Modal>
    </AppShell>
  );
}
