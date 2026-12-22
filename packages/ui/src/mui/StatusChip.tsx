import { type ReactNode } from 'react';
import { Chip, type ChipProps } from '@mui/material';

export type StatusTone =
  | 'info' | 'success' | 'warning' | 'danger' | 'neutral' | 'primary';

const TONE_SX: Record<StatusTone, { bg: string; fg: string }> = {
  info:    { bg: 'rgba(14, 165, 233, 0.12)',  fg: '#0369a1' },
  success: { bg: 'rgba(34, 197, 94, 0.14)',   fg: '#15803d' },
  warning: { bg: 'rgba(245, 158, 11, 0.16)',  fg: '#b45309' },
  danger:  { bg: 'rgba(225, 29, 72, 0.14)',   fg: '#be123c' },
  neutral: { bg: 'rgba(100, 116, 139, 0.14)', fg: '#475569' },
  primary: { bg: 'rgba(47, 102, 255, 0.14)',  fg: '#1d4ed8' },
};

export interface StatusChipProps extends Omit<ChipProps, 'color' | 'variant'> {
  tone?: StatusTone;
  label: ReactNode;
  /** Small dot shown before the label. Default: true. */
  dot?: boolean;
}

/**
 * Small coloured pill for lifecycle states (Pending / Approved / Rejected /
 * Live / Draft / etc.). Prefer this over raw MUI Chip for consistent tone
 * styling across apps.
 */
export const StatusChip = ({ tone = 'neutral', label, dot = true, sx, ...rest }: StatusChipProps) => {
  const { bg, fg } = TONE_SX[tone];
  return (
    <Chip
      size="small"
      label={label}
      sx={{
        bgcolor: bg,
        color: fg,
        '& .MuiChip-icon': { color: fg, marginLeft: '6px', marginRight: '-2px' },
        ...sx,
      }}
      icon={dot ? (
        <span style={{
          width: 6, height: 6, borderRadius: 999, backgroundColor: fg, display: 'inline-block',
        }} />
      ) : undefined}
      {...rest}
    />
  );
};
