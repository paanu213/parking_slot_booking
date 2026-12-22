import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { UserDTO } from '@ps/types';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { EmailOtpForm } from '@/components/EmailOtpForm';
import { Divider, GoogleButton, canUseVendorPortal, useSafeReturnTo } from './LoginPage';

/** New parking owner sign-up: name, optional mobile, email, then a 6-digit code. */
export const RegisterPage = () => {
  const nav = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const { user, loading } = useAuth();
  const returnTo = useSafeReturnTo();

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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <img src={LOGO_URL} alt={BRAND_NAME} className="h-12 w-auto object-contain" loading="eager" decoding="async" />
          <h1 className="text-2xl font-bold">Create parking owner account</h1>
          <p className="text-sm text-slate-500">List your parking spaces and manage bookings</p>
        </div>

        <div className="card space-y-4 p-6">
          <EmailOtpForm portal="vendor" intent="register" allowCreate onSuccess={onSignedIn} />
          <Divider />
          <GoogleButton returnTo={returnTo} />
        </div>

        <p className="mt-4 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
