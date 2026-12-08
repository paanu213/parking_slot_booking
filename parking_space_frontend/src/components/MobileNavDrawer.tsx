import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  X, Compass, Building2, Handshake, QrCode, HelpCircle,
  UserCircle2, Car, Package, Heart, CalendarCheck, Receipt, Settings,
  LogIn, UserPlus, LogOut, Sun, Moon, Sparkles,
} from 'lucide-react';
import { Avatar, gradientFor } from '@ps/ui';
import { useAuth } from '@/store/auth';
import { useTheme } from '@/store/theme';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/components/Toast';

type NavItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
};

const PRIMARY_NAV: NavItem[] = [
  { to: '/spaces',          label: 'Explore spaces', icon: Compass,   description: 'Find parking near you' },
  { to: '/list-your-space', label: 'List your space', icon: Building2, description: 'Earn from your parking' },
  { to: '/become-partner',  label: 'Become a partner', icon: Handshake, description: 'Join our service network' },
  { to: '/qr-calling',      label: 'QR Calling sticker', icon: QrCode, description: 'Private contact for your vehicle' },
  { to: '/help',            label: 'Help & support',    icon: HelpCircle, description: 'FAQs and contact' },
];

const USER_NAV: NavItem[] = [
  { to: '/profile',      label: 'My profile',        icon: UserCircle2, description: 'Name, contact, preferences' },
  { to: '/vehicles',     label: 'My vehicles',       icon: Car,         description: 'Scan-to-call & emergency card' },
  { to: '/qr-orders',    label: 'QR sticker orders', icon: Package,     description: 'Order & payment history' },
  { to: '/saved',        label: 'Saved spaces',      icon: Heart,       description: 'Spaces you bookmarked' },
  { to: '/bookings',     label: 'My bookings',       icon: CalendarCheck, description: 'Upcoming and past' },
  { to: '/transactions', label: 'Transactions',      icon: Receipt,     description: 'All payments, across services' },
  { to: '/settings',     label: 'Settings',          icon: Settings,    description: 'Appearance & security' },
];

export const MobileNavDrawer = ({
  open, onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const { user, logout: clearSession } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();

  // Build a returnTo for sign-in/up so users land back where they were.
  const authReturnTo =
    loc.pathname === '/login' || loc.pathname === '/register'
      ? ''
      : `?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    // Lock body scroll while the drawer is open.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch { /* best-effort */ }
    clearSession();
    qc.clear();
    onClose();
    toast.info('Signed out', 'See you soon.');
    nav('/', { replace: true });
  };

  const displayName = user?.fullName ?? 'Guest';
  const accentGradient = gradientFor(displayName);

  return (
    <div
      className={cn(
        'fixed inset-0 z-[60] sm:hidden',
        open ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={cn(
          'absolute inset-0 bg-slate-950/40 backdrop-blur-sm transition-opacity duration-200',
          open ? 'opacity-100' : 'opacity-0',
        )}
        aria-hidden
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-label="Navigation menu"
        className={cn(
          'absolute inset-y-0 right-0 flex h-full w-[min(88vw,380px)] flex-col',
          'bg-white shadow-2xl dark:bg-slate-950',
          'transition-transform duration-300 ease-out motion-reduce:transition-none',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Account hero */}
        <div className="relative overflow-hidden">
          <div
            aria-hidden
            className={cn(
              'absolute inset-0 bg-gradient-to-br opacity-95',
              user ? accentGradient : 'from-slate-600 via-slate-700 to-slate-900',
            )}
          />
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(255,255,255,0.35),transparent_60%)]" />
          <div className="relative flex items-start gap-3 p-5 pr-14 text-white">
            <Avatar name={displayName} src={user?.avatarUrl ?? null} size="lg" status={user ? 'online' : null} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate font-display text-base font-semibold">{displayName}</p>
                {user && <Sparkles className="h-3.5 w-3.5 opacity-80" />}
              </div>
              <p className="truncate text-xs text-white/85">{user?.email ?? 'Not signed in'}</p>
              {user ? (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-white/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Active
                </span>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    to={`/login${authReturnTo}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-100 transition"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Sign in
                  </Link>
                  <Link
                    to={`/register${authReturnTo}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/30 hover:bg-white/25 transition"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur hover:bg-white/25 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <nav className="flex-1 overflow-y-auto overscroll-contain">
          <SectionLabel>Explore</SectionLabel>
          <ul className="px-2 pb-2">
            {PRIMARY_NAV.map((l) => (
              <DrawerLink key={l.to} item={l} onClick={onClose} active={loc.pathname === l.to} />
            ))}
          </ul>

          {user && (
            <>
              <div className="mx-5 border-t border-slate-200/70 dark:border-slate-800/70" />
              <SectionLabel>Your account</SectionLabel>
              <ul className="px-2 pb-2">
                {USER_NAV.map((l) => (
                  <DrawerLink key={l.to} item={l} onClick={onClose} active={loc.pathname === l.to} />
                ))}
              </ul>
            </>
          )}

          <div className="mx-5 border-t border-slate-200/70 dark:border-slate-800/70" />
          <SectionLabel>Preferences</SectionLabel>
          <div className="px-2 pb-3">
            <ThemeToggleRow theme={theme} onToggle={toggleTheme} />
          </div>
        </nav>

        {/* Footer: sign out (if signed in) */}
        {user && (
          <div className="border-t border-slate-200/70 p-3 dark:border-slate-800/70">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 transition"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 ring-1 ring-rose-500/20">
                <LogOut className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold">Sign out</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="px-5 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
    {children}
  </p>
);

const DrawerLink = ({
  item, onClick, active,
}: {
  item: NavItem;
  onClick: () => void;
  active: boolean;
}) => (
  <li>
    <Link
      to={item.to}
      onClick={onClick}
      className={cn(
        'group flex items-start gap-3 rounded-xl px-3 py-2.5 transition',
        active
          ? 'bg-brand-50 dark:bg-brand-500/10'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 transition',
          active
            ? 'bg-brand-500/15 text-brand-600 ring-brand-200/70 dark:text-brand-300 dark:ring-brand-500/30'
            : 'bg-slate-100 text-slate-600 ring-slate-200/70 group-hover:bg-brand-500/10 group-hover:text-brand-600 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700/70',
        )}
      >
        <item.icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn(
          'block text-sm font-semibold',
          active
            ? 'text-brand-700 dark:text-brand-300'
            : 'text-slate-900 dark:text-slate-100',
        )}>
          {item.label}
        </span>
        {item.description && (
          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
            {item.description}
          </span>
        )}
      </span>
    </Link>
  </li>
);

const ThemeToggleRow = ({
  theme, onToggle,
}: {
  theme: 'light' | 'dark';
  onToggle: () => void;
}) => (
  <button
    type="button"
    onClick={onToggle}
    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition"
  >
    <span className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 ring-1 ring-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700/70">
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </span>
      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {theme === 'dark' ? 'Light mode' : 'Dark mode'}
      </span>
    </span>
    <span
      aria-hidden
      className={cn(
        'relative inline-flex h-5 w-9 items-center rounded-full transition',
        theme === 'dark' ? 'bg-brand-600' : 'bg-slate-300',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow transition',
          theme === 'dark' ? 'translate-x-4' : 'translate-x-1',
        )}
      />
    </span>
  </button>
);
