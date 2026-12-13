import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getSupabase } from '../../services/supabase';

const schema = z.object({
  password: z.string().min(8, 'Use at least 8 characters').regex(/[A-Za-z]/, 'Include letters').regex(/[0-9]/, 'Include a number'),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordForm() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } });

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setReady(false); return; }
    void supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
  }, []);

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error('Supabase is not configured');
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) { setFormError(error.message); return; }
      setDone(true);
      window.setTimeout(() => window.location.replace('/dashboard'), 1500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update password');
    }
  }

  return (
    <div className="card-ayuob auth-card p-4">
      <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
      <h1 className="h4 mb-1">Choose a new password</h1>
      <p className="text-muted-ayuob small mb-4">Use at least 8 characters, letters and a number.</p>
      {ready === false ? (
        <div className="alert alert-warning">This reset link is invalid or has expired. <a href="/forgot-password">Request a new one</a>.</div>
      ) : done ? (
        <div className="alert alert-success">Password updated. Taking you to your dashboard…</div>
      ) : (
        <>
          {formError && <div className="alert alert-danger small" role="alert">{formError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3">
              <label htmlFor="password" className="form-label small fw-semibold">New password</label>
              <input id="password" type="password" autoComplete="new-password" className={`form-control ${errors.password ? 'is-invalid' : ''}`} {...register('password')} />
              {errors.password && <div className="invalid-feedback">{errors.password.message}</div>}
            </div>
            <div className="mb-4">
              <label htmlFor="confirm" className="form-label small fw-semibold">Confirm password</label>
              <input id="confirm" type="password" autoComplete="new-password" className={`form-control ${errors.confirm ? 'is-invalid' : ''}`} {...register('confirm')} />
              {errors.confirm && <div className="invalid-feedback">{errors.confirm.message}</div>}
            </div>
            <button type="submit" className="btn btn-primary-ayuob w-100 py-2" disabled={isSubmitting || ready === null}>{isSubmitting ? 'Updating…' : 'Update password'}</button>
          </form>
        </>
      )}
    </div>
  );
}
