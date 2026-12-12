import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getSupabase, resetSupabaseSession, supabaseConfigured } from '../../services/supabase';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  remember: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export default function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: true },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const supabase = resetSupabaseSession(values.remember);
      if (!supabase) { setFormError('Supabase is not configured. Check your environment variables.'); return; }
      const { error } = await supabase.auth.signInWithPassword({ email: values.email.trim(), password: values.password });
      if (error) { setFormError(error.message); return; }
      window.location.replace(safeNext());
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  }

  return (
    <div className="card-ayuob auth-card p-4">
      <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
      <h1 className="h4 mb-1">Welcome back</h1>
      <p className="text-muted-ayuob small mb-4">Sign in to your personal command center.</p>

      {!supabaseConfigured && (
        <div className="alert alert-warning small">Supabase credentials are missing. Set <code>PUBLIC_SUPABASE_URL</code> and <code>PUBLIC_SUPABASE_ANON_KEY</code> to enable sign-in.</div>
      )}
      {formError && <div className="alert alert-danger small" role="alert">{formError}</div>}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="mb-3">
          <label htmlFor="email" className="form-label small fw-semibold">Email address</label>
          <div className="input-group">
            <span className="input-group-text bg-body border-ayuob"><i className="bi bi-envelope" /></span>
            <input id="email" type="email" autoComplete="email" className={`form-control ${errors.email ? 'is-invalid' : ''}`} placeholder="you@example.com" aria-invalid={!!errors.email} {...register('email')} />
            {errors.email && <div className="invalid-feedback">{errors.email.message}</div>}
          </div>
        </div>
        <div className="mb-3">
          <label htmlFor="password" className="form-label small fw-semibold">Password</label>
          <div className="input-group">
            <span className="input-group-text bg-body border-ayuob"><i className="bi bi-lock" /></span>
            <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className={`form-control ${errors.password ? 'is-invalid' : ''}`} placeholder="••••••••" aria-invalid={!!errors.password} {...register('password')} />
            <button type="button" className="btn btn-outline-secondary border-ayuob" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)}>
              <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
            </button>
            {errors.password && <div className="invalid-feedback">{errors.password.message}</div>}
          </div>
        </div>
        <div className="d-flex justify-content-between align-items-center mb-4 small">
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="remember" {...register('remember')} />
            <label className="form-check-label" htmlFor="remember">Remember me</label>
          </div>
          <a href="/forgot-password">Forgot password?</a>
        </div>
        <button type="submit" className="btn btn-primary-ayuob w-100 py-2" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <div className="text-center text-muted-ayuob mt-4" style={{ fontSize: '0.75rem' }}>
        Private workspace · Registration is disabled · <a href="/unauthorized">Access help</a>
      </div>
    </div>
  );
}
