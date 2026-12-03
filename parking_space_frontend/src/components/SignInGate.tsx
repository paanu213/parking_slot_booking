import { Link } from 'react-router-dom';
import { LogIn, UserPlus } from 'lucide-react';
import { startGoogleLogin } from '@/lib/googleLogin';

/**
 * Sign-in prompt shown in front of forms that need an account (List your space,
 * QR sticker order). Offers all three paths so the visitor isn't forced down a
 * single provider: Google (one tap), a fresh email account, or an existing one.
 *
 * `returnTo` is a same-site path (and optional #hash). It's used three ways:
 *  - startGoogleLogin passes it through the OAuth round trip,
 *  - the Create account / Sign in links pass it as ?returnTo= so those pages
 *    bring the visitor back to this form after they're done.
 */
export const SignInGate = ({
  title = 'Sign in to unlock this form',
  description = 'Your request is linked to your account so our team can reach you.',
  returnTo,
}: {
  title?: string;
  description?: string;
  returnTo: string;
}) => {
  const q = `?returnTo=${encodeURIComponent(returnTo)}`;

  return (
    <div className="rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 p-5 dark:border-brand-500/40 dark:bg-brand-500/10">
      <div className="flex items-start gap-3">
        <span className="icon-tile h-11 w-11 shrink-0 bg-white text-brand-600 shadow ring-1 ring-brand-100 dark:bg-slate-900 dark:ring-slate-700">
          <LogIn className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-2">
        <button
          type="button"
          onClick={() => startGoogleLogin(returnTo)}
          className="btn-primary w-full justify-center gap-2"
        >
          <LogIn className="h-4 w-4" /> Continue with Google
        </button>
        <Link
          to={`/register${q}`}
          className="btn-ghost w-full justify-center gap-2 border border-brand-300 bg-white text-brand-700 hover:bg-brand-50 dark:border-brand-500/40 dark:bg-slate-900 dark:text-brand-300 dark:hover:bg-brand-500/10"
        >
          <UserPlus className="h-4 w-4" /> Create a new account
        </Link>
      </div>

      <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
        Already have an account?{' '}
        <Link to={`/login${q}`} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">
          Sign in
        </Link>
      </p>
    </div>
  );
};
