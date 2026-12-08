import { forwardRef } from 'react';
import { TextField as MuiTextField, type TextFieldProps as MuiTextFieldProps } from '@mui/material';

export type TextFieldProps = MuiTextFieldProps;

/**
 * The standard single-line input. Pre-configured to variant="outlined",
 * size="small", fullWidth. Pass `error={true}` + `helperText="…"` to surface
 * a validation error inline.
 */
export const TextField = forwardRef<HTMLDivElement, TextFieldProps>((props, ref) => (
  <MuiTextField ref={ref} {...props} />
));
TextField.displayName = 'TextField';
