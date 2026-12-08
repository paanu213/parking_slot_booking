import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Percent, CheckCircle2, Clock, Wallet } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  TextField,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/pricing';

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
            <Typography variant="caption" color="text.disabled">→</Typography>
            <TextField size="small" type="date" value={to}
              onChange={(e) => setTo(e.target.value)} sx={{ width: 160 }}
            />
          </Stack>
        )}
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Total Commission"
            value={formatINR(data?.totalCommission ?? 0)}
            caption={`${data?.bookings ?? 0} bookings`}
            icon={<Percent size={16} />} iconTone="warning"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Paid"
            value={formatINR(data?.paidCommission ?? 0)}
            icon={<CheckCircle2 size={16} />} iconTone="secondary"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Pending"
            value={formatINR(data?.pendingCommission ?? 0)}
            icon={<Clock size={16} />} iconTone="error"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Gross Revenue"
            value={formatINR(data?.grossRevenue ?? data?.totalRevenue ?? 0)}
            icon={<Wallet size={16} />} iconTone="primary"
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
