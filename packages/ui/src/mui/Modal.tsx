import { type ReactNode } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  IconButton, Stack, Typography,
  type DialogProps,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/esm/CloseRounded';

export interface ModalProps extends Omit<DialogProps, 'open' | 'onClose' | 'title'> {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Buttons rendered in the sticky footer. Omit for a borderless dialog. */
  footer?: ReactNode;
  /** Hide the close (×) button in the header. Default: shown. */
  hideCloseButton?: boolean;
}

/**
 * Centered modal dialog. Use for short, focused flows (confirm, quick edit,
 * single-step form). For longer side-panel workflows, use SidePanel instead.
 */
export const Modal = ({
  open, onClose, title, subtitle, footer, hideCloseButton, children, maxWidth = 'sm', ...rest
}: ModalProps) => (
  <Dialog open={open} onClose={onClose} maxWidth={maxWidth} fullWidth {...rest}>
    {(title || !hideCloseButton) && (
      <DialogTitle sx={{ pb: subtitle ? 0 : 1 }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
          <Stack>
            {title && <Typography variant="h3" sx={{ fontWeight: 700 }}>{title}</Typography>}
            {subtitle && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {subtitle}
              </Typography>
            )}
          </Stack>
          {!hideCloseButton && (
            <IconButton onClick={onClose} size="small" edge="end" aria-label="Close">
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
      </DialogTitle>
    )}
    <DialogContent dividers={!!footer}>{children}</DialogContent>
    {footer && <DialogActions sx={{ px: 3, py: 2 }}>{footer}</DialogActions>}
  </Dialog>
);
