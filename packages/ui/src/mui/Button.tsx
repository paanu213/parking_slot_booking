import { forwardRef, type ElementType } from 'react';
import { Button as MuiButton, type ButtonProps as MuiButtonProps, CircularProgress } from '@mui/material';

/**
 * AutoSahay button. Thin wrapper over MUI's Button that adds:
 *  - a `loading` prop (replaces startIcon with a spinner + disables)
 *  - sensible `tone` aliases that map onto MUI's color system
 *
 * Use this instead of `<MuiButton />` so cross-app changes land in one place.
 */
export type ButtonTone = 'primary' | 'secondary' | 'neutral' | 'danger';
export type ButtonVariant = 'solid' | 'outline' | 'text';

export interface ButtonProps
  extends Omit<MuiButtonProps, 'color' | 'variant'> {
  tone?: ButtonTone;
  variant?: ButtonVariant;
  loading?: boolean;
  /** Polymorphic root element — use with `to` to render as a router link. */
  component?: ElementType;
  /** React Router Link target (requires `component={RouterLink}`). */
  to?: string;
  /** Anchor href (when `component="a"`). */
  href?: string;
}

const VARIANT_MAP: Record<ButtonVariant, MuiButtonProps['variant']> = {
  solid:   'contained',
  outline: 'outlined',
  text:    'text',
};

const TONE_MAP: Record<ButtonTone, MuiButtonProps['color']> = {
  primary:   'primary',
  secondary: 'secondary',
  neutral:   'inherit',
  danger:    'error',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ tone = 'primary', variant = 'solid', loading, disabled, startIcon, children, ...rest }, ref) => (
    <MuiButton
      ref={ref}
      variant={VARIANT_MAP[variant]}
      color={TONE_MAP[tone]}
      disabled={disabled || loading}
      startIcon={loading ? <CircularProgress size={14} color="inherit" /> : startIcon}
      {...rest}
    >
      {children}
    </MuiButton>
  ),
);
Button.displayName = 'Button';
