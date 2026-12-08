import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Sun, Moon, Menu } from 'lucide-react';
import { useTheme } from '@/store/theme';
import { cn } from '@/lib/cn';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';
import { ProfileMenu } from '@/components/ProfileMenu';
import { MobileNavDrawer } from '@/components/MobileNavDrawer';
import { useAutoHideHeader } from '@/hooks/useAutoHideHeader';

const DESKTOP_NAV = [
  { to: '/spaces',          label: 'Explore' },
  { to: '/list-your-space', label: 'List your space' },
  { to: '/qr-calling',      label: 'QR Calling' },
  { to: '/help',            label: 'Help' },
];

export const Header = () => {
  const { theme, toggle } = useTheme();
  const ref = useRef<HTMLElement>(null);
  const hidden = useAutoHideHeader(ref);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header
        ref={ref}
        className={cn(
          'sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md transition-transform duration-300 motion-reduce:transition-none dark:border-slate-800/70 dark:bg-slate-950/80',
          hidden && '-translate-y-full',
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:h-20 sm:gap-6 sm:px-4">
          {/* LEFT: brand — logo + wordmark */}
          <Link to="/" className="flex items-center gap-2 sm:gap-3" aria-label={BRAND_NAME}>
            <img
              src={LOGO_URL}
              alt=""
              className="h-10 w-auto object-contain sm:h-14"
              loading="eager"
              decoding="async"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
              {BRAND_NAME}
            </span>
          </Link>

          {/* Desktop nav — hidden on mobile */}
          <nav className="hidden items-center gap-1 text-sm sm:flex" aria-label="Primary">
            {DESKTOP_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-1.5 transition',
                    'hover:bg-slate-100 dark:hover:bg-slate-800',
                    isActive && 'bg-slate-100 font-semibold dark:bg-slate-800',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Spacer pushes right-side cluster */}
          <div className="flex-1" />

          {/* RIGHT: theme toggle (desktop), profile (desktop), hamburger (mobile) */}
          <button
            type="button"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="hidden h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:inline-flex"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Desktop profile dropdown */}
          <div className="hidden sm:block">
            <ProfileMenu />
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 sm:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      <MobileNavDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
};
