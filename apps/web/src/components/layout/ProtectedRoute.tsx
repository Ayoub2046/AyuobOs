import { useEffect, type ReactNode } from 'react';
import { AuthProvider, useAuth } from '../../hooks/useAuth';
import LoadingSkeleton from '../ui/LoadingSkeleton';

/**
 * Client-side route guard. Server-side authorization is enforced by Supabase
 * RLS policies and the Express API (which derives identity from the verified
 * JWT). This guard protects Astro's statically delivered pages from being
 * viewed by unauthenticated visitors. It also provides the single shared auth
 * context used by the rest of the page.
 */
export default function ProtectedRoute({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Guard>{children}</Guard>
    </AuthProvider>
  );
}

function Guard({ children }: { children: ReactNode }) {
  const { session, profile, loading, profileLoading, error, supabaseConfigured, refreshProfile } = useAuth();

  useEffect(() => {
    if (loading || !supabaseConfigured) return;
    if (!session) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`/login?next=${next}`);
    } else if (profile && profile.is_owner !== true) {
      window.location.replace('/unauthorized');
    }
  }, [loading, session, profile, supabaseConfigured]);

  if (!supabaseConfigured) {
    return (
      <div className="auth-shell">
        <div className="card-ayuob auth-card p-4">
          <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
          <div className="alert alert-warning">
            <strong>Supabase is not configured.</strong>
            <p className="mb-0 small mt-1">Set <code>PUBLIC_SUPABASE_URL</code> and <code>PUBLIC_SUPABASE_ANON_KEY</code> in <code>apps/web/.env</code> (see <code>.env.example</code>), then restart the dev server.</p>
          </div>
          <a className="btn btn-primary-ayuob w-100" href="/login">Go to login</a>
        </div>
      </div>
    );
  }

  if (loading || profileLoading || (session && !profile && !error)) {
    return (
      <div className="auth-shell">
        <div style={{ width: 420 }}><LoadingSkeleton rows={6} height={14} /><div className="text-center text-muted-ayuob small mt-3">Verifying your session…</div></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="auth-shell">
        <div className="card-ayuob auth-card p-4">
          <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
          <div className="alert alert-danger"><strong>Could not load your account.</strong><div className="small mt-1">{error}</div></div>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-primary-ayuob flex-grow-1" onClick={() => void refreshProfile()}>Retry</button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => window.location.replace('/login')}>Login</button>
          </div>
        </div>
      </div>
    );
  }

  if (!session || !profile || profile.is_owner !== true) return null;

  return <>{children}</>;
}
