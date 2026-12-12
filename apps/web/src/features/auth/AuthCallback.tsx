import { useEffect, useState } from 'react';
import { getSupabase } from '../../services/supabase';

/** Handles PKCE (`?code=`) and implicit (`#access_token=`) Supabase auth returns. */
export default function AuthCallback() {
  const [message, setMessage] = useState('Finishing sign in…');

  useEffect(() => {
    async function run() {
      try {
        const supabase = getSupabase();
        if (!supabase) { setMessage('Supabase is not configured.'); return; }
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const type = params.get('type');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) { setMessage(error.message); return; }
        } else {
          const { data } = await supabase.auth.getSession();
          if (!data.session) { setMessage('No session was found in the link. Please try signing in again.'); return; }
        }
        setMessage('Success! Redirecting…');
        window.location.replace(type === 'recovery' ? '/reset-password' : '/dashboard');
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Authentication failed');
      }
    }
    void run();
  }, []);

  return (
    <div className="card-ayuob auth-card p-4 text-center">
      <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
      <div className="spinner-border text-primary mb-3" role="status" />
      <div className="small text-muted-ayuob">{message}</div>
      <a href="/login" className="d-block mt-3 small">Back to login</a>
    </div>
  );
}
