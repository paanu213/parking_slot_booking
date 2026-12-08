import { type ReactNode } from 'react';
import { Stack, Typography, Box } from '@mui/material';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** When true, renders inside a dashed border — good for drop zones. */
  dashed?: boolean;
}

/**
 * Centered "nothing here yet" block for empty lists / tables / sections.
 */
export const EmptyState = ({ icon, title, description, action, dashed }: EmptyStateProps) => (
  <Stack
    alignItems="center"
    justifyContent="center"
    spacing={1.5}
    sx={{
      py: 6, px: 3, textAlign: 'center',
      borderRadius: 2,
      ...(dashed && { border: '1.5px dashed', borderColor: 'divider' }),
    }}
  >
    {icon && (
      <Box sx={{
        width: 48, height: 48, borderRadius: '14px',
        bgcolor: 'action.hover', color: 'text.secondary',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </Box>
    )}
    <Typography variant="h5" fontWeight={600}>{title}</Typography>
    {description && (
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360 }}>
        {description}
      </Typography>
    )}
    {action && <Box mt={1}>{action}</Box>}
  </Stack>
);
