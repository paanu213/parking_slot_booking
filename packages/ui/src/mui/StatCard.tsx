import { type ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ArrowUpwardRoundedIcon from '@mui/icons-material/esm/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/esm/ArrowDownwardRounded';
import { Card } from './Card';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Icon shown in the top-right (any React node; typically an MUI icon). */
  icon?: ReactNode;
  /** Icon tile tone — controls the icon's background bubble. */
  iconTone?: 'primary' | 'secondary' | 'neutral' | 'warning' | 'error';
  /** Comparison line under the value, e.g. "vs 14,653 last period". */
  caption?: ReactNode;
  /** Percent change vs previous period. Positive = green up, negative = red down. */
  delta?: { pct: number; direction?: 'auto' | 'up' | 'down' };
  onClick?: () => void;
}

const TONE_BG: Record<NonNullable<StatCardProps['iconTone']>, string> = {
  primary:   'rgba(47, 102, 255, 0.12)',
  secondary: 'rgba(34, 197, 94, 0.12)',
  neutral:   'rgba(100, 116, 139, 0.12)',
  warning:   'rgba(245, 158, 11, 0.12)',
  error:     'rgba(225, 29, 72, 0.12)',
};
const TONE_FG: Record<NonNullable<StatCardProps['iconTone']>, string> = {
  primary:   '#2563eb',
  secondary: '#16a34a',
  neutral:   '#475569',
  warning:   '#b45309',
  error:     '#be123c',
};

/**
 * KPI stat card used across dashboards. Mirrors the "Page Views / Visitors /
 * Click / Orders" row in the reference design.
 */
export const StatCard = ({
  label, value, icon, iconTone = 'primary', caption, delta, onClick,
}: StatCardProps) => {
  const dir = delta?.direction === 'auto' || !delta?.direction
    ? (delta && delta.pct >= 0 ? 'up' : 'down')
    : delta?.direction;
  const deltaColor = dir === 'up' ? 'success.main' : 'error.main';
  const DeltaIcon = dir === 'up' ? ArrowUpwardRoundedIcon : ArrowDownwardRoundedIcon;

  return (
    <Card
      onClick={onClick}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform 120ms ease, box-shadow 120ms ease',
        '& > .MuiCardContent-root': {
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
        },
        ...(onClick && {
          '&:hover': { transform: 'translateY(-1px)', boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)' },
        }),
      }}
    >
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
        <Typography variant="body2" color="text.secondary" fontWeight={500}>
          {label}
        </Typography>
        {icon && (
          <Box sx={{
            width: 32, height: 32, borderRadius: '10px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: TONE_BG[iconTone], color: TONE_FG[iconTone],
          }}>
            {icon}
          </Box>
        )}
      </Stack>
      <Stack direction="row" alignItems="baseline" spacing={1.5} mt={1.5}>
        <Typography variant="h2" sx={{ fontWeight: 700, lineHeight: 1 }}>
          {value}
        </Typography>
        {delta && (
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.25}
            sx={{
              color: deltaColor,
              bgcolor: dir === 'up' ? 'rgba(34,197,94,0.1)' : 'rgba(225,29,72,0.1)',
              borderRadius: 999, px: 0.75, py: 0.25,
              fontSize: '0.6875rem', fontWeight: 700,
            }}
          >
            <DeltaIcon sx={{ fontSize: 12 }} />
            <span>{Math.abs(delta.pct).toFixed(1)}%</span>
          </Stack>
        )}
      </Stack>
      {caption && (
        <Typography variant="caption" color="text.disabled" mt={1} display="block">
          {caption}
        </Typography>
      )}
    </Card>
  );
};
