import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff } from 'lucide-react';
import type { UserDTO } from '@ps/types';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { cn } from '@/lib/cn';
import { EmailOtpForm } from '@/components/EmailOtpForm';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'];

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'No admin account exists for that Google email. Ask a super-admin to invite you first.',
  wrong_portal:   'That Google account is registered but not as an admin. Use the matching portal instead.',
  inactive:       'Your admin account is inactive or suspended. Contact a super-admin.',
};

interface Form {
  email: string;
  password: string;
}

/**
 * Admin sign-in: email code first, password kept as an alternative, plus Google.
 * Admin accounts are never created here (invite only).
 */
export const LoginPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const { user, loading } = useAuth();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Form>();
  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [error, setError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null;
  });
  const [showPassword, setShowPassword] = useState(false);

  const safeReturnTo = (() => {
    const raw = params.get('returnTo');
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
    if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login#')) return '/';
    return raw;
  })();

  useEffect(() => {
    if (!loading && user && ADMIN_ROLES.includes(user.role)) {
      nav(safeReturnTo, { replace: true });
    }
  }, [user, loading, safeReturnTo, nav]);

  const acceptUser = (u: UserDTO) => {
    if (!ADMIN_ROLES.includes(u.role)) return 'Access denied. This console is for admins only.';
    setSession(u);
    nav(safeReturnTo, { replace: true });
    return null;
  };

  // ── Password login ────────────────────────────────────────────────────────
  const onSubmit = async (values: Form) => {
    setError(null);
    try {
      const res = await api.post('/auth/login', values);
      const rejected = acceptUser(res.data.user);
      if (rejected) setError(rejected);
    } catch (e: any) {
      if (!e?.response) {
        setError('Cannot reach the server. Please check your connection and try again.');
      } else if (e.response.status === 401) {
        setError('Invalid email or password.');
      } else {
        setError(
          e.response.data?.error?.message ??
          e.response.data?.message ??
          `Sign-in failed (HTTP ${e.response.status}). Please try again.`,
        );
      }
    }
  };

  const signInWithGoogle = () => {
    setError(null);
    const returnTo = encodeURIComponent(safeReturnTo);
    const origin = encodeURIComponent(window.location.origin);
    window.location.href = `${API_BASE}/auth/google?portal=admin&returnTo=${returnTo}&origin=${origin}`;
  };

  const tab = (value: 'otp' | 'password', label: string) => (
    <button
      type="button"
      onClick={() => { setMode(value); setError(null); }}
      className={cn(
        'flex-1 rounded-lg py-1.5 text-sm font-medium transition',
        mode === value ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <img src={LOGO_URL} alt={BRAND_NAME} className="h-12 w-auto object-contain" loading="eager" decoding="async" />
          <h1 className="text-2xl font-bold">Admin Console</h1>
          <p className="text-sm text-slate-500">Sign in with your admin account</p>
        </div>

        <div className="mb-4 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
          {tab('otp', 'Email code')}
          {tab('password', 'Password')}
        </div>

        <div className="card space-y-4 p-6">
          {mode === 'otp' && (
            <>
              {error && <ErrorBanner>{error}</ErrorBanner>}
              <EmailOtpForm portal="admin" onSuccess={acceptUser} autoFocus />
            </>
          )}

          {mode === 'password' && (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium">Email</label>
                <input type="email" className="input w-full" autoComplete="email" required {...register('email')} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input w-full pr-10"
                    autoComplete="current-password"
                    required
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {error && <ErrorBanner>{error}</ErrorBanner>}
              <button className="btn-primary w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          )}

          <div className="relative my-1 text-center">
            <span className="relative z-10 bg-white px-2 text-xs uppercase text-slate-400 dark:bg-slate-900">or</span>
            <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-700" />
          </div>

          <button
            type="button"
            onClick={signInWithGoogle}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <GoogleIcon />
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
};

const ErrorBanner = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-300">
    {children}
  </p>
);

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
