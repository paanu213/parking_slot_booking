import { forwardRef, type ReactNode } from 'react';
import {
  Card as MuiCard,
  CardContent as MuiCardContent,
  CardHeader as MuiCardHeader,
  type CardProps as MuiCardProps,
} from '@mui/material';

export interface CardProps extends Omit<MuiCardProps, 'title'> {
  /** Optional header title. When set, renders a CardHeader before the content. */
  title?: ReactNode;
  /** Optional subtitle rendered under the title. */
  subtitle?: ReactNode;
  /** Right-aligned header action (e.g. a filter pill, menu, or button). */
  action?: ReactNode;
  /** If true, removes the default inner CardContent padding. Use when a
   *  child (e.g. a Table) manages its own padding. */
  disableContentPadding?: boolean;
}

/**
 * Standard card surface for dashboards and lists. Renders an optional header
 * row (title + subtitle + action) and wraps children in a padded CardContent
 * by default.
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ title, subtitle, action, disableContentPadding, children, ...rest }, ref) => (
    <MuiCard ref={ref} {...rest}>
      {(title || action) && (
        <MuiCardHeader
          title={title}
          subheader={subtitle}
          action={action}
          titleTypographyProps={{ variant: 'h5' }}
          subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
        />
      )}
      <MuiCardContent
        sx={disableContentPadding ? { p: 0, '&:last-child': { p: 0 } } : undefined}
      >
        {children}
      </MuiCardContent>
    </MuiCard>
  ),
);
Card.displayName = 'Card';
