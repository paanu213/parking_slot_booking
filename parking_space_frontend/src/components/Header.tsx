import { useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/store/theme';
import { cn } from '@/lib/cn';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { ProfileMenu } from '@/components/ProfileMenu';
import { useAutoHideHeader } from '@/hooks/useAutoHideHeader';

export const Header = () => {
  const { theme, toggle } = useTheme();
  const ref = useRef<HTMLElement>(null);
  const hidden = useAutoHideHeader(ref);
  return (
    <header
      ref={ref}
      className={cn(
        'sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md transition-transform duration-300 motion-reduce:transition-none dark:border-slate-800/70 dark:bg-slate-950/80',
        hidden && '-translate-y-full',
      )}
    >
      <div className="mx-auto flex h-20 max-w-6xl items-center gap-4 px-3 sm:px-4 sm:gap-8">
        {/* LEFT: brand — logo + wordmark text */}
        <Link to="/" className="flex items-center gap-2 sm:gap-3" aria-label={BRAND_NAME}>
          <img
            src={LOGO_URL}
            alt=""
            className="h-14 w-auto object-contain"
            loading="eager"
            decoding="async"
          />
          <span className="hidden font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:inline">
            {BRAND_NAME}
          </span>
        </Link>

        {/* Center nav */}
        <nav className="flex items-center gap-1 text-sm">
          <NavLink
            to="/spaces"
            className={({ isActive }) =>
              cn(
                'rounded-lg px-3 py-1.5 transition',
                'hover:bg-slate-100 dark:hover:bg-slate-800',
                isActive && 'bg-slate-100 font-semibold dark:bg-slate-800',
              )
            }
          >
            Explore
          </NavLink>
          <NavLink
            to="/list-your-space"
            className={({ isActive }) =>
              cn(
                'rounded-lg px-3 py-1.5 transition',
                'hover:bg-slate-100 dark:hover:bg-slate-800',
                isActive && 'bg-slate-100 font-semibold dark:bg-slate-800',
              )
            }
          >
            List your space
          </NavLink>
        </nav>

        {/* Spacer pushes profile cluster to right */}
        <div className="flex-1" />

        {/* RIGHT: theme toggle + profile */}
        <button
          type="button"
          onClick={toggle}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        <ProfileMenu />
      </div>
    </header>
  );
};
