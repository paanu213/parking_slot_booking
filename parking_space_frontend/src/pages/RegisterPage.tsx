import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/store/auth';
import { EmailOtpForm } from '@/components/EmailOtpForm';
import { OAuthButtons } from '@/components/OAuthButtons';
import { useSafeReturnTo } from '@/pages/LoginPage';

/**
 * Create an account with a one-time email code (primary) or Google (secondary).
 * If the email already has an account, the same code simply signs them in.
 */
export const RegisterPage = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const user = useAuth((s) => s.user);
  const returnTo = useSafeReturnTo();

  // Already signed in (back button, bookmark): go straight to the destination.
  useEffect(() => {
    if (user) nav(returnTo, { replace: true });
  }, [user, returnTo, nav]);

  const rt = params.get('returnTo');

  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">Create account</h1>
      <p className="mt-1 text-sm text-slate-500">
        Enter your email and we'll send a code to verify it. Takes less than a minute.
      </p>

      <EmailOtpForm intent="register" className="mt-6" />

      <OAuthButtons className="mt-2" />

      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link
          to={`/login${rt ? `?returnTo=${encodeURIComponent(rt)}` : ''}`}
          className="font-semibold text-brand-600"
        >
          Sign in
        </Link>
      </p>
    </main>
  );
};
