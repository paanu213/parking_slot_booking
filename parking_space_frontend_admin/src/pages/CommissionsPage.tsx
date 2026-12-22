import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Percent, CheckCircle2, Clock, Wallet } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Tabs, Tab,
} from '@ps/ui/mui';
import { usePage, type PageInfo } from '@/components/Pagination';
import { api } from '@/lib/api';

const inr = (v: number) => {
  const n = Number(v ?? 0);
  const opts: Intl.NumberFormatOptions = {
    style: 'currency', currency: 'INR',
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  };
  return new Intl.NumberFormat('en-IN', opts).format(n);
};

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

type StatusFilter = 'ALL' | 'PENDING' | 'PAID';
type Period = 'day' | 'month' | 'year' | 'fy' | 'custom';
type ActiveTab = 'vendor' | 'records';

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

  const [period, setPeriod]           = useState<Period>('month');
  const [from, setFrom]               = useState('');
  const [to, setTo]                   = useState('');
  const [activeTab, setActiveTab]       = useState<ActiveTab>('vendor');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [vendorPageSize, setVendorPageSize]   = useState(15);
  const [recordsPageSize, setRecordsPageSize] = useState(15);

  const [vendorPage, setVendorPage]   = usePage([period, from, to, activeTab]);
  const [recordsPage, setRecordsPage] = usePage([period, from, to, statusFilter, activeTab]);

  const params =
    period === 'custom'
      ? (from && to ? { period: 'custom', from, to } : { period: 'month' })
      : { period };

  // Summary (stat tiles only — no byVendor array needed here)
  const { data, isLoading: summaryLoading } = useQuery({
    queryKey: ['admin-commissions', params],
    queryFn: async () => (await api.get('/admin/commission/summary', { params })).data,
  });

  // Paginated by-vendor breakdown
  const vendorParams = { ...params, page: vendorPage, pageSize: vendorPageSize };
  const { data: vendorData, isLoading: vendorLoading } = useQuery<{ items: any[] } & PageInfo>({
    queryKey: ['admin-commission-by-vendor', vendorParams],
    queryFn: async () => (await api.get('/admin/commission/by-vendor', { params: vendorParams })).data,
    placeholderData: keepPreviousData,
  });

  // Paginated records (individual bookings)
  const recordParams = {
    ...params,
    ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
    page: recordsPage,
    pageSize: recordsPageSize,
  };
  const { data: recordsData, isLoading: recordsLoading } = useQuery<{ items: any[] } & PageInfo>({
    queryKey: ['admin-commission-records', recordParams],
    queryFn: async () => (await api.get('/admin/commission/bookings', { params: recordParams })).data,
    placeholderData: keepPreviousData,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-commission-records'] });
    qc.invalidateQueries({ queryKey: ['admin-commission-by-vendor'] });
    qc.invalidateQueries({ queryKey: ['admin-commissions'] });
    qc.invalidateQueries({ queryKey: ['admin-commission-overview'] });
  };
  const setPaid = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'PAID' | 'PENDING' }) =>
      api.patch(`/admin/bookings/${id}/commission`, { status }),
    onSuccess: invalidate,
  });

  const byVendor: any[] = vendorData?.items ?? [];
  const records: any[]  = recordsData?.items ?? [];

  const vendorColumns: readonly ColumnDef<any>[] = [
    { key: 'vendor', header: 'Vendor',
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
          component="button" type="button"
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
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} lg={3}>
          <StatCard label="Total Commission" value={inr(data?.totalCommission)} caption={`${data?.bookings ?? 0} bookings`}
            icon={<Percent size={16} />} iconTone="warning" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Collected" value={inr(data?.paidCommission)}
            icon={<CheckCircle2 size={16} />} iconTone="secondary" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Pending Collection" value={inr(data?.pendingCommission)}
            icon={<Clock size={16} />} iconTone="error" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Gross Revenue" value={inr(data?.grossRevenue)}
            icon={<Wallet size={16} />} iconTone="primary" />
        </Grid>
      </Grid>

      {/* Tabbed tables */}
      <DsCard disableContentPadding>
        {/* Tab bar + Records status filter in same row */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ px: 2, pt: 1, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, v) => setActiveTab(v)}
            sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, textTransform: 'none', py: 0 } }}
          >
            <Tab value="vendor"  label={`By Vendor (${vendorData?.total ?? 0})`} />
            <Tab value="records" label={`Records (${recordsData?.total ?? 0})`} />
          </Tabs>

          {activeTab === 'records' && (
            <Stack direction="row" spacing={0.5} sx={{ pb: 0.5 }}>
              {(['ALL', 'PENDING', 'PAID'] as const).map((s) => (
                <DsButton
                  key={s}
                  size="small"
                  variant={statusFilter === s ? 'solid' : 'text'}
                  tone={statusFilter === s ? 'primary' : 'neutral'}
                  onClick={() => setStatusFilter(s)}
                >
                  {s === 'ALL' ? 'All' : s === 'PENDING' ? 'Pending' : 'Received'}
                </DsButton>
              ))}
            </Stack>
          )}
        </Stack>

        {/* Tab panels */}
        {activeTab === 'vendor' && (
          <DataTable
            rows={byVendor}
            rowKey={(v) => v.vendorId}
            columns={vendorColumns}
            loading={vendorLoading}
            emptyText="No commission in this period."
            onRowClick={(v) => navigate(`/vendors/${v.vendorId}`)}
            flush
            pagination={{
              page: vendorPage - 1,
              pageSize: vendorPageSize,
              total: vendorData?.total ?? 0,
              onPageChange: (p) => setVendorPage(p + 1),
              onPageSizeChange: (s) => setVendorPageSize(s),
            }}
          />
        )}

        {activeTab === 'records' && (
          <DataTable
            rows={records}
            rowKey={(b) => b.id}
            columns={recordColumns}
            loading={recordsLoading}
            emptyText="No commission records for this filter."
            flush
            pagination={{
              page: recordsPage - 1,
              pageSize: recordsPageSize,
              total: recordsData?.total ?? 0,
              onPageChange: (p) => setRecordsPage(p + 1),
              onPageSizeChange: (s) => setRecordsPageSize(s),
            }}
          />
        )}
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
