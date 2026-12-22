import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { useDebounced } from '@/components/QrFilters';
import {
  CalendarCheck, Search, Globe, UserCheck, Ban, Pencil, Clock, CalendarRange, Percent, CheckCircle2, SlidersHorizontal,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  TextField, Tabs, Tab, Divider,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { InputAdornment, Popover } from '@mui/material';
import { api } from '@/lib/api';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';
import {
  CancelBookingModal, EditBookingModal, type EditBookingForm,
} from '@/components/BookingModals';

const inr = (v: number) => {
  const n = Number(v ?? 0);
  const opts: Intl.NumberFormatOptions = {
    style: 'currency', currency: 'INR',
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  };
  return new Intl.NumberFormat('en-IN', opts).format(n);
};

const fmtDate = (d: string) =>
  new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

const STATUS_FILTERS = ['ALL', 'CONFIRMED', 'PENDING_PAYMENT', 'CANCELLED', 'COMPLETED'] as const;
type StatusFilter = typeof STATUS_FILTERS[number];

const STATUS_LABELS: Record<string, string> = {
  ALL: 'All', CONFIRMED: 'Confirmed', PENDING_PAYMENT: 'Pending',
  CANCELLED: 'Cancelled', COMPLETED: 'Completed',
};

const BOOKING_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirmed', PENDING_PAYMENT: 'Reserved',
  CANCELLED: 'Cancelled', COMPLETED: 'Completed',
};

const statusTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED') return 'danger';
  return 'neutral';
};

const paymentOf = (status: string): { label: string; tone: 'success' | 'warning' } | null => {
  if (status === 'CANCELLED') return null;
  if (status === 'PENDING_PAYMENT') return { label: 'Pending', tone: 'warning' };
  return { label: 'Paid', tone: 'success' };
};

const canCancel = (status: string) => ['CONFIRMED', 'PENDING_PAYMENT'].includes(status);

interface BookingSummary {
  total: number; online: number; direct: number; monthly: number; hourly: number;
  activeMonthly: number; totalRevenue: number; monthlyRevenue: number; byStatus: Record<string, number>;
}

const BookingsPageBody = () => {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [typeFilter, setTypeFilter]     = useState<'ALL' | 'ONLINE' | 'DIRECT'>('ALL');
  const [planFilter, setPlanFilter]     = useState<'ALL' | 'HOURLY' | 'MONTHLY'>('ALL');
  const [search, setSearch]             = useState('');
  const [cancelBooking, setCancelBooking] = useState<any | null>(null);
  const [editTarget, setEditTarget]     = useState<any | null>(null);
  const [editingRate, setEditingRate]   = useState(false);
  const [rateInput, setRateInput]       = useState('');
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);

  const dSearch = useDebounced(search);
  const [page, setPage] = usePage([statusFilter, typeFilter, planFilter, dSearch]);
  const [pageSize, setPageSize] = useState(15);

  const { data, isLoading } = useQuery<{ items: any[]; summary?: BookingSummary } & PageInfo>({
    queryKey: ['admin-bookings', statusFilter, typeFilter, planFilter, dSearch, page, pageSize],
    queryFn: async () => (await api.get('/admin/bookings', {
      params: {
        page, pageSize,
        status: statusFilter, type: typeFilter, plan: planFilter,
        q: dSearch.trim() || undefined,
      },
    })).data,
    placeholderData: keepPreviousData,
  });

  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/admin/bookings/${id}/cancel`, { reason: reason || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      setCancelBooking(null);
    },
  });

  const editGuest = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditBookingForm }) => {
      const payload: any = { ...data };
      if (data.bookingType === 'MONTHLY') delete payload.endAt;
      return api.patch(`/admin/bookings/${id}/guest`, payload).then((r) => r.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      setEditTarget(null);
    },
    onError: (err: any) => {
      alert(
        err?.response?.data?.error?.message ??
        err?.response?.data?.message ??
        'Failed to save changes. Please try again.',
      );
    },
  });

  const { data: commissionData } = useQuery({
    queryKey: ['admin-commission-summary'],
    queryFn: async () => (await api.get('/admin/commission/summary')).data,
  });

  const markCommission = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'PAID' | 'PENDING' }) =>
      api.patch(`/admin/bookings/${id}/commission`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      qc.invalidateQueries({ queryKey: ['admin-commission-summary'] });
    },
    onError: (err: any) => {
      alert(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to update commission status.');
    },
  });

  const updateRate = useMutation({
    mutationFn: (rate: number) => api.patch('/admin/settings/commission', { rate }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-commission-summary'] });
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      setEditingRate(false);
    },
    onError: (err: any) => {
      alert(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to update commission rate.');
    },
  });

  const filtered: any[] = data?.items ?? [];
  const summary = data?.summary;
  const totalCount     = summary?.total ?? 0;
  const onlineCount    = summary?.online ?? 0;
  const directCount    = summary?.direct ?? 0;
  const monthlyCount   = summary?.monthly ?? 0;
  const hourlyCount    = summary?.hourly ?? 0;
  const activeMonthly  = summary?.activeMonthly ?? 0;
  const totalRevenue   = summary?.totalRevenue ?? 0;
  const monthlyRevenue = summary?.monthlyRevenue ?? 0;

  const columns: readonly ColumnDef<any>[] = [
    { key: 'type', header: 'Type',
      render: (b) => b.isDirectBooking
        ? <StatusChip tone="info" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><UserCheck size={11} />Direct</Stack>} />
        : <StatusChip tone="info" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><Globe size={11} />Online</Stack>} />
    },
    { key: 'plan', header: 'Plan',
      render: (b) => b.bookingType === 'MONTHLY'
        ? <StatusChip tone="primary" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><CalendarRange size={11} />Monthly</Stack>} />
        : <StatusChip tone="neutral" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><Clock size={11} />Hourly</Stack>} />
    },
    { key: 'ref', header: 'Ref',
      render: (b) => (
        <Box>
          {b.displayId && (
            <Typography variant="caption" fontWeight={700} display="block"
              sx={{ fontFamily: 'monospace', color: 'text.primary' }}>
              {b.displayId}
            </Typography>
          )}
          <Typography variant="caption" sx={{ fontFamily: 'monospace' }} color="text.disabled">{b.reference}</Typography>
        </Box>
      ) },
    { key: 'booked', header: 'Booked On',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDate(b.createdAt)}</Typography> },
    { key: 'customer', header: 'Customer',
      render: (b) => {
        const name = b.isDirectBooking && !b.user ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-');
        const sub  = b.isDirectBooking && !b.user ? (b.guestPhone ?? '') : (b.user?.email ?? '');
        const plate = b.guestVehicleNumber ?? null;
        return (
          <Box>
            <Typography variant="body2" fontWeight={600}>{name}</Typography>
            {sub && <Typography variant="caption" color="text.disabled" display="block">{sub}</Typography>}
            {plate && (
              <Typography variant="caption" color="text.disabled" display="block"
                sx={{ fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                {plate}
              </Typography>
            )}
          </Box>
        );
      },
    },
    { key: 'vendor', header: 'Vendor',
      render: (b) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{b.slot?.location?.vendor?.businessName ?? '-'}</Typography>
          {b.slot?.location?.vendor?.user?.email && (
            <Typography variant="caption" color="text.disabled">{b.slot.location.vendor.user.email}</Typography>
          )}
        </Box>
      ),
    },
    { key: 'space', header: 'Space · Slot',
      render: (b) => (
        <Box>
          {b.slot?.location?.displayId && (
            <Typography variant="caption" fontWeight={700} display="block"
              sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
              {b.slot.location.displayId}
            </Typography>
          )}
          <Typography variant="body2">
            {b.slot?.location?.name}
            <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 0.5, fontFamily: 'monospace' }}>
              · {b.slot?.code}
            </Typography>
          </Typography>
        </Box>
      ),
    },
    { key: 'from', header: 'From',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDate(b.startAt)}</Typography> },
    { key: 'to', header: 'To',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDate(b.endAt)}</Typography> },
    { key: 'duration', header: 'Duration',
      render: (b) => {
        const hrs = Math.max(1, Math.ceil((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 3_600_000));
        return b.bookingType === 'MONTHLY'
          ? <Typography variant="body2"><Box component="span" fontWeight={700}>1</Box> <Typography component="span" variant="caption" color="text.disabled">month</Typography></Typography>
          : <Typography variant="body2"><Box component="span" fontWeight={700}>{hrs}</Box> <Typography component="span" variant="caption" color="text.disabled">hr{hrs !== 1 ? 's' : ''}</Typography></Typography>;
      },
    },
    { key: 'amount', header: 'Amount', align: 'right',
      render: (b) => <Typography variant="body2" fontWeight={700}>{inr(Number(b.totalAmount))}</Typography> },
    { key: 'commission', header: 'Commission',
      render: (b) => b.status === 'CANCELLED' ? (
        <Typography variant="caption" color="text.disabled">-</Typography>
      ) : (
        <Box>
          <Typography variant="body2" fontWeight={700}>{inr(Number(b.commissionAmount ?? 0))}</Typography>
          <StatusChip
            tone={b.commissionStatus === 'PAID' ? 'success' : 'danger'}
            label={
              <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                {b.commissionStatus === 'PAID' ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                {b.commissionStatus === 'PAID' ? 'Received' : 'Pending'}
              </Stack>
            }
          />
        </Box>
      ),
    },
    { key: 'payment', header: 'Payment',
      render: (b) => {
        const pay = paymentOf(b.status);
        return pay ? (
          <StatusChip
            tone={pay.tone}
            label={
              <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                {pay.label === 'Paid' ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                {pay.label}
              </Stack>
            }
          />
        ) : <Typography variant="caption" color="text.disabled">-</Typography>;
      },
    },
    { key: 'status', header: 'Status',
      render: (b) => (
        <Box>
          <StatusChip tone={statusTone(b.status)} label={BOOKING_LABEL[b.status] ?? (b.status.charAt(0) + b.status.slice(1).toLowerCase())} />
          {b.status === 'CANCELLED' && b.cancelReason && (
            <Typography variant="caption" color="text.disabled"
              sx={{ display: 'block', mt: 0.25, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={b.cancelReason}
            >
              {b.cancelReason}
            </Typography>
          )}
        </Box>
      ),
    },
    { key: 'actions', header: '', align: 'right',
      render: (b) => {
        const canMarkCommission = ['CONFIRMED', 'COMPLETED'].includes(b.status);
        if (!b.isDirectBooking && !canCancel(b.status) && !canMarkCommission) {
          return <Box sx={{ width: 32, height: 32 }} />;
        }
        return (
          <KebabMenu>
            {b.isDirectBooking && (
              <MenuItem icon={<Pencil className="h-4 w-4" />} onClick={() => setEditTarget(b)}>
                Edit Booking
              </MenuItem>
            )}
            {canMarkCommission && (
              b.commissionStatus === 'PAID' ? (
                <MenuItem icon={<Clock className="h-4 w-4" />}
                  onClick={() => markCommission.mutate({ id: b.id, status: 'PENDING' })}>
                  Mark Commission Pending
                </MenuItem>
              ) : (
                <MenuItem icon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => markCommission.mutate({ id: b.id, status: 'PAID' })}>
                  Mark Commission Received
                </MenuItem>
              )
            )}
            {canCancel(b.status) && (
              <MenuItem variant="danger" icon={<Ban className="h-4 w-4" />}
                onClick={() => setCancelBooking(b)}>
                Cancel Booking
              </MenuItem>
            )}
          </KebabMenu>
        );
      },
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
        <Box sx={{
          width: 40, height: 40, borderRadius: 1.5, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          bgcolor: 'rgba(47,102,255,0.1)', color: 'primary.dark',
        }}>
          <CalendarCheck size={18} />
        </Box>
        <PageHeader
          title="Bookings"
          subtitle={
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Box component="span">{totalCount} total · </Box>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Globe size={12} color="var(--mui-palette-primary-main, #2f66ff)" />
                <Box component="span">{onlineCount} online</Box>
              </Stack>
              <Box component="span">·</Box>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <UserCheck size={12} color="var(--mui-palette-primary-main, #2f66ff)" />
                <Box component="span">{directCount} direct</Box>
              </Stack>
            </Stack>
          }
        />
      </Stack>

      {/* Summary cards */}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} lg={3}>
          <StatCard label="Total Bookings" value={totalCount}
            caption={`${hourlyCount} hourly · ${monthlyCount} monthly`}
            icon={<CalendarCheck size={16} />} iconTone="primary" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Active Monthly Passes" value={activeMonthly}
            caption={`${monthlyCount} total monthly`}
            icon={<CalendarRange size={16} />} iconTone="primary" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Total Revenue" value={inr(totalRevenue)}
            caption="Confirmed + completed"
            icon={<Box sx={{ fontWeight: 700, fontSize: 14 }}>₹</Box>} iconTone="secondary" />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard label="Monthly Pass Revenue" value={inr(monthlyRevenue)}
            caption={`${((totalRevenue ? monthlyRevenue / totalRevenue : 0) * 100).toFixed(0)}% of revenue`}
            icon={<Box sx={{ fontWeight: 700, fontSize: 14 }}>₹</Box>} iconTone="primary" />
        </Grid>
      </Grid>

      {/* Commission panel */}
      <DsCard
        sx={{ mb: 2.5, borderColor: 'warning.light', bgcolor: 'rgba(245,158,11,0.04)' }}
        title={
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
            <Percent size={16} color="var(--mui-palette-warning-dark, #b45309)" />
            <Typography variant="subtitle2" fontWeight={700}>Company Commission</Typography>
            {editingRate ? (
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <TextField size="small" type="number" inputProps={{ min: 0, max: 100, step: 0.5 }}
                  value={rateInput} onChange={(e) => setRateInput(e.target.value)} autoFocus
                  sx={{ width: 80 }} />
                <Typography variant="body2" color="text.secondary">%</Typography>
                <DsButton size="small" tone="primary" loading={updateRate.isPending}
                  onClick={() => updateRate.mutate(Number(rateInput))}>
                  Save
                </DsButton>
                <DsButton size="small" variant="text" tone="neutral" onClick={() => setEditingRate(false)}>Cancel</DsButton>
              </Stack>
            ) : (
              <Stack direction="row" alignItems="center" spacing={1}>
                <StatusChip tone="warning" label={`${commissionData?.rate ?? '-'}%`} />
                <DsButton size="small" variant="text" tone="neutral"
                  startIcon={<Pencil size={12} />}
                  onClick={() => { setRateInput(String(commissionData?.rate ?? 10)); setEditingRate(true); }}
                >
                  Edit rate
                </DsButton>
              </Stack>
            )}
          </Stack>
        }
      >
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <StatCard label="Total Commission" value={inr(commissionData?.totalCommission ?? 0)}
              caption="On confirmed + completed"
              icon={<Percent size={16} />} iconTone="warning" />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard label="Received" value={inr(commissionData?.paidCommission ?? 0)}
              icon={<CheckCircle2 size={16} />} iconTone="secondary" />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard label="Pending Collection" value={inr(commissionData?.pendingCommission ?? 0)}
              icon={<Clock size={16} />} iconTone="error" />
          </Grid>
        </Grid>
      </DsCard>

      {/* Filter bar: status tabs left, search + filter icon right */}
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        {/* Status tabs */}
        <Tabs
          value={statusFilter}
          onChange={(_, v) => setStatusFilter(v)}
          sx={{ flex: 1, minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none', py: 0 } }}
        >
          {STATUS_FILTERS.map((s) => {
            const count = s === 'ALL' ? (data?.summary?.total ?? 0) : (data?.summary?.byStatus?.[s] ?? 0);
            return (
              <Tab
                key={s}
                value={s}
                label={
                  <Stack direction="row" alignItems="center" spacing={0.5}>
                    <span>{STATUS_LABELS[s]}</span>
                    <Box component="span" sx={{ fontSize: '0.7rem', fontWeight: 700, opacity: 0.65 }}>({count})</Box>
                  </Stack>
                }
              />
            );
          })}
        </Tabs>

        {/* Search */}
        <TextField
          placeholder="Search..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ width: 220 }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
          }}
        />

        {/* Filter icon button */}
        <DsButton
          size="small"
          variant={(typeFilter !== 'ALL' || planFilter !== 'ALL') ? 'solid' : 'outline'}
          tone={(typeFilter !== 'ALL' || planFilter !== 'ALL') ? 'primary' : 'neutral'}
          startIcon={<SlidersHorizontal size={14} />}
          onClick={(e) => setFilterAnchor(e.currentTarget)}
        >
          Filters{(typeFilter !== 'ALL' || planFilter !== 'ALL') ? ' •' : ''}
        </DsButton>

        {/* Filter popover */}
        <Popover
          open={Boolean(filterAnchor)}
          anchorEl={filterAnchor}
          onClose={() => setFilterAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          PaperProps={{ sx: { p: 2, minWidth: 220 } }}
        >
          <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 1 }}>
            Type
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ mb: 2 }}>
            {(['ALL', 'ONLINE', 'DIRECT'] as const).map((t) => (
              <DsButton
                key={t}
                size="small"
                variant={typeFilter === t ? 'solid' : 'outline'}
                tone={typeFilter === t ? 'primary' : 'neutral'}
                startIcon={t === 'ONLINE' ? <Globe size={12} /> : t === 'DIRECT' ? <UserCheck size={12} /> : undefined}
                onClick={() => setTypeFilter(t)}
              >
                {t === 'ALL' ? 'All' : t === 'ONLINE' ? 'Online' : 'Direct'}
              </DsButton>
            ))}
          </Stack>

          <Divider sx={{ mb: 1.5 }} />

          <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 1 }}>
            Duration
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ mb: 1.5 }}>
            {(['ALL', 'HOURLY', 'MONTHLY'] as const).map((p) => (
              <DsButton
                key={p}
                size="small"
                variant={planFilter === p ? 'solid' : 'outline'}
                tone={planFilter === p ? 'primary' : 'neutral'}
                startIcon={p === 'HOURLY' ? <Clock size={12} /> : p === 'MONTHLY' ? <CalendarRange size={12} /> : undefined}
                onClick={() => setPlanFilter(p)}
              >
                {p === 'ALL' ? 'All' : p === 'HOURLY' ? 'Hourly' : 'Monthly'}
              </DsButton>
            ))}
          </Stack>

          {(typeFilter !== 'ALL' || planFilter !== 'ALL') && (
            <DsButton
              variant="text" tone="neutral" size="small" fullWidth
              onClick={() => { setTypeFilter('ALL'); setPlanFilter('ALL'); }}
            >
              Clear
            </DsButton>
          )}
        </Popover>
      </Stack>

      <DsCard disableContentPadding>
        <DataTable
          rows={filtered}
          rowKey={(b) => b.id}
          columns={columns}
          loading={isLoading}
          emptyText="No bookings match this filter."
          flush
          pagination={{
            page: page - 1,
            pageSize,
            total: data?.total ?? 0,
            onPageChange: (p) => setPage(p + 1),
            onPageSizeChange: (s) => setPageSize(s),
          }}
        />
      </DsCard>

      {cancelBooking && (
        <CancelBookingModal
          booking={cancelBooking}
          onClose={() => !cancel.isPending && setCancelBooking(null)}
          onConfirm={(reason) => cancel.mutate({ id: cancelBooking.id, reason })}
          isPending={cancel.isPending}
        />
      )}
      {editTarget && (
        <EditBookingModal
          booking={editTarget}
          onClose={() => !editGuest.isPending && setEditTarget(null)}
          onSave={(data) => editGuest.mutate({ id: editTarget.id, data })}
          isPending={editGuest.isPending}
        />
      )}
    </Box>
  );
};

export const BookingsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <BookingsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
