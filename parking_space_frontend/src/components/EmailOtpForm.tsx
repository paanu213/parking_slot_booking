import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { ApiError, errorMessage } from '@/lib/errors';
import { useAuth } from '@/store/auth';
import { toast } from '@/components/Toast';
import { cn } from '@/lib/cn';

/**
 * Email one-time-code sign-in / sign-up. The primary way into the customer site.
 *
 *  email ──▶ account exists?  yes ──▶ code sent ──▶ verify ──▶ signed in
 *                             no  ──▶ "No account yet. Create one?" ──▶ code ──▶ verify ──▶ account created
 *
 * - `intent="register"` asks for the name up front and skips the "create one?"
 *   step (the visitor already chose to sign up). If the email turns out to have
 *   an account, it just signs them in.
 * - Resend is locked for 60 s after each send; the server also caps sends at
 *   5/hour and 10/day per email and reports `retryAfterSec`, which drives the
 *   timer here.
 * - Renders no <form>: it is embedded inside other pages' forms (List your
 *   space, QR order), so Enter is handled manually and never submits the parent.
 */
type Step = 'email' | 'confirm_new' | 'otp';

interface Props {
  intent?: 'login' | 'register';
  /** Called after the session is set. Default: nothing (the page reacts to the user). */
  onSuccess?: () => void;
  autoFocus?: boolean;
  className?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fmtWait = (sec: number) =>
  sec >= 90 ? `${Math.ceil(sec / 60)} min` : `${sec}s`;

export const EmailOtpForm = ({ intent = 'login', onSuccess, autoFocus, className }: Props) => {
  const setSession = useAuth((s) => s.setSession);

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [sendsLeft, setSendsLeft] = useState<number | null>(null);
  /** Set when the hourly/daily cap is hit: no more sends until this clears. */
  const [blocked, setBlocked] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // Resend countdown.
  useEffect(() => {
    if (resendIn <= 0) {
      if (blocked) setBlocked(false);
      return;
    }
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn, blocked]);

  useEffect(() => {
    if (step === 'otp') codeRef.current?.focus();
  }, [step]);

  const cleanEmail = email.trim().toLowerCase();

  /** Server-side limit hit: start the timer from the server's retryAfterSec. */
  const applyLimit = (e: unknown) => {
    if (e instanceof ApiError && e.status === 429) {
      const d = (e.details ?? {}) as { reason?: string; retryAfterSec?: number };
      if (d.retryAfterSec) setResendIn(d.retryAfterSec);
      if (d.reason === 'hourly' || d.reason === 'daily') setBlocked(true);
    }
  };

  const requestCode = async (confirmed: boolean) => {
    if (!EMAIL_RE.test(cleanEmail)) { setError('Enter a valid email address.'); return; }
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await api.post('/auth/email-otp/request', {
        email: cleanEmail,
        portal: 'customer',
        confirmed,
      });
      const data = res.data as {
        status: 'otp_sent' | 'confirmation_required';
        isNew: boolean;
        resendInSec?: number;
        sendsLeftToday?: number;
      };

      if (data.status === 'confirmation_required') {
        setStep('confirm_new');
        return;
      }

      setIsNew(data.isNew);
      setResendIn(data.resendInSec ?? 60);
      setSendsLeft(data.sendsLeftToday ?? null);
      setCode('');
      setStep('otp');
      if (intent === 'register' && !data.isNew) {
        setInfo('You already have an account with this email. Enter the code to sign in.');
      }
    } catch (e) {
      applyLimit(e);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (!/^\d{6}$/.test(value)) { setError('Enter the 6-digit code.'); return; }
    setError(null);
    setBusy(true);
    try {
      const name = fullName.trim();
      const res = await api.post('/auth/email-otp/verify', {
        email: cleanEmail,
        otp: value,
        portal: 'customer',
        ...(isNew && name.length >= 2 ? { fullName: name } : {}),
      });
      setSession(res.data.user, res.data.accessToken);
      toast.success(
        isNew ? 'Account created' : 'Welcome back',
        `Signed in as ${res.data.user.fullName ?? res.data.user.email}`,
      );
      onSuccess?.();
    } catch (e) {
      setError(errorMessage(e));
      // Expired or locked codes can't be retried: clear the box.
      if (e instanceof ApiError && e.code !== 'OTP_WRONG') setCode('');
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    setStep('email');
    setCode('');
    setError(null);
    setInfo(null);
  };

  const onEnter = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!busy) fn(); }
  };

  return (
    <div className={cn('space-y-3', className)}>
      {/* ── Step 1: email ── */}
      {step === 'email' && (
        <>
          {intent === 'register' && (
            <Field label="Your name">
              <input
                className="input mt-1"
                autoComplete="name"
                value={fullName}
                maxLength={80}
                onChange={(e) => setFullName(e.target.value)}
                onKeyDown={onEnter(() => requestCode(true))}
                placeholder="Full name"
              />
            </Field>
          )}
          <Field label="Email address">
            <input
              type="email"
              className="input mt-1"
              autoComplete="email"
              inputMode="email"
              autoFocus={autoFocus}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={onEnter(() => requestCode(intent === 'register'))}
              placeholder="you@example.com"
            />
          </Field>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <button
            type="button"
            className="btn-primary w-full justify-center gap-2"
            disabled={busy || (blocked && resendIn > 0)}
            onClick={() => requestCode(intent === 'register')}
          >
            <Mail className="h-4 w-4" />
            {busy ? 'Please wait…' : 'Continue with email'}
          </button>
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            We'll email you a 6-digit code. No password needed.
          </p>
        </>
      )}

      {/* ── Step 2 (new email only): confirm account creation ── */}
      {step === 'confirm_new' && (
        <>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            <p className="font-semibold">No account found for {cleanEmail}</p>
            <p className="mt-1">
              Want to create a new account with this email? We'll send a 6-digit code to verify it's yours.
            </p>
          </div>
          <Field label="Your name (optional)">
            <input
              className="input mt-1"
              autoComplete="name"
              value={fullName}
              maxLength={80}
              onChange={(e) => setFullName(e.target.value)}
              onKeyDown={onEnter(() => requestCode(true))}
              placeholder="Full name"
              autoFocus
            />
          </Field>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-ghost flex-1 justify-center border border-slate-200 dark:border-slate-700"
              disabled={busy}
              onClick={startOver}
            >
              Use another email
            </button>
            <button
              type="button"
              className="btn-primary flex-1 justify-center"
              disabled={busy || (blocked && resendIn > 0)}
              onClick={() => requestCode(true)}
            >
              {busy ? 'Sending…' : 'Create account'}
            </button>
          </div>
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            By continuing you agree to our{' '}
            <Link to="/terms" target="_blank" className="underline">Terms</Link> and{' '}
            <Link to="/privacy" target="_blank" className="underline">Privacy Policy</Link>.
          </p>
        </>
      )}

      {/* ── Step 3: enter the code ── */}
      {step === 'otp' && (
        <>
          <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <p>
              {isNew ? 'To create your account, enter' : 'Enter'} the 6-digit code we sent to{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-100">{cleanEmail}</span>.
              It expires in 5 minutes.
            </p>
          </div>
          {info && (
            <p className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">
              {info}
            </p>
          )}
          <Field label="Verification code">
            <input
              ref={codeRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="input mt-1 text-center font-mono text-lg tracking-[0.5em]"
              placeholder="••••••"
              value={code}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                setCode(v);
                if (v.length === 6 && !busy) void verify(v); // auto-submit on 6th digit
              }}
              onKeyDown={onEnter(() => verify())}
            />
          </Field>
          {error && <ErrorBanner>{error}</ErrorBanner>}
          <button
            type="button"
            className="btn-primary w-full justify-center"
            disabled={busy || code.length !== 6}
            onClick={() => verify()}
          >
            {busy ? 'Verifying…' : isNew ? 'Verify and create account' : 'Verify and sign in'}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              onClick={startOver}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Change email
            </button>
            <button
              type="button"
              className="font-semibold text-brand-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline dark:text-brand-400"
              disabled={resendIn > 0 || busy}
              onClick={() => requestCode(isNew)}
            >
              {resendIn > 0 ? `Resend code in ${fmtWait(resendIn)}` : 'Resend code'}
            </button>
          </div>
          {sendsLeft !== null && sendsLeft <= 3 && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {sendsLeft === 0
                ? 'No more codes can be sent to this email today.'
                : `${sendsLeft} more ${sendsLeft === 1 ? 'code' : 'codes'} can be sent to this email today.`}
            </p>
          )}
        </>
      )}
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <label className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
    {children}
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
