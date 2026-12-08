import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Percent, CheckCircle2, Clock, Wallet } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Tabs, Tab,
} from '@ps/ui/mui';
import { api } from '@/lib/api';

const inr = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(v ?? 0));

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

type StatusFilter = 'ALL' | 'PENDING' | 'PAID';

type Period = 'day' | 'month' | 'year' | 'fy' | 'custom';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'day',    label: 'Today'  },
  { key: 'month',  label: 'Month'  },
  { key: 'year',   label: 'Year'   },
  { key: 'fy',     label: 'FY'     },
  { key: 'custom', label: 'Custom' },
];

const CommissionsPageBody = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [period, setPeriod] = useState<Period>('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const params =
    period === 'custom'
      ? (from && to ? { period: 'custom', from, to } : { period: 'month' })
      : { period };

  const { data, isLoading } = useQuery({
    queryKey: ['admin-commissions', params],
    queryFn: async () => (await api.get('/admin/commission/summary', { params })).data,
  });

  const recordParams = { ...params, ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}) };
  const { data: recordsData, isLoading: recordsLoading } = useQuery({
    queryKey: ['admin-commission-records', recordParams],
    queryFn: async () => (await api.get('/admin/commission/bookings', { params: recordParams })).data,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-commission-records'] });
    qc.invalidateQueries({ queryKey: ['admin-commissions'] });
    qc.invalidateQueries({ queryKey: ['admin-commission-overview'] });
  };
  const setPaid = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'PAID' | 'PENDING' }) =>
      api.patch(`/admin/bookings/${id}/commission`, { status }),
    onSuccess: invalidate,
  });

  const byVendor: any[] = data?.byVendor ?? [];
  const records: any[] = recordsData?.items ?? [];

  const vendorColumns: readonly ColumnDef<any>[] = [
    {
      key: 'vendor', header: 'Vendor',
      render: (v) => (
        <Typography variant="body2" fontWeight={600} color="primary.main">{v.businessName}</Typography>
      ),
    },
    { key: 'bookings', header: 'Bookings',
      render: (v) => <Typography variant="body2" color="text.secondary">{v.bookings}</Typography> },
    { key: 'total', header: 'Total', align: 'right',
      render: (v) => <Typography variant="body2" fontWeight={700}>{inr(v.total)}</Typography> },
    { key: 'paid', header: 'Collected', align: 'right',
      render: (v) => <Typography variant="body2" color="success.dark">{inr(v.paid)}</Typography> },
    { key: 'pending', header: 'Pending', align: 'right',
      render: (v) => (
        <Typography variant="body2"
          color={v.pending > 0 ? 'error.main' : 'text.disabled'}
          fontWeight={v.pending > 0 ? 700 : 400}
        >
          {inr(v.pending)}
        </Typography>
      ),
    },
  ];

  const recordColumns: readonly ColumnDef<any>[] = [
    { key: 'date', header: 'Date',
      render: (b) => <Typography variant="caption" color="text.secondary">{fmtDate(b.createdAt)}</Typography> },
    { key: 'ref', header: 'Reference',
      render: (b) => <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{b.reference}</Typography> },
    { key: 'vendor', header: 'Vendor',
      render: (b) => (
        <Typography
          component="button"
          type="button"
          variant="body2" fontWeight={600} color="primary.main"
          onClick={(e) => { e.stopPropagation(); if (b.vendorId) navigate(`/vendors/${b.vendorId}`); }}
          sx={{ background: 'none', border: 0, p: 0, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
        >
          {b.vendorName}
        </Typography>
      ),
    },
    { key: 'space', header: 'Space',
      render: (b) => <Typography variant="body2" color="text.secondary">{b.spaceName}</Typography> },
    { key: 'amount', header: 'Commission', align: 'right',
      render: (b) => <Typography variant="body2" fontWeight={700}>{inr(b.commissionAmount)}</Typography> },
    { key: 'status', header: 'Status',
      render: (b) => (
        <StatusChip
          tone={b.commissionStatus === 'PAID' ? 'success' : 'warning'}
          label={b.commissionStatus === 'PAID' ? 'Received' : 'Pending'}
        />
      ),
    },
    { key: 'actions', header: '', align: 'right',
      render: (b) => b.commissionStatus === 'PAID' ? (
        <DsButton
          variant="text" tone="neutral" size="small"
          onClick={(e) => { e.stopPropagation(); setPaid.mutate({ id: b.id, status: 'PENDING' }); }}
          disabled={setPaid.isPending}
        >
          Mark Pending
        </DsButton>
      ) : (
        <DsButton
          tone="secondary" size="small"
          startIcon={<CheckCircle2 size={12} />}
          onClick={(e) => { e.stopPropagation(); setPaid.mutate({ id: b.id, status: 'PAID' }); }}
          disabled={setPaid.isPending}
        >
          Mark Received
        </DsButton>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Commissions"
        subtitle="Commission owed to the company by vendors, on confirmed and completed bookings."
        actions={data ? <StatusChip tone="warning" label={`Rate: ${data.rate}%`} /> : undefined}
      />

      {/* Period filter */}
      <Stack spacing={1} sx={{ mb: 2.5 }} alignItems="flex-start">
        <Stack direction="row" spacing={0.5} flexWrap="wrap">
          {PERIODS.map(({ key, label }) => (
            <DsButton
              key={key}
              variant={period === key ? 'solid' : 'text'}
              tone={period === key ? 'primary' : 'neutral'}
              size="small"
              onClick={() => setPeriod(key)}
            >
              {label}
            </DsButton>
          ))}
        </Stack>
        {period === 'custom' && (
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography variant="caption" color="text.disabled">From</Typography>
            <Box component="input" type="date" value={from} onChange={(e: any) => setFrom(e.target.value)}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 1, py: 0.5, fontSize: '0.75rem', width: 160 }} />
            <Typography variant="caption" color="text.disabled">→</Typography>
            <Box component="input" type="date" value={to} onChange={(e: any) => setTo(e.target.value)}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 1, py: 0.5, fontSize: '0.75rem', width: 160 }} />
          </Stack>
        )}
      </Stack>

      {/* Summary tiles */}
      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Total Commission" value={inr(data?.totalCommission)} caption={`${data?.bookings ?? 0} bookings`}
            icon={<Percent size={16} />} iconTone="warning" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Collected" value={inr(data?.paidCommission)}
            icon={<CheckCircle2 size={16} />} iconTone="secondary" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Pending Collection" value={inr(data?.pendingCommission)}
            icon={<Clock size={16} />} iconTone="error" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Gross Revenue" value={inr(data?.grossRevenue)}
            icon={<Wallet size={16} />} iconTone="primary" />
        </Grid>
      </Grid>

      {/* Per-vendor breakdown */}
      <DsCard
        sx={{ mb: 2.5 }}
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            By Vendor <Typography component="span" color="text.disabled">({byVendor.length})</Typography>
          </Typography>
        }
      >
        <DataTable
          rows={byVendor}
          rowKey={(v) => v.vendorId}
          columns={vendorColumns}
          loading={isLoading}
          emptyText="No commission in this period."
          onRowClick={(v) => navigate(`/vendors/${v.vendorId}`)}
          flush
        />
      </DsCard>

      {/* Commission records */}
      <DsCard
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            Commission Records <Typography component="span" color="text.disabled">({records.length})</Typography>
          </Typography>
        }
        action={
          <Tabs
            value={statusFilter}
            onChange={(_, v) => setStatusFilter(v)}
            sx={{ minHeight: 32, '& .MuiTab-root': { minHeight: 32, textTransform: 'none', fontSize: '0.75rem' } }}
          >
            <Tab value="ALL" label="All" />
            <Tab value="PENDING" label="Pending" />
            <Tab value="PAID" label="Received" />
          </Tabs>
        }
      >
        <DataTable
          rows={records}
          rowKey={(b) => b.id}
          columns={recordColumns}
          loading={recordsLoading}
          emptyText="No commission records for this filter."
          flush
        />
      </DsCard>
    </Box>
  );
};

export default function CommissionsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <CommissionsPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
