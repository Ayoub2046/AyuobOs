import type { Profile } from '../../types';
import { useAuth } from '../../hooks/useAuth';

export default function ProfileDropdown({ profile }: { profile: Profile | null }) {
  const { signOut } = useAuth();
  const name = profile?.full_name || 'AYUOB OS owner';
  const email = profile?.email || '';
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'AO';

  return (
    <div className="dropdown">
      <button className="btn border-0 d-flex align-items-center gap-2 px-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Profile menu">
        <span className="avatar-wrap">
          {profile?.avatar_url?.startsWith('http') ? <img src={profile.avatar_url} alt="" className="avatar" /> : <span className="avatar">{initials}</span>}
          <span className="avatar-status" aria-hidden="true" />
        </span>
        <i className="bi bi-chevron-down small text-muted-ayuob d-none d-sm-block" />
      </button>
      <div className="dropdown-menu dropdown-menu-end shadow border-ayuob" style={{ minWidth: 240 }}>
        <div className="px-3 py-2 border-bottom border-ayuob">
          <div className="fw-semibold small">{name}</div>
          <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>{email}</div>
        </div>
        <a className="dropdown-item" href="/profile"><i className="bi bi-person me-2" />My profile</a>
        <a className="dropdown-item" href="/settings"><i className="bi bi-gear me-2" />Settings</a>
        <div className="dropdown-divider" />
        <button type="button" className="dropdown-item text-danger" onClick={() => void signOut()}><i className="bi bi-box-arrow-right me-2" />Log out</button>
      </div>
    </div>
  );
}
