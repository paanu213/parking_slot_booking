import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, CalendarCheck, CheckCircle2, XCircle, IndianRupee,
  Clock, CalendarRange, Globe, User, MapPin, Building2,
} from 'lucide-react';
import {
  ToastProvider,
  Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Skeleton,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/pricing';

const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) : '-';

const bookingTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED' || s === 'FAILED') return 'danger';
  return 'neutral';
};

type Tense = 'UPCOMING' | 'ACTIVE' | 'PAST';
const getTense = (startAt: string, endAt: string): Tense => {
  const now = Date.now();
  if (now < new Date(startAt).getTime()) return 'UPCOMING';
  if (now > new Date(endAt).getTime())   return 'PAST';
  return 'ACTIVE';
};
const TENSE_TONE: Record<Tense, 'info' | 'success' | 'neutral'> = {
  UPCOMING: 'info', ACTIVE: 'success', PAST: 'neutral',
};
const TENSE_LABEL: Record<Tense, string> = {
  UPCOMING: 'Upcoming', ACTIVE: 'Active', PAST: 'Past',
};

const SlotBookingsPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data, isLoading, error } = useQuery({
    queryKey: ['vendor-slot-bookings', id],
    queryFn: async () => (await api.get(`/vendor/slots/${id}/bookings`)).data,
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" width={192} height={32} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={96} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={240} />
      </Box>
    );
  }

  if (error || !data?.slot) {
    return (
      <Box sx={{ p: 3 }}>
        <DsButton
          variant="text" tone="neutral" size="small"
          startIcon={<ArrowLeft size={14} />}
          onClick={() => navigate('/spaces')}
          sx={{ mb: 2, ml: -1 }}
        >
          Back to Spaces
        </DsButton>
        <DsCard sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="error.main">Slot not found.</Typography>
        </DsCard>
      </Box>
    );
  }

  const slot = data.slot;
  const stats = data.stats ?? {};
  const bookings: any[] = data.bookings ?? [];

  const tenseRank: Record<string, number> = { ACTIVE: 0, UPCOMING: 1, PAST: 2 };
  const sorted = [...bookings].sort((a, b) => {
    const aCancel = a.status === 'CANCELLED' ? 1 : 0;
    const bCancel = b.status === 'CANCELLED' ? 1 : 0;
    if (aCancel !== bCancel) return aCancel - bCancel;
    const ra = tenseRank[getTense(a.startAt, a.endAt)];
    const rb = tenseRank[getTense(b.startAt, b.endAt)];
    if (ra !== rb) return ra - rb;
    const at = new Date(a.startAt).getTime();
    const bt = new Date(b.startAt).getTime();
    return ra === 2 ? bt - at : at - bt;
  });

  const upcomingCount = bookings.filter((b) => b.status !== 'CANCELLED' && getTense(b.startAt, b.endAt) === 'UPCOMING').length;
  const activeCount   = bookings.filter((b) => b.status !== 'CANCELLED' && getTense(b.startAt, b.endAt) === 'ACTIVE').length;

  const columns: ColumnDef<any>[] = [
    { key: 'ref', header: 'Reference',
      render: (b) => <Typography variant="caption" sx={{ fontFamily: 'monospace' }} color="text.secondary">{b.reference}</Typography> },
    { key: 'booked', header: 'Booked On',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(b.createdAt)}</Typography> },
    { key: 'plan', header: 'Plan',
      render: (b) => {
        const isMonthly = b.bookingType === 'MONTHLY';
        return (
          <Stack direction="row" spacing={0.5} flexWrap="wrap">
            <StatusChip
              tone={isMonthly ? 'primary' : 'neutral'}
              label={
                <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                  {isMonthly ? <CalendarRange size={10} /> : <Clock size={10} />}
                  {isMonthly ? 'Monthly' : 'Hourly'}
                </Stack>
              }
            />
            <StatusChip
              tone={b.isDirectBooking ? 'warning' : 'info'}
              label={
                <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                  {b.isDirectBooking ? <User size={10} /> : <Globe size={10} />}
                  {b.isDirectBooking ? 'Walk-in' : 'Online'}
                </Stack>
              }
            />
          </Stack>
        );
      },
    },
    { key: 'when', header: 'When',
      render: (b) => b.status !== 'CANCELLED'
        ? <StatusChip tone={TENSE_TONE[getTense(b.startAt, b.endAt)]} label={TENSE_LABEL[getTense(b.startAt, b.endAt)]} />
        : null,
    },
    { key: 'customer', header: 'Customer',
      render: (b) => {
        const customerName = b.isDirectBooking ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-');
        const customerSub  = b.isDirectBooking ? (b.guestPhone ?? '') : (b.user?.email ?? '');
        return (
          <Box>
            <Typography variant="body2" fontWeight={600}>{customerName}</Typography>
            {customerSub && <Typography variant="caption" color="text.disabled" display="block">{customerSub}</Typography>}
          </Box>
        );
      },
    },
    { key: 'start', header: 'Start',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(b.startAt)}</Typography> },
    { key: 'end', header: 'End',
      render: (b) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(b.endAt)}</Typography> },
    { key: 'amount', header: 'Amount', align: 'right',
      render: (b) => <Typography variant="body2" fontWeight={700}>{formatINR(Number(b.totalAmount))}</Typography> },
    { key: 'status', header: 'Status',
      render: (b) => (
        <Box>
          <StatusChip tone={bookingTone(b.status)}
            label={b.status === 'PENDING_PAYMENT' ? 'Pending' : b.status.charAt(0) + b.status.slice(1).toLowerCase()} />
          {b.status === 'CANCELLED' && b.cancelReason && (
            <Typography variant="caption" color="text.disabled"
              sx={{
                display: 'block', mt: 0.25, maxWidth: 140,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
              title={b.cancelReason}
            >
              {b.cancelReason}
            </Typography>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/spaces')}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back to Spaces
      </DsButton>

      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}>
        <Typography variant="h3" fontWeight={700}>Slot {slot.code}</Typography>
        <StatusChip tone="neutral"
          label={
            <>
              ₹{Number(slot.hourlyPrice).toLocaleString('en-IN')}/hr
              {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && (
                <> · ₹{Number(slot.dailyPrice).toLocaleString('en-IN')}/day</>
              )}
              {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && (
                <> · ₹{Number(slot.monthlyPrice).toLocaleString('en-IN')}/mo</>
              )}
            </>
          }
        />
      </Stack>
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ color: 'text.secondary', mb: 3 }}>
        <Building2 size={16} color="var(--mui-palette-primary-main, #6366f1)" />
        <Typography variant="body2">{slot.location?.name}</Typography>
        {slot.location?.city && (
          <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
            <MapPin size={11} />
            <Typography variant="body2">{slot.location.city}, {slot.location.state}</Typography>
          </Stack>
        )}
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Total Bookings" value={stats.total ?? 0}
            icon={<CalendarCheck size={16} />} iconTone="primary" />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Confirmed / Completed" value={stats.confirmed ?? 0}
            icon={<CheckCircle2 size={16} />} iconTone="secondary" />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Cancelled" value={stats.cancelled ?? 0}
            icon={<XCircle size={16} />} iconTone="error" />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Revenue" value={formatINR(stats.revenue ?? 0)}
            icon={<IndianRupee size={16} />} iconTone="warning" />
        </Grid>
      </Grid>

      <DsCard
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            Bookings <Typography component="span" color="text.disabled">({bookings.length})</Typography>
          </Typography>
        }
        action={
          (activeCount > 0 || upcomingCount > 0) ? (
            <Stack direction="row" spacing={1}>
              {activeCount > 0 && <StatusChip tone="success" label={`${activeCount} active now`} />}
              {upcomingCount > 0 && <StatusChip tone="info" label={`${upcomingCount} upcoming`} />}
            </Stack>
          ) : undefined
        }
      >
        <DataTable
          rows={sorted}
          rowKey={(b) => b.id}
          columns={columns}
          emptyText="No bookings for this slot yet."
          flush
        />
      </DsCard>
    </Box>
  );
};

export const SlotBookingsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <SlotBookingsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
