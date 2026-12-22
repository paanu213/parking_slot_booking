import { useState, type ReactNode } from 'react';
import {
  AppBar, Toolbar, Box, Drawer, IconButton, Stack,
  List, ListItemButton, ListItemIcon, ListItemText, Typography,
  Divider, useMediaQuery, useTheme,
} from '@mui/material';
import MenuRoundedIcon from '@mui/icons-material/esm/MenuRounded';
import CloseRoundedIcon from '@mui/icons-material/esm/CloseRounded';

export interface NavItem {
  key: string;
  label: string;
  icon?: ReactNode;
  /** Visual badge (e.g. unread count) at the right of the item. */
  badge?: ReactNode;
  /** When true, renders as the active item. */
  active?: boolean;
  onClick?: () => void;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export interface AppShellProps {
  /** Brand block shown at the sidebar top. Typically <Logo />. */
  brand: ReactNode;
  /** Sidebar navigation. Flat list or grouped. */
  nav: NavItem[] | NavGroup[];
  /** Right-aligned header content (search, notifications, avatar, theme toggle). */
  headerRight?: ReactNode;
  /** Optional left-of-right header content (centered search for example). */
  headerCenter?: ReactNode;
  /** Sidebar width in px (default 240). */
  sidebarWidth?: number;
  /** Footer block in the sidebar — e.g. "Upgrade to Premium" CTA. */
  sidebarFooter?: ReactNode;
  children: ReactNode;
}

const isGroup = (x: NavItem | NavGroup): x is NavGroup => 'items' in x;

const SidebarBody = ({
  brand, nav, sidebarFooter, onNavigate,
}: { brand: ReactNode; nav: AppShellProps['nav']; sidebarFooter?: ReactNode; onNavigate: () => void }) => {
  const groups: NavGroup[] = nav.length > 0 && isGroup(nav[0] as NavItem | NavGroup)
    ? (nav as NavGroup[])
    : [{ items: nav as NavItem[] }];
  return (
    <Stack sx={{ height: '100%', bgcolor: 'background.paper' }}>
      <Box sx={{ px: 2.5, py: 2.5 }}>{brand}</Box>
      <Divider sx={{ mx: 2 }} />
      <Box sx={{ flex: 1, overflow: 'auto', px: 1.5, py: 2 }}>
        {groups.map((g, gi) => (
          <Stack key={gi} spacing={0.25} sx={{ mb: 2 }}>
            {g.label && (
              <Typography
                variant="overline" color="text.secondary"
                sx={{ px: 1.5, pb: 0.5 }}
              >
                {g.label}
              </Typography>
            )}
            <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
              {g.items.map((item) => (
                <ListItemButton
                  key={item.key}
                  selected={item.active}
                  onClick={() => { item.onClick?.(); onNavigate(); }}
                  sx={{
                    borderRadius: 2,
                    py: 1, px: 1.5,
                    '&.Mui-selected': {
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
                      '& .MuiListItemIcon-root': { color: 'primary.contrastText' },
                      '&:hover': { bgcolor: 'primary.dark' },
                    },
                  }}
                >
                  {item.icon && (
                    <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                      {item.icon}
                    </ListItemIcon>
                  )}
                  <ListItemText
                    primary={item.label}
                    primaryTypographyProps={{ fontSize: '0.875rem', fontWeight: 500 }}
                  />
                  {item.badge}
                </ListItemButton>
              ))}
            </List>
          </Stack>
        ))}
      </Box>
      {sidebarFooter && <Box sx={{ p: 2 }}>{sidebarFooter}</Box>}
    </Stack>
  );
};

/**
 * Full app chrome: sticky header + persistent sidebar (collapses to a drawer
 * under md). The main area scrolls inside; the header stays put.
 */
export const AppShell = ({
  brand, nav, headerRight, headerCenter, sidebarWidth = 240, sidebarFooter, children,
}: AppShellProps) => {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebar = (
    <SidebarBody
      brand={brand}
      nav={nav}
      sidebarFooter={sidebarFooter}
      onNavigate={() => setMobileOpen(false)}
    />
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Persistent sidebar on desktop */}
      {isDesktop && (
        <Box
          component="nav"
          sx={{
            width: sidebarWidth,
            flexShrink: 0,
            borderRight: '1px solid',
            borderColor: 'divider',
            position: 'sticky',
            top: 0,
            height: '100vh',
          }}
        >
          {sidebar}
        </Box>
      )}

      {/* Mobile drawer */}
      {!isDesktop && (
        <Drawer
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          PaperProps={{ sx: { width: sidebarWidth } }}
        >
          {sidebar}
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          color="transparent"
          elevation={0}
          sx={{
            bgcolor: 'background.paper',
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Toolbar sx={{ gap: 2, minHeight: '64px !important' }}>
            {!isDesktop && (
              <IconButton
                onClick={() => setMobileOpen(true)}
                edge="start"
                aria-label="Open navigation"
              >
                <MenuRoundedIcon />
              </IconButton>
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>{headerCenter}</Box>
            <Stack direction="row" alignItems="center" spacing={1}>
              {headerRight}
            </Stack>
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3 } }}>
          {children}
        </Box>
      </Box>
    </Box>
  );
};

/** Close button exported for callers that want to build their own drawer heads. */
export { CloseRoundedIcon as CloseIcon };
