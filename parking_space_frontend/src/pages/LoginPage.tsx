import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/store/auth';
import { EmailOtpForm } from '@/components/EmailOtpForm';
import { OAuthButtons } from '@/components/OAuthButtons';

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'Could not finish Google sign-in. Please try again.',
  wrong_portal:   'That Google account belongs to a different portal. Use the customer site.',
  inactive:       'Your account is inactive. Contact support.',
};

/** Same-site path to return to after auth (no open redirects, no auth-page loops). */
export const useSafeReturnTo = () => {
  const [params] = useSearchParams();
  const raw = params.get('returnTo');
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
  if (/^\/(login|register)(\/|\?|#|$)/.test(raw)) return '/';
  return raw;
};

/**
 * Sign in with a one-time email code (primary) or Google (secondary).
 * An email with no account gets offered a new account right here, so this page
 * also covers sign-up.
 */
export const LoginPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const user = useAuth((s) => s.user);
  const returnTo = useSafeReturnTo();
  const [oauthError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null;
  });

  useEffect(() => {
    if (user) nav(returnTo, { replace: true });
  }, [user, returnTo, nav]);

  const rt = params.get('returnTo');

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">Sign in</h1>
      <p className="mt-1 text-sm text-slate-500">
        Manage bookings, QR orders and saved spots. New here? Just enter your email to get started.
      </p>

      {oauthError && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {oauthError}
        </p>
      )}

      <EmailOtpForm intent="login" autoFocus className="mt-6" />

      <OAuthButtons className="mt-2" />

      <p className="mt-6 text-center text-sm text-slate-500">
        New here?{' '}
        <Link
          to={`/register${rt ? `?returnTo=${encodeURIComponent(rt)}` : ''}`}
          className="font-semibold text-brand-600"
        >
          Create account
        </Link>
      </p>
    </main>
  );
};
