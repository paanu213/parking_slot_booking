import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { cn } from '@/lib/cn';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'No vendor account exists for that Google email. Register as a vendor first, then sign in with Google.',
  wrong_portal:   'That Google account is registered but not as a vendor. Use the matching portal instead.',
  inactive:       'Your vendor account is inactive or suspended. Contact support.',
  no_listing:     'No listing request found for that account. Submit your parking space on autosahay.com first.',
};

interface PasswordForm {
  email: string;
  password: string;
}

type OtpStep = 'email' | 'otp';

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.66 4.1-5.5 4.1-3.31 0-6.01-2.74-6.01-6.12s2.7-6.12 6.01-6.12c1.88 0 3.14.8 3.86 1.49l2.63-2.53C16.83 3.36 14.65 2.4 12 2.4 6.85 2.4 2.7 6.55 2.7 11.7s4.15 9.3 9.3 9.3c5.37 0 8.93-3.78 8.93-9.1 0-.62-.07-1.08-.15-1.55H12z" />
  </svg>
);

export const LoginPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const { user, loading } = useAuth();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<PasswordForm>();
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
    if (!loading && user && user.role === 'VENDOR') {
      nav(safeReturnTo, { replace: true });
    }
  }, [user, loading, safeReturnTo, nav]);

  // ── Password login ────────────────────────────────────────────────────────
  const onSubmit = async (values: PasswordForm) => {
    setError(null);
    try {
      const res = await api.post('/auth/login', values);
      const u = res.data.user;
      if (u.role !== 'VENDOR') {
        setError('This portal is for vendors only. Please use the correct login.');
        return;
      }
      setSession(u);
      nav(safeReturnTo, { replace: true });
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
    window.location.href = `${API_BASE}/auth/google?portal=vendor&returnTo=${returnTo}&origin=${origin}`;
  };

  // ── OTP login ─────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [otpStep, setOtpStep] = useState<OtpStep>('email');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCooldown = () => {
    setResendCooldown(60);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((n) => {
        if (n <= 1) { clearInterval(cooldownRef.current!); return 0; }
        return n - 1;
      });
    }, 1000);
  };

  const handleSendOtp = async () => {
    if (!otpEmail) { setOtpError('Enter your email first.'); return; }
    setOtpError(null);
    setOtpBusy(true);
    try {
      await api.post('/auth/email-otp/request', { email: otpEmail, portal: 'vendor' });
      setOtpStep('otp');
      startCooldown();
    } catch (e: any) {
      setOtpError(
        e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Failed to send code. Please try again.',
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) { setOtpError('Enter the 6-digit code.'); return; }
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await api.post('/auth/email-otp/verify', { email: otpEmail, otp: otpCode, portal: 'vendor' });
      const u = res.data.user;
      if (u.role !== 'VENDOR') {
        setOtpError('This portal is for vendors only.');
        return;
      }
      setSession(u);
      nav(safeReturnTo, { replace: true });
    } catch (e: any) {
      setOtpError(
        e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Verification failed. Please try again.',
      );
    } finally {
      setOtpBusy(false);
    }
  };

  const resetOtp = () => { setOtpStep('email'); setOtpCode(''); setOtpError(null); };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <img src={LOGO_URL} alt={BRAND_NAME} className="h-12 w-auto object-contain" loading="eager" decoding="async" />
          <h1 className="text-2xl font-bold">Vendor Portal</h1>
          <p className="text-sm text-slate-500">Sign in to manage your parking spaces</p>
        </div>

        {/* Mode tabs */}
        <div className="mb-4 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
          <button
            type="button"
            onClick={() => { setMode('password'); setError(null); }}
            className={cn(
              'flex-1 rounded-lg py-1.5 text-sm font-medium transition',
              mode === 'password' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400',
            )}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => { setMode('otp'); resetOtp(); }}
            className={cn(
              'flex-1 rounded-lg py-1.5 text-sm font-medium transition',
              mode === 'otp' ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400',
            )}
          >
            Email OTP
          </button>
        </div>

        {/* ── Password form ── */}
        {mode === 'password' && (
          <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-6">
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

            <Divider />

            <button
              type="button"
              onClick={signInWithGoogle}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <GoogleIcon />
              Continue with Google
            </button>
          </form>
        )}

        {/* ── OTP form ── */}
        {mode === 'otp' && (
          <div className="card space-y-4 p-6">
            {otpStep === 'email' && (
              <>
                <div>
                  <label className="mb-1 block text-sm font-medium">Email</label>
                  <input
                    type="email"
                    className="input w-full"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendOtp()}
                  />
                </div>
                {otpError && <ErrorBanner>{otpError}</ErrorBanner>}
                <button type="button" className="btn-primary w-full" disabled={otpBusy} onClick={handleSendOtp}>
                  {otpBusy ? 'Checking…' : 'Send OTP'}
                </button>
              </>
            )}

            {otpStep === 'otp' && (
              <>
                <p className="text-sm text-slate-500">
                  Code sent to <span className="font-medium text-slate-700 dark:text-slate-200">{otpEmail}</span>. Expires in 5 minutes.
                </p>
                <div>
                  <label className="mb-1 block text-sm font-medium">Enter code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    className="input w-full tracking-widest"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && handleVerifyOtp()}
                    autoFocus
                  />
                </div>
                {otpError && <ErrorBanner>{otpError}</ErrorBanner>}
                <button type="button" className="btn-primary w-full" disabled={otpBusy} onClick={handleVerifyOtp}>
                  {otpBusy ? 'Verifying…' : 'Verify and sign in'}
                </button>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" className="text-slate-500 hover:text-slate-700 dark:text-slate-400" onClick={resetOtp}>
                    Change email
                  </button>
                  <button
                    type="button"
                    className="text-brand-600 hover:underline disabled:opacity-40"
                    disabled={resendCooldown > 0 || otpBusy}
                    onClick={handleSendOtp}
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <p className="mt-4 text-center text-sm text-slate-500">
          New vendor?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
};

const ErrorBanner = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-300">
    {children}
  </p>
);

const Divider = () => (
  <div className="relative my-2 text-center">
    <span className="relative z-10 bg-white px-2 text-xs uppercase text-slate-400 dark:bg-slate-900">or</span>
    <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-700" />
  </div>
);
