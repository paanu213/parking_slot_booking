import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  AppShell as DsAppShell,
  Box, Stack, Typography, IconButton,
  ToastProvider,
  type NavItem,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import DashboardRoundedIcon from '@mui/icons-material/esm/DashboardRounded';
import PlaceRoundedIcon from '@mui/icons-material/esm/PlaceRounded';
import InboxRoundedIcon from '@mui/icons-material/esm/InboxRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/esm/EventAvailableRounded';
import PercentRoundedIcon from '@mui/icons-material/esm/PercentRounded';
import PersonRoundedIcon from '@mui/icons-material/esm/PersonRounded';
import LightModeRoundedIcon from '@mui/icons-material/esm/LightModeRounded';
import DarkModeRoundedIcon from '@mui/icons-material/esm/DarkModeRounded';
import { ProfileMenu } from '@/components/ProfileMenu';
import { useTheme } from '@/store/theme';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';

type NavDef = { to: string; label: string; icon: React.ReactNode; vendorOnly?: boolean };

/**
 * Side-nav for the vendor panel. Entries flagged `vendorOnly: true` are
 * hidden for lead-only users (those who can access the portal through a
 * pending listing request but don't have an approved Vendor row yet).
 * Leads only see what applies to them: their submissions and their profile.
 */
const NAV: NavDef[] = [
  { to: '/',            label: 'Dashboard',       icon: <DashboardRoundedIcon fontSize="small" />,      vendorOnly: true },
  { to: '/spaces',      label: 'Parking Spaces',  icon: <PlaceRoundedIcon fontSize="small" />,          vendorOnly: true },
  { to: '/my-requests', label: 'My Requests',     icon: <InboxRoundedIcon fontSize="small" /> },
  { to: '/bookings',    label: 'Bookings',        icon: <EventAvailableRoundedIcon fontSize="small" />, vendorOnly: true },
  { to: '/commissions', label: 'Commissions',     icon: <PercentRoundedIcon fontSize="small" />,        vendorOnly: true },
  { to: '/profile',     label: 'Profile',         icon: <PersonRoundedIcon fontSize="small" /> },
];

const Brand = () => (
  <Stack
    component={Link}
    to="/"
    direction="row"
    alignItems="center"
    spacing={1}
    sx={{ textDecoration: 'none', color: 'text.primary' }}
    aria-label={`${BRAND_NAME} Vendor Portal`}
  >
    <Box
      component="img"
      src={LOGO_URL}
      alt=""
      sx={{ height: 32, width: 'auto', objectFit: 'contain' }}
      loading="eager"
    />
    <Stack sx={{ lineHeight: 1.1 }}>
      <Typography variant="subtitle2" fontWeight={700}>{BRAND_NAME}</Typography>
      <Typography variant="caption" color="text.secondary">Vendor Portal</Typography>
    </Stack>
  </Stack>
);

const ShellBody = ({ children }: { children: React.ReactNode }) => {
  const nav = useNavigate();
  const loc = useLocation();
  const { theme, toggle } = useTheme();
  const user = useAuth((s) => s.user);
  const isLeadOnly = Boolean(user && user.role !== 'VENDOR');

  const items: NavItem[] = NAV
    .filter((n) => !(isLeadOnly && n.vendorOnly))
    .map((n) => ({
      key: n.to,
      label: n.label,
      icon: n.icon,
      active: n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to),
      onClick: () => nav(n.to),
    }));

  return (
    <DsAppShell
      brand={<Brand />}
      nav={items}
      sidebarWidth={248}
      headerRight={
        <Stack direction="row" alignItems="center" spacing={1}>
          <IconButton
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            size="small"
          >
            {theme === 'dark' ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
          </IconButton>
          <ProfileMenu />
        </Stack>
      }
    >
      {children}
    </DsAppShell>
  );
};

/**
 * Wraps the authenticated vendor portal: MUI AppShell (sidebar + header) with
 * the vendor nav, brand block, theme toggle and profile menu in the header.
 */
export const AppShell = ({ children }: { children: React.ReactNode }) => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <ShellBody>{children}</ShellBody>
    </ToastProvider>
  </DesignSystemProvider>
);
