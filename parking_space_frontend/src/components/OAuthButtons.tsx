import { API_URL } from '@/lib/config';
import { cn } from '@/lib/cn';

/**
 * Resolve where to send the user *after* login — the page they actually wanted,
 * not the auth page they're standing on. If we're on /login (or /register), that
 * route carries the real intent in its own `?returnTo=`, so prefer that; else use
 * the current path. Restrict to safe same-site relative paths (no protocol-relative
 * `//host`, no absolute URLs) to prevent open-redirects, and never loop back to an
 * auth page.
 */
const safePath = (candidate: string): string => {
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\')) return '/';
  if (/^\/(login|register)(\/|\?|#|$)/.test(candidate)) return '/';
  return candidate;
};

const resolvePostLoginPath = (): string => {
  const { pathname, search, hash } = window.location;
  const inner = new URLSearchParams(search).get('returnTo');
  return safePath(inner ?? `${pathname}${search}${hash}`);
};

/**
 * Secondary sign-in option (email code is primary). Google only.
 * `returnTo` overrides where the user lands afterwards (used by the inline
 * sign-in gate on the List-your-space and QR order forms).
 */
export const OAuthButtons = ({
  className,
  returnTo,
  divider = true,
  dividerBg = 'bg-white dark:bg-slate-950',
}: {
  className?: string;
  returnTo?: string;
  divider?: boolean;
  /** Background behind the "or" label; must match the surface it sits on. */
  dividerBg?: string;
}) => {
  const goGoogle = () => {
    const target = encodeURIComponent(returnTo ? safePath(returnTo) : resolvePostLoginPath());
    const origin = encodeURIComponent(window.location.origin);
    window.location.href = `${API_URL}/auth/google?portal=customer&returnTo=${target}&origin=${origin}`;
  };

  return (
    <div className={cn('space-y-2', className)}>
      {divider && (
        <div className="relative my-4 text-center">
          <span className={cn('relative z-10 px-2 text-xs uppercase tracking-wide text-slate-400', dividerBg)}>
            or
          </span>
          <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200 dark:bg-slate-800" />
        </div>
      )}
      <button
        type="button"
        onClick={goGoogle}
        className="btn-ghost w-full justify-center gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <GoogleMark className="h-4 w-4" />
        Continue with Google
      </button>
    </div>
  );
};

const GoogleMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
