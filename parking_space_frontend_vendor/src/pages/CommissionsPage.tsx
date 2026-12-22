import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Percent, CheckCircle2, Clock, Wallet } from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, DataTable, type ColumnDef,
  TextField,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/pricing';

type SummaryTone = 'warning' | 'success' | 'error' | 'primary';

const TONE_STYLES: Record<SummaryTone, {
  bar: string;         // left accent bar gradient
  iconBg: string;      // icon tile background
  iconColor: string;   // icon color
  numberColor: string; // big value color
  chipBg: string;      // subtle chip bg behind the small label pill
  chipColor: string;
}> = {
  warning: { bar: 'linear-gradient(180deg, #f59e0b 0%, #b45309 100%)',
             iconBg: 'rgba(245,158,11,0.12)',  iconColor: '#b45309',
             numberColor: '#78350f', chipBg: 'rgba(245,158,11,0.14)', chipColor: '#92400e' },
  success: { bar: 'linear-gradient(180deg, #10b981 0%, #047857 100%)',
             iconBg: 'rgba(16,185,129,0.12)',  iconColor: '#047857',
             numberColor: '#064e3b', chipBg: 'rgba(16,185,129,0.14)', chipColor: '#065f46' },
  error:   { bar: 'linear-gradient(180deg, #f43f5e 0%, #be123c 100%)',
             iconBg: 'rgba(244,63,94,0.12)',   iconColor: '#be123c',
             numberColor: '#881337', chipBg: 'rgba(244,63,94,0.14)', chipColor: '#9f1239' },
  primary: { bar: 'linear-gradient(180deg, #6366f1 0%, #4338ca 100%)',
             iconBg: 'rgba(99,102,241,0.12)',  iconColor: '#4338ca',
             numberColor: '#312e81', chipBg: 'rgba(99,102,241,0.14)', chipColor: '#3730a3' },
};

const SummaryCard = ({
  tone, label, value, caption, icon: Icon,
}: {
  tone: SummaryTone;
  label: string;
  value: string;
  caption?: string;
  icon: React.ComponentType<any>;
}) => {
  const s = TONE_STYLES[tone];
  return (
    <Box sx={{
      position: 'relative',
      width: '100%', height: '100%', minHeight: 116,
      borderRadius: 2, overflow: 'hidden', // lg (16px) — matches top-level Card
      bgcolor: 'background.paper',
      border: 1, borderColor: 'divider',
      boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
      transition: 'transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease',
      '&:hover': {
        transform: 'translateY(-2px)',
        boxShadow: '0 12px 28px -12px rgba(15,23,42,0.18)',
        borderColor: 'transparent',
      },
    }}>
      {/* left accent bar */}
      <Box sx={{ position: 'absolute', inset: 0, right: 'auto', width: 4, background: s.bar }} />

      <Stack sx={{ p: { xs: 1.75, sm: 2 }, pl: { xs: 2.25, sm: 2.5 }, height: '100%' }} spacing={1.25}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Typography sx={{
            fontSize: 11, fontWeight: 700, letterSpacing: 0.4,
            textTransform: 'uppercase', color: 'text.secondary',
          }}>
            {label}
          </Typography>
          <Box sx={{
            width: 32, height: 32, borderRadius: 1.5,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: s.iconBg, color: s.iconColor, flexShrink: 0,
          }}>
            <Icon size={16} />
          </Box>
        </Stack>

        <Typography sx={{
          fontSize: { xs: 22, sm: 24, md: 26 }, fontWeight: 800,
          lineHeight: 1.1, color: s.numberColor,
          letterSpacing: '-0.02em', wordBreak: 'break-word',
        }}>
          {value}
        </Typography>

        {caption && (
          <Box sx={{
            alignSelf: 'flex-start',
            px: 0.875, py: 0.25, borderRadius: 1,
            bgcolor: s.chipBg, color: s.chipColor,
            fontSize: 11, fontWeight: 600,
          }}>
            {caption}
          </Box>
        )}
      </Stack>
    </Box>
  );
};

type Period = 'day' | 'month' | 'year' | 'fy' | 'custom';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'day',    label: 'Today' },
  { key: 'month',  label: 'Month' },
  { key: 'year',   label: 'Year' },
  { key: 'fy',     label: 'FY' },
  { key: 'custom', label: 'Custom' },
];

const CommissionsPageBody = () => {
  const [period, setPeriod] = useState<Period>('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params =
    period === 'custom'
      ? (from && to ? { period: 'custom', from, to } : { period: 'month' })
      : { period };

  const { data, isLoading } = useQuery({
    queryKey: ['vendor-commissions', params],
    queryFn: async () => (await api.get('/vendor/commission/summary', { params })).data,
  });

  const spaces: any[] = data?.spaces ?? [];

  const columns: ColumnDef<any>[] = [
    { key: 'name', header: 'Space', render: (s) => <Typography variant="body2" fontWeight={600}>{s.name}</Typography> },
    { key: 'bookings', header: 'Bookings', render: (s) => <Typography variant="body2" color="text.secondary">{s.bookings}</Typography> },
    { key: 'total', header: 'Total', render: (s) => <Typography variant="body2" fontWeight={700}>{formatINR(s.total)}</Typography> },
    { key: 'paid', header: 'Paid', render: (s) => <Typography variant="body2" color="success.main">{formatINR(s.paid)}</Typography> },
    { key: 'pending', header: 'Pending',
      render: (s) => (
        <Typography variant="body2"
          fontWeight={s.pending > 0 ? 700 : 400}
          color={s.pending > 0 ? 'error.main' : 'text.disabled'}
        >
          {formatINR(s.pending)}
        </Typography>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Commissions"
        subtitle="Commission payable to the company on your confirmed and completed bookings."
        actions={data ? <StatusChip tone="warning" label={`Rate: ${data.rate}%`} /> : undefined}
      />

      <Stack alignItems="flex-start" spacing={1} sx={{ mb: 2.5 }}>
        <Stack direction="row" spacing={0.75} flexWrap="wrap">
          {PERIODS.map(({ key, label }) => {
            const active = period === key;
            return (
              <DsButton key={key}
                size="small"
                variant={active ? 'solid' : 'outline'}
                tone={active ? 'primary' : 'neutral'}
                onClick={() => setPeriod(key)}
              >
                {label}
              </DsButton>
            );
          })}
        </Stack>
        {period === 'custom' && (
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography variant="caption" color="text.disabled">From</Typography>
            <TextField size="small" type="date" value={from}
              onChange={(e) => setFrom(e.target.value)} sx={{ width: 160 }}
            />
            <Typography variant="caption" color="text.disabled">â†’</Typography>
            <TextField size="small" type="date" value={to}
              onChange={(e) => setTo(e.target.value)} sx={{ width: 160 }}
            />
          </Stack>
        )}
      </Stack>

      <Grid container spacing={{ xs: 1.25, sm: 1.5, md: 2 }} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={6} sm={6} md={3} sx={{ display: 'flex' }}>
          <SummaryCard tone="warning" icon={Percent}
            label="Total Commission"
            value={formatINR(data?.totalCommission ?? 0)}
            caption={`${data?.bookings ?? 0} booking${(data?.bookings ?? 0) === 1 ? '' : 's'}`}
          />
        </Grid>
        <Grid item xs={6} sm={6} md={3} sx={{ display: 'flex' }}>
          <SummaryCard tone="success" icon={CheckCircle2}
            label="Paid"
            value={formatINR(data?.paidCommission ?? 0)}
            caption="Cleared"
          />
        </Grid>
        <Grid item xs={6} sm={6} md={3} sx={{ display: 'flex' }}>
          <SummaryCard tone="error" icon={Clock}
            label="Pending"
            value={formatINR(data?.pendingCommission ?? 0)}
            caption={(data?.pendingCommission ?? 0) > 0 ? 'Awaiting payout' : 'All settled'}
          />
        </Grid>
        <Grid item xs={6} sm={6} md={3} sx={{ display: 'flex' }}>
          <SummaryCard tone="primary" icon={Wallet}
            label="Gross Revenue"
            value={formatINR(data?.grossRevenue ?? data?.totalRevenue ?? 0)}
            caption="This period"
          />
        </Grid>
      </Grid>

      <DsCard title="By Space" disableContentPadding>
        <DataTable
          rows={spaces}
          rowKey={(s) => s.id}
          columns={columns}
          loading={isLoading}
          emptyText="No commission in this period."
          flush
        />
      </DsCard>
    </Box>
  );
};

export const CommissionsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <CommissionsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
