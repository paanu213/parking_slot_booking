import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, CalendarCheck, CheckCircle2, XCircle, IndianRupee,
  Clock, CalendarRange, Globe, UserCheck, MapPin, Building2,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Skeleton,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/pricing';

const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) : '-';

type Tense = 'UPCOMING' | 'ACTIVE' | 'PAST';
const getTense = (startAt: string, endAt: string): Tense => {
  const now = Date.now();
  if (now < new Date(startAt).getTime()) return 'UPCOMING';
  if (now > new Date(endAt).getTime())   return 'PAST';
  return 'ACTIVE';
};

const TENSE_META: Record<Tense, { label: string; tone: 'success' | 'warning' | 'info' | 'neutral' }> = {
  UPCOMING: { label: 'Upcoming', tone: 'info' },
  ACTIVE:   { label: 'Active',   tone: 'success' },
  PAST:     { label: 'Past',     tone: 'neutral' },
};

const statusTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED' || s === 'FAILED') return 'danger';
  return 'neutral';
};

const SlotBookingsPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const backTo = searchParams.get('backTo') ?? '/spaces';

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-slot-bookings', id],
    queryFn: async () => (await api.get(`/admin/slots/${id}/bookings`)).data,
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
        <DsButton variant="text" tone="neutral" size="small" startIcon={<ArrowLeft size={14} />}
          onClick={() => navigate(backTo)} sx={{ mb: 1.5, ml: -1 }}
        >
          Back
        </DsButton>
        <DsCard sx={{ textAlign: 'center' }}>
          <Typography color="error.main">Slot not found.</Typography>
        </DsCard>
      </Box>
    );
  }

  const slot  = data.slot;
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

  const columns: readonly ColumnDef<any>[] = [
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
              tone={isMonthly ? 'info' : 'neutral'}
              label={
                <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                  {isMonthly ? <CalendarRange size={10} /> : <Clock size={10} />}
                  {isMonthly ? 'Monthly' : 'Hourly'}
                </Stack>
              }
            />
            {b.isDirectBooking ? (
              <StatusChip
                tone="info"
                label={
                  <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                    <UserCheck size={10} /> Walk-in
                  </Stack>
                }
              />
            ) : (
              <StatusChip
                tone="info"
                label={
                  <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                    <Globe size={10} /> Online
                  </Stack>
                }
              />
            )}
          </Stack>
        );
      },
    },
    { key: 'when', header: 'When',
      render: (b) => b.status !== 'CANCELLED' ? (
        <StatusChip tone={TENSE_META[getTense(b.startAt, b.endAt)].tone as any} label={TENSE_META[getTense(b.startAt, b.endAt)].label} />
      ) : null,
    },
    { key: 'customer', header: 'Customer',
      render: (b) => {
        const name = b.isDirectBooking ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-');
        const sub = b.isDirectBooking ? (b.guestPhone ?? '') : (b.user?.email ?? '');
        return (
          <Box>
            <Typography variant="body2" fontWeight={600}>{name}</Typography>
            {sub && <Typography variant="caption" color="text.disabled">{sub}</Typography>}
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
          <StatusChip
            tone={statusTone(b.status)}
            label={b.status === 'PENDING_PAYMENT' ? 'Pending' : b.status.charAt(0) + b.status.slice(1).toLowerCase()}
          />
          {b.status === 'CANCELLED' && b.cancelReason && (
            <Typography variant="caption" color="text.disabled"
              sx={{ display: 'block', mt: 0.25, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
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
        onClick={() => navigate(backTo)}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back
      </DsButton>

      <PageHeader
        title={
          <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
            <Box component="span">Slot {slot.code}</Box>
            <StatusChip
              tone="neutral"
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
        }
        subtitle={
          <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap">
            <Box sx={{ color: 'primary.main', display: 'flex' }}><Building2 size={14} /></Box>
            <Box component="span">{slot.location?.name}</Box>
            {slot.location?.city && (
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <MapPin size={12} />
                <Box component="span">{slot.location.city}, {slot.location.state}</Box>
              </Stack>
            )}
            {slot.location?.vendor?.businessName && <Box component="span">· {slot.location.vendor.businessName}</Box>}
          </Stack>
        }
      />

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Total Bookings" value={stats.total ?? 0}
            icon={<CalendarCheck size={16} />} iconTone="primary" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Confirmed / Completed" value={stats.confirmed ?? 0}
            icon={<CheckCircle2 size={16} />} iconTone="secondary" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Cancelled" value={stats.cancelled ?? 0}
            icon={<XCircle size={16} />} iconTone="error" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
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
