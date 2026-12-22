import { forwardRef } from 'react';
import { TextField, MenuItem, type TextFieldProps } from '@mui/material';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string | number = string>
  extends Omit<TextFieldProps, 'select' | 'children' | 'onChange' | 'value'> {
  value: T | '';
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
}

/**
 * A thin wrapper over MUI's TextField in select mode so callers pass a simple
 * `options={[{value, label}]}` array instead of writing MenuItem children.
 */
export const Select = forwardRef<HTMLDivElement, SelectProps<string | number>>(
  ({ options, onChange, placeholder, value, ...rest }, ref) => (
    <TextField
      ref={ref}
      select
      value={value}
      onChange={(e) => onChange(e.target.value as string)}
      SelectProps={{ displayEmpty: !!placeholder || options.some((o) => o.value === '') }}
      {...rest}
    >
      {placeholder !== undefined && (
        <MenuItem value="" disabled>{placeholder}</MenuItem>
      )}
      {options.map((opt) => (
        <MenuItem key={String(opt.value)} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </MenuItem>
      ))}
    </TextField>
  ),
) as <T extends string | number>(p: SelectProps<T> & { ref?: React.Ref<HTMLDivElement> }) => React.ReactElement;
