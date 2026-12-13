import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/store/auth';
import { OAuthButtons } from '@/components/OAuthButtons';
import { toast } from '@/components/Toast';
import { cn } from '@/lib/cn';

const Schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
});
type Form = z.infer<typeof Schema>;

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'Could not finish Google sign-in. Please try again.',
  wrong_portal:   'That Google account belongs to a different portal. Use the customer site.',
  inactive:       'Your account is inactive. Contact support.',
};

type OtpStep = 'email' | 'confirm_new' | 'otp';

export const LoginPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const user = useAuth((s) => s.user);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<Form>();
  const [submitError, setSubmitError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null;
  });

  const safeReturnTo = (() => {
    const raw = params.get('returnTo');
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
    if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login#')) return '/';
    return raw;
  })();

  useEffect(() => {
    if (user) nav(safeReturnTo, { replace: true });
  }, [user, safeReturnTo, nav]);

  // ── Password login ────────────────────────────────────────────────────────
  const onSubmit = async (values: Form) => {
    setSubmitError(null);
    const parsed = Schema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof Form | undefined;
        if (field) setError(field, { message: issue.message });
      }
      return;
    }
    try {
      const res = await api.post('/auth/login', parsed.data);
      setSession(res.data.user, res.data.accessToken);
      toast.success('Welcome back', `Signed in as ${res.data.user.fullName}`);
      nav(safeReturnTo, { replace: true });
    } catch (e) {
      setSubmitError(errorMessage(e));
    }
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

  const handleSendOtp = async (confirmed = false) => {
    if (!otpEmail) { setOtpError('Enter your email first.'); return; }
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await api.post('/auth/email-otp/request', {
        email: otpEmail,
        portal: 'customer',
        confirmed,
      });
      if (res.data.status === 'confirmation_required') {
        setOtpStep('confirm_new');
      } else {
        setOtpStep('otp');
        startCooldown();
      }
    } catch (e) {
      setOtpError(errorMessage(e));
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) { setOtpError('Enter the 6-digit code.'); return; }
    setOtpError(null);
    setOtpBusy(true);
    try {
      const res = await api.post('/auth/email-otp/verify', {
        email: otpEmail,
        otp: otpCode,
        portal: 'customer',
      });
      setSession(res.data.user, res.data.accessToken);
      toast.success('Welcome', `Signed in as ${res.data.user.fullName ?? res.data.user.email}`);
      nav(safeReturnTo, { replace: true });
    } catch (e) {
      setOtpError(errorMessage(e));
    } finally {
      setOtpBusy(false);
    }
  };

  const resetOtp = () => {
    setOtpStep('email');
    setOtpCode('');
    setOtpError(null);
  };

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">Welcome back</h1>
      <p className="mt-1 text-sm text-slate-500">Sign in to manage bookings, payments, and saved spots.</p>

      {/* Mode tabs */}
      <div className="mt-6 flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
        <button
          type="button"
          onClick={() => { setMode('password'); setSubmitError(null); }}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-sm font-medium transition',
            mode === 'password'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400',
          )}
        >
          Password
        </button>
        <button
          type="button"
          onClick={() => { setMode('otp'); resetOtp(); }}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-sm font-medium transition',
            mode === 'otp'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400',
          )}
        >
          Email OTP
        </button>
      </div>

      {/* ── Password form ── */}
      {mode === 'password' && (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3" noValidate>
          <Field label="Email" error={errors.email?.message}>
            <input
              type="email"
              className={cn('input mt-1', errors.email && 'border-rose-500 focus:border-rose-500')}
              autoComplete="email"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </Field>
          <Field label="Password" error={errors.password?.message}>
            <input
              type="password"
              className={cn('input mt-1', errors.password && 'border-rose-500 focus:border-rose-500')}
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...register('password')}
            />
          </Field>

          {submitError && <ErrorBanner>{submitError}</ErrorBanner>}

          <button className="btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}

      {/* ── OTP form ── */}
      {mode === 'otp' && (
        <div className="mt-4 space-y-3">

          {/* Step: enter email */}
          {otpStep === 'email' && (
            <>
              <Field label="Email">
                <input
                  type="email"
                  className="input mt-1"
                  autoComplete="email"
                  value={otpEmail}
                  onChange={(e) => setOtpEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendOtp()}
                  placeholder="you@example.com"
                />
              </Field>
              {otpError && <ErrorBanner>{otpError}</ErrorBanner>}
              <button
                type="button"
                className="btn-primary w-full"
                disabled={otpBusy}
                onClick={() => handleSendOtp()}
              >
                {otpBusy ? 'Checking…' : 'Send OTP'}
              </button>
            </>
          )}

          {/* Step: new account consent */}
          {otpStep === 'confirm_new' && (
            <>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-700/50 dark:bg-blue-900/20 dark:text-blue-200">
                <p className="font-semibold">No account found for {otpEmail}</p>
                <p className="mt-1">
                  We will create a new AutoSahay account with this email address. By continuing you agree to our{' '}
                  <Link to="/terms" className="underline">Terms of Service</Link> and{' '}
                  <Link to="/privacy" className="underline">Privacy Policy</Link>.
                </p>
              </div>
              {otpError && <ErrorBanner>{otpError}</ErrorBanner>}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  disabled={otpBusy}
                  onClick={resetOtp}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary flex-1"
                  disabled={otpBusy}
                  onClick={() => handleSendOtp(true)}
                >
                  {otpBusy ? 'Sending…' : 'Agree and send OTP'}
                </button>
              </div>
            </>
          )}

          {/* Step: enter OTP */}
          {otpStep === 'otp' && (
            <>
              <p className="text-sm text-slate-500">
                A 6-digit code was sent to <span className="font-medium text-slate-700 dark:text-slate-200">{otpEmail}</span>. It expires in 5 minutes.
              </p>
              <Field label="Enter code">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  className="input mt-1 tracking-widest"
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerifyOtp()}
                  autoFocus
                />
              </Field>
              {otpError && <ErrorBanner>{otpError}</ErrorBanner>}
              <button
                type="button"
                className="btn-primary w-full"
                disabled={otpBusy}
                onClick={handleVerifyOtp}
              >
                {otpBusy ? 'Verifying…' : 'Verify and sign in'}
              </button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  className="text-slate-500 hover:text-slate-700 dark:text-slate-400"
                  onClick={resetOtp}
                >
                  Change email
                </button>
                <button
                  type="button"
                  className="text-brand-600 hover:underline disabled:opacity-40"
                  disabled={resendCooldown > 0 || otpBusy}
                  onClick={() => handleSendOtp(otpStep === 'otp')}
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <OAuthButtons className="mt-6" />

      <p className="mt-6 text-center text-sm text-slate-500">
        New here?{' '}
        <Link
          to={`/register${params.get('returnTo') ? `?returnTo=${encodeURIComponent(params.get('returnTo')!)}` : ''}`}
          className="font-semibold text-brand-600"
        >
          Create account
        </Link>
      </p>
    </main>
  );
};

const Field = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) => (
  <div>
    <label className="text-sm font-medium">{label}</label>
    {children}
    {error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
  </div>
);

const ErrorBanner = ({ children }: { children: React.ReactNode }) => (
  <p
    role="alert"
    className="rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
  >
    {children}
  </p>
);
