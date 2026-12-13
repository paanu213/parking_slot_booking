import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Stack, Typography, Divider, Menu,
} from '@ps/ui/mui';
import { ListItemButton, ListItemIcon, ListItemText, Switch } from '@mui/material';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/esm/KeyboardArrowDownRounded';
import PersonRoundedIcon from '@mui/icons-material/esm/PersonRounded';
import LogoutRoundedIcon from '@mui/icons-material/esm/LogoutRounded';
import LightModeRoundedIcon from '@mui/icons-material/esm/LightModeRounded';
import DarkModeRoundedIcon from '@mui/icons-material/esm/DarkModeRounded';
import BusinessRoundedIcon from '@mui/icons-material/esm/BusinessRounded';
import { Avatar } from '@ps/ui';
import { useAuth } from '@/store/auth';
import { useTheme } from '@/store/theme';
import { api } from '@/lib/api';

/**
 * Vendor profile dropdown — opens as an MUI Menu anchored to the trigger.
 * The Menu portals to <body> so it escapes any overflow-hidden ancestor.
 */
export const ProfileMenu = () => {
  const { user, logout: clearSession } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const nav = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);
  const close = () => setAnchor(null);

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* best-effort — local session is cleared regardless */
    }
    clearSession();
    close();
    window.location.href = '/';
  };

  const displayName = user?.fullName?.trim() || user?.email?.split('@')[0] || 'Vendor';
  // Guard against an empty first-token so the trigger never renders blank.
  const triggerName = displayName.split(' ')[0] || 'Account';

  return (
    <>
      <Box
        component="button"
        type="button"
        onClick={(e: React.MouseEvent<HTMLButtonElement>) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        sx={{
          display: 'inline-flex', alignItems: 'center', gap: 1,
          pl: 0.5, pr: 1, py: 0.5,
          borderRadius: 999,
          border: 'none', cursor: 'pointer',
          bgcolor: open ? 'action.hover' : 'transparent',
          transition: 'background-color 0.15s',
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        <Avatar name={displayName} src={user?.avatarUrl ?? null} size="sm" status={user ? 'online' : null} />
        {/* Matches the customer header: always show the role + name next
            to the avatar, on every screen size. */}
        <Stack sx={{ display: 'flex', alignItems: 'flex-start', lineHeight: 1.1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem' }}>
            Vendor
          </Typography>
          <Typography variant="body2" fontWeight={600} sx={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {triggerName}
          </Typography>
        </Stack>
        <KeyboardArrowDownRoundedIcon
          sx={{ fontSize: 18, color: 'text.secondary', transition: 'transform 0.15s', transform: open ? 'rotate(180deg)' : 'none' }}
        />
      </Box>

      <Menu
        anchorEl={anchor}
        open={open}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              mt: 1, width: 320,
              borderRadius: 2,
              border: 1, borderColor: 'divider',
              boxShadow: 6,
              overflow: 'hidden',
            },
          },
        }}
      >
        {/* Account hero — teal/emerald gradient panel.
            Every text node sets its own `color` explicitly: MUI Typography
            ignores a parent Stack's `sx.color` by default, which would
            otherwise render dark text invisibly against the gradient. */}
        <Box
          sx={{
            position: 'relative',
            p: 2,
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #14b8a6 0%, #0d9488 55%, #0f766e 100%)',
          }}
        >
          <Box
            aria-hidden
            sx={{
              position: 'absolute', inset: 0,
              background: 'radial-gradient(ellipse at top left, rgba(255,255,255,0.35), transparent 60%)',
              pointerEvents: 'none',
            }}
          />
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ position: 'relative' }}>
            <Avatar name={displayName} src={user?.avatarUrl ?? null} size="lg" status={user ? 'online' : null} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                variant="subtitle1"
                fontWeight={700}
                sx={{ color: '#ffffff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.2 }}
              >
                {displayName}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: 'rgba(255,255,255,0.85)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {user?.email ?? '-'}
              </Typography>
              <Box
                component="span"
                sx={{
                  mt: 0.75,
                  display: 'inline-flex', alignItems: 'center', gap: 0.5,
                  color: '#ffffff',
                  bgcolor: 'rgba(255,255,255,0.22)',
                  border: '1px solid rgba(255,255,255,0.35)',
                  borderRadius: 999,
                  px: 1, py: 0.25,
                  fontSize: '0.65rem', fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: '0.04em',
                }}
              >
                <BusinessRoundedIcon sx={{ fontSize: 12 }} /> Vendor workspace
              </Box>
            </Box>
          </Stack>
        </Box>

        {/* Profile link */}
        <Box sx={{ p: 0.75 }}>
          <ListItemButton
            onClick={() => { close(); nav('/profile'); }}
            sx={{ borderRadius: 1.5, py: 1.25, px: 1.5, gap: 1.5 }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <Box sx={{
                width: 36, height: 36, borderRadius: 1.5,
                bgcolor: 'action.hover', border: 1, borderColor: 'divider',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'text.secondary',
              }}>
                <PersonRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
            </ListItemIcon>
            <ListItemText
              primary="Business profile"
              secondary="Account, KYC, payout UPI"
              primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 600 }}
              secondaryTypographyProps={{ fontSize: '0.75rem' }}
            />
          </ListItemButton>
        </Box>

        <Divider />

        {/* Theme toggle */}
        <Box sx={{ p: 0.75 }}>
          <ListItemButton onClick={toggleTheme} sx={{ borderRadius: 1.5, py: 1.25, px: 1.5, gap: 1.5 }}>
            <ListItemIcon sx={{ minWidth: 36 }}>
              <Box sx={{
                width: 36, height: 36, borderRadius: 1.5,
                bgcolor: 'action.hover', border: 1, borderColor: 'divider',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'text.secondary',
              }}>
                {theme === 'dark'
                  ? <LightModeRoundedIcon sx={{ fontSize: 18 }} />
                  : <DarkModeRoundedIcon sx={{ fontSize: 18 }} />}
              </Box>
            </ListItemIcon>
            <ListItemText
              primary={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 600 }}
            />
            <Switch size="small" checked={theme === 'dark'} onChange={toggleTheme} />
          </ListItemButton>
        </Box>

        <Divider />

        {/* Sign out */}
        <Box sx={{ p: 0.75 }}>
          <ListItemButton
            onClick={handleLogout}
            sx={{
              borderRadius: 1.5, py: 1.25, px: 1.5, gap: 1.5,
              color: 'error.main',
              '&:hover': { bgcolor: 'error.lighter', '& .MuiTypography-root': { color: 'error.main' } },
            }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <Box sx={{
                width: 36, height: 36, borderRadius: 1.5,
                bgcolor: 'error.lighter', color: 'error.main',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <LogoutRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
            </ListItemIcon>
            <ListItemText
              primary="Sign out"
              primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 600, color: 'error.main' }}
            />
          </ListItemButton>
        </Box>
      </Menu>
    </>
  );
};

