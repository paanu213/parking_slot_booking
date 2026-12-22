import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { UserDTO } from '@ps/types';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { EmailOtpForm } from '@/components/EmailOtpForm';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'No parking owner account exists for that Google email. Create one with your email below, then you can use Google too.',
  wrong_portal:   'That Google account is registered but not as a parking owner. Use the matching portal instead.',
  inactive:       'Your account is inactive or suspended. Contact support.',
  no_listing:     'No listing request found for that account. Submit your parking space on autosahay.com first.',
};

/** Same rule as the backend: a vendor profile OR at least one listing request. */
export const canUseVendorPortal = (u: UserDTO) => u.canAccessVendorPortal ?? u.role === 'VENDOR';

/** Only same-app relative paths; never back to /login itself. */
export const useSafeReturnTo = () => {
  const [params] = useSearchParams();
  const raw = params.get('returnTo');
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
  if (/^\/(login|register)([?#]|$)/.test(raw)) return '/';
  return raw;
};

export const GoogleButton = ({ returnTo }: { returnTo: string }) => (
  <button
    type="button"
    onClick={() => {
      const origin = encodeURIComponent(window.location.origin);
      window.location.href = `${API_BASE}/auth/google?portal=vendor&returnTo=${encodeURIComponent(returnTo)}&origin=${origin}`;
    }}
    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
  >
    <GoogleIcon />
    Continue with Google
  </button>
);

export const Divider = () => (
  <div className="relative my-1 text-center">
    <span className="relative z-10 bg-white px-2 text-xs uppercase text-slate-400 dark:bg-slate-900">or</span>
    <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-700" />
  </div>
);

export const LoginPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const { user, loading } = useAuth();
  const returnTo = useSafeReturnTo();
  const [oauthError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null;
  });

  useEffect(() => {
    if (!loading && user && canUseVendorPortal(user)) nav(returnTo, { replace: true });
  }, [user, loading, returnTo, nav]);

  const onSignedIn = (u: UserDTO) => {
    if (!canUseVendorPortal(u)) return 'This portal is for parking owners only.';
    setSession(u);
    nav(returnTo, { replace: true });
    return null;
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <img src={LOGO_URL} alt={BRAND_NAME} className="h-12 w-auto object-contain" loading="eager" decoding="async" />
          <h1 className="text-2xl font-bold">Vendor Portal</h1>
          <p className="text-sm text-slate-500">Sign in to manage your parking spaces</p>
        </div>

        <div className="card space-y-4 p-6">
          {oauthError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-300">
              {oauthError}
            </p>
          )}
          <EmailOtpForm portal="vendor" allowCreate onSuccess={onSignedIn} autoFocus />
          <Divider />
          <GoogleButton returnTo={returnTo} />
        </div>

        <p className="mt-4 text-center text-sm text-slate-500">
          New parking owner?{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
};

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
