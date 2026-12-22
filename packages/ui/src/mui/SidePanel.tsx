import { type ReactNode } from 'react';
import {
  Drawer, Stack, Typography, IconButton, Box,
  type DrawerProps,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/esm/CloseRounded';

export interface SidePanelProps extends Omit<DrawerProps, 'open' | 'onClose' | 'title' | 'anchor'> {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned header action (e.g. a status chip). */
  headerAction?: ReactNode;
  /** Slot rendered at the bottom of the panel. Use for primary actions. */
  footer?: ReactNode;
  /** Width in px (default 420). */
  width?: number;
  /** Which edge the panel slides from (default "right"). */
  anchor?: 'right' | 'left';
}

/**
 * Right-anchored slide-over panel for workflows too long for a Modal but still
 * contextual. Project rule: never wrap a slide-over in an overflow-hidden
 * ancestor (clipped dropdowns inside it).
 */
export const SidePanel = ({
  open, onClose, title, subtitle, headerAction, footer, width = 420, anchor = 'right',
  children, ...rest
}: SidePanelProps) => (
  <Drawer
    anchor={anchor}
    open={open}
    onClose={onClose}
    PaperProps={{ sx: { width, maxWidth: '100vw', display: 'flex', flexDirection: 'column' } }}
    {...rest}
  >
    <Stack
      direction="row"
      alignItems="flex-start"
      justifyContent="space-between"
      gap={2}
      sx={{ px: 3, py: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}
    >
      <Stack flex={1} minWidth={0}>
        {title && <Typography variant="h4" sx={{ fontWeight: 700 }}>{title}</Typography>}
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" alignItems="center" gap={1}>
        {headerAction}
        <IconButton onClick={onClose} size="small" aria-label="Close">
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>
    </Stack>
    <Box sx={{ p: 3, flex: 1, overflow: 'auto' }}>
      {children}
    </Box>
    {footer && (
      <Box sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        {footer}
      </Box>
    )}
  </Drawer>
);
