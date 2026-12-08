import { type ReactNode } from 'react';
import { Stack, Typography, Box } from '@mui/material';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned action area (buttons, toggle, search). */
  actions?: ReactNode;
  /** Optional top row rendered above the title (breadcrumbs or back link). */
  above?: ReactNode;
}

/**
 * Consistent heading block for every page. Mirrors the "Dashboard" + date-
 * range + Add widget + Export pattern in the reference design.
 */
export const PageHeader = ({ title, subtitle, actions, above }: PageHeaderProps) => (
  <Box sx={{ mb: 3 }}>
    {above && <Box sx={{ mb: 1 }}>{above}</Box>}
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      justifyContent="space-between"
      gap={2}
    >
      <Stack>
        <Typography variant="h2" sx={{ fontWeight: 700 }}>{title}</Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </Stack>
      {actions && <Stack direction="row" spacing={1} flexWrap="wrap">{actions}</Stack>}
    </Stack>
  </Box>
);
