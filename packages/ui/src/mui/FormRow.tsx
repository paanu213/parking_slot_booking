import { type ReactNode } from 'react';
import { Stack, Typography, Box } from '@mui/material';

export interface FormRowProps {
  label: ReactNode;
  /** Optional hint rendered under the label. */
  hint?: ReactNode;
  /** Optional error message (red); when set, overrides `hint`. */
  error?: ReactNode;
  /** Right-aligned secondary action next to the label (e.g. a "Why?" link). */
  labelAction?: ReactNode;
  /** When true, renders the label on the same row as the input (desktop). */
  inline?: boolean;
  required?: boolean;
  children: ReactNode;
}

/**
 * Standard label + field + hint wrapper. Use around TextField, Select,
 * Checkbox groups, etc. to get consistent spacing across forms.
 */
export const FormRow = ({
  label, hint, error, labelAction, inline, required, children,
}: FormRowProps) => {
  const header = (
    <Stack direction="row" alignItems="baseline" justifyContent="space-between" spacing={1}>
      <Typography component="label" variant="body2" fontWeight={500}>
        {label}{required && <Box component="span" color="error.main" ml={0.5}>*</Box>}
      </Typography>
      {labelAction && <Box sx={{ fontSize: '0.75rem' }}>{labelAction}</Box>}
    </Stack>
  );

  const helper = (error ?? hint) && (
    <Typography
      variant="caption"
      sx={{ mt: 0.75, color: error ? 'error.main' : 'text.secondary', display: 'block' }}
    >
      {error ?? hint}
    </Typography>
  );

  if (inline) {
    return (
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} alignItems={{ sm: 'flex-start' }}>
        <Box sx={{ minWidth: { sm: 160 }, pt: { sm: '8px' } }}>{header}</Box>
        <Box sx={{ flex: 1 }}>
          {children}
          {helper}
        </Box>
      </Stack>
    );
  }

  return (
    <Stack spacing={0.75}>
      {header}
      {children}
      {helper}
    </Stack>
  );
};
