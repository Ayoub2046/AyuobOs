import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getSupabase } from '../../services/supabase';

const schema = z.object({ email: z.string().email('Enter a valid email address') });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const supabase = getSupabase();
      if (!supabase) { setFormError('Supabase is not configured.'); return; }
      const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
      });
      if (error) { setFormError(error.message); return; }
      setSent(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send reset link');
    }
  }

  return (
    <div className="card-ayuob auth-card p-4">
      <div className="auth-brand"><span className="brand-mark">A</span> AYUOB OS</div>
      <h1 className="h4 mb-1">Reset your password</h1>
      <p className="text-muted-ayuob small mb-4">We'll email you a secure reset link.</p>
      {sent ? (
        <div className="alert alert-success">
          <strong>Check your inbox.</strong> If an account exists for that email, a reset link is on its way.
        </div>
      ) : (
        <>
          {formError && <div className="alert alert-danger small" role="alert">{formError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-4">
              <label htmlFor="email" className="form-label small fw-semibold">Email address</label>
              <input id="email" type="email" autoComplete="email" className={`form-control ${errors.email ? 'is-invalid' : ''}`} placeholder="you@example.com" {...register('email')} />
              {errors.email && <div className="invalid-feedback">{errors.email.message}</div>}
            </div>
            <button type="submit" className="btn btn-primary-ayuob w-100 py-2" disabled={isSubmitting}>{isSubmitting ? 'Sending…' : 'Send reset link'}</button>
          </form>
        </>
      )}
      <div className="text-center mt-3"><a href="/login">Back to sign in</a></div>
    </div>
  );
}
