import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getSupabase, resetSupabaseSession, supabaseConfigured } from '../../services/supabase';
import { api } from '../../services/api';
import Modal from '../../components/ui/Modal';
import { ToastProvider } from '../../components/ui/Toast';
import PwaInstallBanner from '../../components/pwa/PwaInstallBanner';
import LoginBackgroundManager, {
  DEFAULT_LOGIN_BG,
  type LoginConfig,
} from '../../components/auth/LoginBackgroundManager';
import type { Profile } from '../../types';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  remember: z.boolean(),
});

type FormValues = z.infer<typeof schema>;
type LoginLang = 'en' | 'so';

const copy: Record<LoginLang, {
  tagline: string;
  welcomeStart: string;
  welcomeAccent: string;
  subtitle: string;
  features: { icon: string; line1: string; line2: string }[];
  motto: string;
  signInTitle: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  remember: string;
  forgot: string;
  signInBtn: string;
  signingIn: string;
  orContinue: string;
  noAccount: string;
  needAccess: string;
}> = {
  en: {
    tagline: 'Build. Track. Grow.',
    welcomeStart: 'Welcome',
    welcomeAccent: 'Back!',
    subtitle: 'Continue your journey with AYUOB OS — where productivity meets innovation.',
    features: [
      { icon: 'bi-check-circle', line1: 'Organize', line2: 'Your Life' },
      { icon: 'bi-graph-up-arrow', line1: 'Boost', line2: 'Productivity' },
      { icon: 'bi-mortarboard', line1: 'Learn', line2: '& Grow' },
      { icon: 'bi-rocket-takeoff', line1: 'Achieve', line2: 'Your Goals' },
    ],
    motto: 'Dream Big. Build More.',
    signInTitle: 'Sign in to your account',
    emailPlaceholder: 'Email address',
    passwordPlaceholder: 'Password',
    remember: 'Remember me',
    forgot: 'Forgot password?',
    signInBtn: 'Sign In',
    signingIn: 'Signing in…',
    orContinue: 'or continue with',
    noAccount: "Don't have an account?",
    needAccess: 'Request access',
  },
  so: {
    tagline: 'Dhis. La Soco. Kora.',
    welcomeStart: 'Ku Soo',
    welcomeAccent: 'Dhawoow!',
    subtitle: 'Sii wad safarkaaga AYUOB OS — halka wax-soosaarka iyo hal-abuurku ku kulmaan.',
    features: [
      { icon: 'bi-check-circle', line1: 'Habeey', line2: 'Noloshaada' },
      { icon: 'bi-graph-up-arrow', line1: 'Kordhi', line2: 'Wax-soosaarka' },
      { icon: 'bi-mortarboard', line1: 'Baro', line2: '& Kora' },
      { icon: 'bi-rocket-takeoff', line1: 'Gaar', line2: 'Yoolalkaaga' },
    ],
    motto: 'Ku Riyoow Weyn. Dhis Badan.',
    signInTitle: 'Gal akoonkaaga',
    emailPlaceholder: 'Cinwaanka iimaylka',
    passwordPlaceholder: 'Erayga sirta ah',
    remember: 'I xusuuso',
    forgot: 'Ma ilowday sirta?',
    signInBtn: 'Gal',
    signingIn: 'Waa la galayaa…',
    orContinue: 'ama ku sii wad',
    noAccount: 'Akoon ma lihid?',
    needAccess: 'Codso gelitaan',
  },
};

function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

function BrandMark({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 4L41 42H31.5L24 24.5L16.5 42H7L24 4Z" fill="#97f827" />
      <path d="M20.5 31L26.5 23.5L31.5 34.5H20.5V31Z" fill="#0c2444" />
      <path d="M29.8 34.5L34.2 42H41L36.2 31.8L29.8 34.5Z" fill="#8b96a8" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.89l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.59H1.27a12 12 0 0 0 0 10.82l4.01-3.11z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.27 6.59l4.01 3.11c.94-2.84 3.59-4.95 6.72-4.95z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

export default function LoginForm() {
  const [lang, setLang] = useState<LoginLang>('en');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [oauthBusy, setOauthBusy] = useState<string | null>(null);
  const [bgConfig, setBgConfig] = useState<LoginConfig>({
    background_url: null,
    is_custom: false,
    source: 'default',
  });
  const [isOwnerSession, setIsOwnerSession] = useState(false);
  const [bgModalOpen, setBgModalOpen] = useState(false);

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: true },
  });

  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') {
      setFormError('Your previous session expired. Please sign in again.');
    }
    // Public read-only fetch for custom login background stored in Supabase
    void api.get<LoginConfig>('/api/public/login-config')
      .then((res) => { if (mounted && res) setBgConfig(res); })
      .catch(() => undefined);

    // If the user ALREADY has a valid persisted session on this device, skip the login screen
    // and enter AYUOB OS directly (unless they explicitly opened /login?stay=1 or ?expired=1).
    const supabase = getSupabase();
    if (supabase && params.get('expired') !== '1') {
      void supabase.auth.getSession().then(async ({ data }) => {
        if (!mounted || !data.session) return;
        try {
          const me = await api.get<Profile>('/api/profile/me');
          if (!mounted || !me) return;
          if (params.get('stay') === '1') {
            if (me.is_owner === true) setIsOwnerSession(true);
          } else {
            window.location.replace(safeNext());
          }
        } catch {
          // Ignore if session expired
        }
      });
    }
    return () => { mounted = false; };
  }, []);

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

  async function signInWithOAuth(provider: 'google' | 'github' | 'azure') {
    setFormError(null);
    try {
      const supabase = resetSupabaseSession(true);
      if (!supabase) { setFormError('Supabase is not configured.'); return; }
      setOauthBusy(provider);
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) {
        setFormError(error.message);
        setOauthBusy(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'OAuth sign-in is not enabled for this workspace.');
      setOauthBusy(null);
    }
  }

  const t = copy[lang];
  const bgImage = bgConfig.background_url || DEFAULT_LOGIN_BG;

  return (
    <ToastProvider>
      <div className="login-screen">
        {/* Full-bleed dynamic background */}
        <div
          className="login-bg-layer"
          style={{ backgroundImage: `url("${bgImage}")` }}
          aria-hidden="true"
        />
        <div
          className={`login-bg-scrim ${bgConfig.is_custom ? 'login-bg-scrim-custom' : ''}`}
          aria-hidden="true"
        />

        {/* Super Admin quick background button when already signed in */}
        {isOwnerSession && (
          <button
            type="button"
            className="login-bg-edit-fab"
            onClick={() => setBgModalOpen(true)}
            title="Change login page background image"
          >
            <i className="bi bi-image-fill" />
            <span>Change Background</span>
          </button>
        )}

        <div className="login-grid">
          {/* Left Hero Column */}
          <section className="login-hero">
            <div className="login-hero-top">
              <div className="login-hero-brand">
                <BrandMark size={50} />
                <div>
                  <div className="login-hero-brand-title">
                    AYUOB <span>OS</span>
                  </div>
                  <div className="login-hero-brand-sub">{t.tagline}</div>
                </div>
              </div>

              <div className="login-hero-copy">
                <h1 className="login-hero-heading">
                  {t.welcomeStart} <span>{t.welcomeAccent}</span>
                </h1>
                <p className="login-hero-lead">{t.subtitle}</p>

                <div className="login-features-row">
                  {t.features.map((f) => (
                    <div className="login-feature-item" key={f.line1}>
                      <span className="login-feature-tile" aria-hidden="true">
                        <i className={`bi ${f.icon}`} />
                      </span>
                      <span className="login-feature-label">
                        {f.line1}
                        <br />
                        {f.line2}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="login-hero-footer">
              <div className="login-script-motto">
                <span>{t.motto}</span>
                <svg className="login-script-underline" viewBox="0 0 220 16" fill="none" aria-hidden="true">
                  <path d="M4 12 C 62 4, 152 3, 216 9" stroke="#97f827" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          </section>

          {/* Right White Login Card */}
          <section className="login-card-col">
            <div className="login-card-panel">
              {/* Top-right language selector pill */}
              <div className="d-flex justify-content-end mb-2">
                <div className="login-lang-pill">
                  <i className="bi bi-globe2" aria-hidden="true" />
                  <select
                    aria-label="Language"
                    value={lang}
                    onChange={(e) => setLang(e.target.value as LoginLang)}
                  >
                    <option value="en">English</option>
                    <option value="so">Somali</option>
                  </select>
                </div>
              </div>

              {/* Centered Brand Mark */}
              <div className="text-center mb-4">
                <div className="d-inline-flex justify-content-center mb-2">
                  <BrandMark size={62} />
                </div>
                <div className="login-card-wordmark">
                  AYUOB <span>OS</span>
                </div>
                <p className="login-card-subtitle mb-0">{t.signInTitle}</p>
              </div>

              {!supabaseConfigured && (
                <div className="alert alert-warning small py-2 rounded-3">
                  Supabase credentials are missing. Set <code>PUBLIC_SUPABASE_URL</code> and <code>PUBLIC_SUPABASE_ANON_KEY</code>.
                </div>
              )}
              {formError && (
                <div className="alert alert-danger small py-2 rounded-3" role="alert">
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} noValidate>
                <div className="mb-3">
                  <div className={`login-input-wrap ${errors.email ? 'is-invalid' : ''}`}>
                    <span className="login-input-icon"><i className="bi bi-envelope-fill" /></span>
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder={t.emailPlaceholder}
                      aria-label={t.emailPlaceholder}
                      aria-invalid={!!errors.email}
                      {...register('email')}
                    />
                  </div>
                  {errors.email && <div className="text-danger small mt-1 ps-2">{errors.email.message}</div>}
                </div>

                <div className="mb-3">
                  <div className={`login-input-wrap ${errors.password ? 'is-invalid' : ''}`}>
                    <span className="login-input-icon"><i className="bi bi-lock-fill" /></span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder={t.passwordPlaceholder}
                      aria-label={t.passwordPlaceholder}
                      aria-invalid={!!errors.password}
                      {...register('password')}
                    />
                    <button
                      type="button"
                      className="login-input-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      <i className={`bi ${showPassword ? 'bi-eye' : 'bi-eye-slash'}`} />
                    </button>
                  </div>
                  {errors.password && <div className="text-danger small mt-1 ps-2">{errors.password.message}</div>}
                </div>

                <div className="d-flex justify-content-between align-items-center mb-4 small">
                  <label className="login-remember" htmlFor="remember">
                    <input type="checkbox" id="remember" {...register('remember')} />
                    <span>{t.remember}</span>
                  </label>
                </div>

                <button type="submit" className="login-submit-btn w-100" disabled={isSubmitting}>
                  <i className="bi bi-box-arrow-in-right" />
                  <span>{isSubmitting ? t.signingIn : t.signInBtn}</span>
                </button>
              </form>

              <div className="login-divider">
                <span>{t.orContinue}</span>
              </div>

              <div className="login-oauth-grid">
                <button
                  type="button"
                  className="login-oauth-btn"
                  disabled={oauthBusy !== null}
                  onClick={() => void signInWithOAuth('google')}
                >
                  <GoogleIcon />
                  <span>Google</span>
                </button>
                <button
                  type="button"
                  className="login-oauth-btn"
                  disabled={oauthBusy !== null}
                  onClick={() => void signInWithOAuth('github')}
                >
                  <i className="bi bi-github" style={{ fontSize: '1rem', color: '#0f172a' }} />
                  <span>GitHub</span>
                </button>
                <button
                  type="button"
                  className="login-oauth-btn"
                  disabled={oauthBusy !== null}
                  onClick={() => void signInWithOAuth('azure')}
                >
                  <MicrosoftIcon />
                  <span>Microsoft</span>
                </button>
              </div>

              <div className="text-center mt-4" style={{ fontSize: '0.82rem', color: '#475569' }}>
                {t.noAccount}{' '}
                <a className="login-link-green fw-semibold" href="/unauthorized">{t.needAccess}</a>
              </div>
            </div>
          </section>
        </div>

        {/* Super Admin modal to change login background directly from /login */}
        <Modal
          open={bgModalOpen}
          title="Change Login Page Background"
          onClose={() => setBgModalOpen(false)}
          size="lg"
        >
          <p className="text-muted-ayuob small mb-3">
            Upload a custom wallpaper or enter an image URL. Changes are stored in Supabase and apply immediately for everyone visiting the login screen.
          </p>
          <LoginBackgroundManager
            initialConfig={bgConfig}
            onUpdated={(next) => setBgConfig(next)}
          />
        </Modal>
        <PwaInstallBanner />
      </div>
    </ToastProvider>
  );
}
