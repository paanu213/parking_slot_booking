import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Mail, Phone, Calendar, CalendarCheck, IndianRupee,
  ShieldCheck, MapPin, Car, UserRound, UserCheck, Clock,
  CheckCircle2, XCircle, CalendarRange, Globe, Ban, Pencil,
  LayoutGrid, BookOpen, Bike, Truck,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Avatar, Skeleton, Tabs, Tab,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { formatINR } from '@/lib/pricing';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';
import {
  CancelBookingModal, EditBookingModal, type EditBookingForm,
} from '@/components/BookingModals';

// ── Formatters ────────────────────────────────────────────────────────────────
const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) : '-';

const bookingStatusTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED' || s === 'FAILED') return 'danger';
  return 'neutral';
};

const canCancel = (status: string) => ['CONFIRMED', 'PENDING_PAYMENT'].includes(status);

type Tense = 'UPCOMING' | 'ACTIVE' | 'PAST';
const getTense = (startAt: string, endAt: string): Tense => {
  const now = Date.now();
  if (now < new Date(startAt).getTime()) return 'UPCOMING';
  if (now > new Date(endAt).getTime())   return 'PAST';
  return 'ACTIVE';
};

const TENSE_TONE: Record<Tense, 'info' | 'success' | 'neutral'> = {
  UPCOMING: 'info',
  ACTIVE:   'success',
  PAST:     'neutral',
};

const TENSE_LABEL: Record<Tense, string> = {
  UPCOMING: 'Upcoming',
  ACTIVE:   'Active now',
  PAST:     'Past',
};

const VT_ICONS: Record<string, typeof Car> = {
  TWO_WHEELER: Bike,
  FOUR_WHEELER: Car,
  CAR: Car,
  HEAVY: Truck,
};

// ── DetailRow ─────────────────────────────────────────────────────────────────
const DetailRow = ({
  icon, label, value,
}: {
  icon: React.ReactNode;
  label: string;
  value?: React.ReactNode;
}) => {
  if (value == null || value === '') return null;
  return (
    <Stack direction="row" alignItems="flex-start" spacing={1.5}
      sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}
    >
      <Stack direction="row" alignItems="center" spacing={0.75}
        sx={{ width: 136, flexShrink: 0, color: 'text.disabled', pt: 0.1 }}
      >
        {icon}
        <Typography variant="caption" sx={{ lineHeight: 1.4 }}>{label}</Typography>
      </Stack>
      <Typography variant="body2" color="text.primary" sx={{ minWidth: 0, flex: 1 }}>
        {value}
      </Typography>
    </Stack>
  );
};

// ── Tabs ─────────────────────────────────────────────────────────────────────
type TabKey = 'overview' | 'bookings';

// ── Main ──────────────────────────────────────────────────────────────────────
const CustomerDetailsPageBody = () => {
  const { id, phone } = useParams<{ id?: string; phone?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const kind: 'registered' | 'guest' = id ? 'registered' : 'guest';
  const queryKey = ['admin-customer', kind, id ?? phone];
  const queryUrl = kind === 'registered'
    ? `/admin/customers/${id}`
    : `/admin/customers/guest/${encodeURIComponent(phone ?? '')}`;

  const qc = useQueryClient();
  const [tab, setTab]               = useState<TabKey>('overview');
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [editTarget, setEditTarget]     = useState<any | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: async () => (await api.get(queryUrl)).data,
    enabled: Boolean(id || phone),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey });
    qc.invalidateQueries({ queryKey: ['admin-bookings'] });
    qc.invalidateQueries({ queryKey: ['admin-customers'] });
  };

  const cancel = useMutation({
    mutationFn: ({ id: bid, reason }: { id: string; reason: string }) =>
      api.patch(`/admin/bookings/${bid}/cancel`, { reason: reason || undefined }),
    onSuccess: () => { invalidate(); setCancelTarget(null); },
    onError: (err: any) => {
      alert(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to cancel booking.');
    },
  });

  const editBooking = useMutation({
    mutationFn: ({ id: bid, data: form }: { id: string; data: EditBookingForm }) => {
      const payload: any = { ...form };
      if (form.bookingType === 'MONTHLY') delete payload.endAt;
      return api.patch(`/admin/bookings/${bid}/guest`, payload).then((r) => r.data);
    },
    onSuccess: () => { invalidate(); setEditTarget(null); },
    onError: (err: any) => {
      alert(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to save changes.');
    },
  });

  const fallbackName = searchParams.get('name') ?? '';

  // ── Loading ──────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" width={160} height={28} sx={{ mb: 3, borderRadius: 1 }} />
        <Skeleton variant="rectangular" height={96} sx={{ mb: 2, borderRadius: 2 }} />
        <Grid container spacing={2} sx={{ mb: 2.5 }}>
          {[0, 1, 2, 3].map((i) => (
            <Grid item xs={6} lg={3} key={i}>
              <Skeleton variant="rectangular" height={88} sx={{ borderRadius: 2 }} />
            </Grid>
          ))}
        </Grid>
        <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 2 }} />
      </Box>
    );
  }

  // ── Error ────────────────────────────────────────────────────────────────
  if (error || !data?.customer) {
    const apiMsg =
      (error as any)?.response?.data?.error?.message ??
      (error as any)?.response?.data?.message ??
      (error as any)?.message;
    const status = (error as any)?.response?.status;

    return (
      <Box sx={{ p: 3 }}>
        <DsButton
          variant="text" tone="neutral" size="small"
          startIcon={<ArrowLeft size={14} />}
          onClick={() => navigate('/customers')}
          sx={{ mb: 2, ml: -1 }}
        >
          Back to Customers
        </DsButton>
        <DsCard sx={{ textAlign: 'center', py: 4 }}>
          <Typography variant="body2" fontWeight={600} color="error.main">
            Could not load customer details.
          </Typography>
          {apiMsg && (
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
              {status ? `${status}: ` : ''}{apiMsg}
            </Typography>
          )}
        </DsCard>
      </Box>
    );
  }

  // ── Data ─────────────────────────────────────────────────────────────────
  const c: any = data.customer;
  const stats  = data.stats ?? {};
  const bookings: any[] = data.bookings ?? [];

  const tenseRank: Record<string, number> = { ACTIVE: 0, UPCOMING: 1, PAST: 2 };
  const sortedBookings = [...bookings].sort((a, b) => {
    const aCancel = a.status === 'CANCELLED' ? 1 : 0;
    const bCancel = b.status === 'CANCELLED' ? 1 : 0;
    if (aCancel !== bCancel) return aCancel - bCancel;
    const ra = tenseRank[getTense(a.startAt, a.endAt)];
    const rb = tenseRank[getTense(b.startAt, b.endAt)];
    if (ra !== rb) return ra - rb;
    return ra === 2
      ? new Date(b.startAt).getTime() - new Date(a.startAt).getTime()
      : new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
  });

  const upcomingCount = bookings.filter((b) => b.status !== 'CANCELLED' && getTense(b.startAt, b.endAt) === 'UPCOMING').length;
  const activeCount   = bookings.filter((b) => b.status !== 'CANCELLED' && getTense(b.startAt, b.endAt) === 'ACTIVE').length;

  const displayName  = c.fullName ?? c.name ?? fallbackName ?? '-';
  const displayPhone = c.phone ?? phone ?? '-';

  // ── Booking columns ───────────────────────────────────────────────────────
  const columns: readonly ColumnDef<any>[] = [
    { key: 'ref', header: 'Reference',
      render: (b) => (
        <Box>
          <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{b.displayId ?? b.reference}</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', fontFamily: 'monospace' }}>{b.reference}</Typography>
        </Box>
      ),
    },
    { key: 'space', header: 'Space · Slot',
      render: (b) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{b.slot?.location?.name ?? '-'}</Typography>
          <Typography variant="caption" color="text.disabled">
            <Box component="span" sx={{ fontFamily: 'monospace' }}>{b.slot?.code}</Box>
            {b.slot?.location?.city && <> · {b.slot.location.city}</>}
          </Typography>
        </Box>
      ),
    },
    { key: 'type', header: 'Type',
      render: (b) => {
        const isMonthly = b.bookingType === 'MONTHLY';
        const isDaily   = b.bookingType === 'DAILY';
        return (
          <Stack direction="row" spacing={0.5} flexWrap="wrap">
            <StatusChip
              tone={isMonthly ? 'primary' : isDaily ? 'info' : 'neutral'}
              label={
                <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                  {isMonthly ? <CalendarRange size={10} /> : <Clock size={10} />}
                  {isMonthly ? 'Monthly' : isDaily ? 'Daily' : 'Hourly'}
                </Stack>
              }
            />
            {b.isDirectBooking && (
              <StatusChip tone="warning" label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><UserCheck size={10} />Walk-in</Stack>} />
            )}
          </Stack>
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
          <StatusChip tone={bookingStatusTone(b.status)}
            label={b.status === 'PENDING_PAYMENT' ? 'Pending' : b.status.charAt(0) + b.status.slice(1).toLowerCase()} />
          {b.status !== 'CANCELLED' && (
            <StatusChip tone={TENSE_TONE[getTense(b.startAt, b.endAt)]}
              label={TENSE_LABEL[getTense(b.startAt, b.endAt)]}
              sx={{ ml: 0.5 }}
            />
          )}
          {b.status === 'CANCELLED' && b.cancelReason && (
            <Typography variant="caption" color="text.disabled"
              sx={{ display: 'block', mt: 0.25, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={b.cancelReason}
            >
              {b.cancelReason}
            </Typography>
          )}
        </Box>
      ),
    },
    { key: 'actions', header: '', align: 'right',
      render: (b) => (b.isDirectBooking || canCancel(b.status)) ? (
        <KebabMenu>
          {b.isDirectBooking && (
            <MenuItem icon={<Pencil className="h-4 w-4" />} onClick={() => setEditTarget(b)}>
              Edit Booking
            </MenuItem>
          )}
          {canCancel(b.status) && (
            <MenuItem variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => setCancelTarget(b)}>
              Cancel Booking
            </MenuItem>
          )}
        </KebabMenu>
      ) : null,
    },
  ];

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box sx={{ p: 3 }}>
      {/* Back */}
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/customers')}
        sx={{ mb: 2, ml: -1 }}
      >
        Customers
      </DsButton>

      {/* Profile header card */}
      <DsCard sx={{ mb: 2.5 }}>
        <Stack direction="row" alignItems="flex-start" spacing={2.5} flexWrap="wrap">
          <Avatar sx={{
            width: 60, height: 60, fontSize: 22, fontWeight: 700,
            bgcolor: kind === 'registered' ? 'primary.light' : 'warning.light',
            color: kind === 'registered' ? 'primary.dark'  : 'warning.dark',
            flexShrink: 0,
          }}>
            {(displayName?.[0] ?? '?').toUpperCase()}
          </Avatar>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 0.5 }}>
              <Typography variant="h4" fontWeight={700} sx={{ lineHeight: 1.3 }}>{displayName}</Typography>
              {kind === 'registered' ? (
                <>
                  <StatusChip
                    tone="primary"
                    label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><UserRound size={11} />Registered</Stack>}
                  />
                  {c.status && (
                    <StatusChip
                      tone={c.status === 'ACTIVE' ? 'success' : 'neutral'}
                      label={c.status.charAt(0) + c.status.slice(1).toLowerCase()}
                    />
                  )}
                </>
              ) : (
                <StatusChip
                  tone="warning"
                  label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><UserCheck size={11} />Walk-in Guest</Stack>}
                />
              )}
            </Stack>

            <Stack direction="row" alignItems="center" spacing={2} flexWrap="wrap">
              {displayPhone !== '-' && (
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <Phone size={13} color="var(--mui-palette-text-disabled, #94a3b8)" />
                  <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{displayPhone}</Typography>
                </Stack>
              )}
              {kind === 'registered' && c.email && (
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <Mail size={13} color="var(--mui-palette-text-disabled, #94a3b8)" />
                  <Typography variant="body2" color="text.secondary">{c.email}</Typography>
                  {c.emailVerified
                    ? <StatusChip tone="success" label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><CheckCircle2 size={10} />Verified</Stack>} />
                    : <StatusChip tone="warning" label="Unverified" />}
                </Stack>
              )}
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <Calendar size={13} color="var(--mui-palette-text-disabled, #94a3b8)" />
                <Typography variant="caption" color="text.secondary">
                  {kind === 'registered'
                    ? `Joined ${fmtDate(c.createdAt)}`
                    : `First seen ${fmtDate(c.firstSeen)} · Last ${fmtDate(c.lastSeen)}`}
                </Typography>
              </Stack>
            </Stack>
          </Box>
        </Stack>
      </DsCard>

      {/* Stat row */}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Total Bookings" value={stats.bookingsTotal ?? 0}
            icon={<CalendarCheck size={16} />} iconTone="primary"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Confirmed" value={stats.bookingsConfirmed ?? 0}
            icon={<CheckCircle2 size={16} />} iconTone="secondary"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Cancelled" value={stats.bookingsCancelled ?? 0}
            icon={<XCircle size={16} />} iconTone="error"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Total Spent" value={formatINR(stats.totalSpent ?? 0)}
            caption="Confirmed + completed"
            icon={<IndianRupee size={16} />} iconTone="warning"
          />
        </Grid>
      </Grid>

      {/* Tab navigation */}
      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab value="overview" label={
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <LayoutGrid size={15} />
              <span>Overview</span>
            </Stack>
          } />
          <Tab value="bookings" label={
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <BookOpen size={15} />
              <span>Bookings</span>
              <Box component="span" sx={{
                fontSize: 11, fontWeight: 700, bgcolor: 'primary.main', color: 'white',
                borderRadius: 10, px: 0.75, py: 0.1, lineHeight: 1.6,
              }}>
                {bookings.length}
              </Box>
            </Stack>
          } />
        </Tabs>
      </Box>

      {/* Overview tab */}
      {tab === 'overview' && (
        <Grid container spacing={2} alignItems="stretch">
          {/* Contact details */}
          <Grid item xs={12} lg={6} sx={{ display: 'flex', flexDirection: 'column' }}>
            <DsCard title="Contact Details" sx={{ flex: 1 }}>
              <Stack sx={{ mt: -0.5 }}>
                <DetailRow
                  icon={<UserRound size={13} />}
                  label={kind === 'registered' ? 'Full Name' : 'Guest Name'}
                  value={displayName}
                />
                <DetailRow icon={<Phone size={13} />} label="Phone" value={displayPhone} />
                {kind === 'registered' && (
                  <DetailRow icon={<Mail size={13} />} label="Email" value={
                    <Stack component="span" direction="row" alignItems="center" spacing={0.75}>
                      {c.email ?? '-'}
                      {c.emailVerified
                        ? <StatusChip tone="success" label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><CheckCircle2 size={10} />Verified</Stack>} />
                        : <StatusChip tone="warning" label="Unverified" />}
                    </Stack>
                  } />
                )}
                {kind === 'registered' && c.provider && c.provider !== 'EMAIL' && (
                  <DetailRow icon={<ShieldCheck size={13} />} label="Sign-in via" value={c.provider} />
                )}
                <DetailRow
                  icon={<Calendar size={13} />}
                  label={kind === 'registered' ? 'Registered' : 'First Booking'}
                  value={fmtDate(kind === 'registered' ? c.createdAt : c.firstSeen)}
                />
                {kind === 'guest' && (
                  <DetailRow icon={<Calendar size={13} />} label="Last Booking" value={fmtDate(c.lastSeen)} />
                )}
                {kind === 'registered' && c.updatedAt && (
                  <DetailRow icon={<Calendar size={13} />} label="Last Updated" value={fmtDate(c.updatedAt)} />
                )}
              </Stack>
            </DsCard>
          </Grid>

          {/* Vehicles / Activity */}
          <Grid item xs={12} lg={6} sx={{ display: 'flex', flexDirection: 'column' }}>
            {kind === 'guest' ? (
              <DsCard title="Vehicles & Spaces" sx={{ flex: 1 }}>
                {stats.vehicles?.length > 0 ? (
                  <Grid container spacing={1.5}>
                    {stats.vehicles.map((v: any) => {
                      const VIcon = VT_ICONS[v.type] ?? Car;
                      return (
                        <Grid item xs={12} sm={6} key={v.number}>
                          <Stack
                            direction="row" alignItems="center" spacing={1.5}
                            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, px: 1.5, py: 1.25, height: '100%' }}
                          >
                            <Box sx={{
                              width: 36, height: 36, borderRadius: 1.5, flexShrink: 0,
                              bgcolor: 'action.hover', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            }}>
                              <VIcon size={18} color="var(--mui-palette-text-secondary, #64748b)" />
                            </Box>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                                {v.number}
                              </Typography>
                              {v.model && (
                                <Typography variant="caption" color="text.disabled" noWrap>{v.model}</Typography>
                              )}
                            </Box>
                          </Stack>
                        </Grid>
                      );
                    })}
                  </Grid>
                ) : (
                  <Box sx={{ py: 2, textAlign: 'center' }}>
                    <Car size={28} color="var(--mui-palette-text-disabled, #94a3b8)" />
                    <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
                      No vehicle information recorded
                    </Typography>
                  </Box>
                )}

                {stats.locations?.length > 0 && (
                  <Box sx={{ mt: 2.5 }}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1.25 }}>
                      Spaces Visited
                    </Typography>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ gap: 0.75 }}>
                      {stats.locations.map((loc: string) => (
                        <StatusChip
                          key={loc} tone="neutral"
                          label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><MapPin size={10} />{loc}</Stack>}
                        />
                      ))}
                    </Stack>
                  </Box>
                )}
              </DsCard>
            ) : (
              <DsCard title="Account Activity" sx={{ flex: 1 }}>
                <Stack sx={{ mt: -0.5 }}>
                  <DetailRow icon={<Calendar size={13} />} label="Joined" value={fmtDate(c.createdAt)} />
                  <DetailRow icon={<Calendar size={13} />} label="Last Updated" value={fmtDate(c.updatedAt)} />
                  {kind === 'registered' && c.provider && (
                    <DetailRow icon={<ShieldCheck size={13} />} label="Auth Provider" value={c.provider} />
                  )}
                </Stack>
                {stats.bookingsTotal === 0 && (
                  <Box sx={{
                    mt: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
                    bgcolor: 'action.hover', px: 1.5, py: 1.25,
                  }}>
                    <Typography variant="caption" color="text.secondary">
                      No bookings made yet.
                    </Typography>
                  </Box>
                )}
              </DsCard>
            )}
          </Grid>

          {/* Latest booking preview */}
          {sortedBookings.length > 0 && (
            <Grid item xs={12}>
              <DsCard
                disableContentPadding
                title={
                  <Typography variant="subtitle2" fontWeight={700}>
                    Latest Booking
                  </Typography>
                }
                action={
                  bookings.length > 1 ? (
                    <DsButton variant="text" tone="primary" size="small" onClick={() => setTab('bookings')}>
                      View all {bookings.length}
                    </DsButton>
                  ) : undefined
                }
              >
                <DataTable
                  rows={sortedBookings.slice(0, 1)}
                  rowKey={(b) => b.id}
                  columns={columns}
                  emptyText="No bookings."
                  flush
                />
              </DsCard>
            </Grid>
          )}
        </Grid>
      )}

      {/* Bookings tab */}
      {tab === 'bookings' && (
        <DsCard
          disableContentPadding
          title={
            <Typography variant="subtitle2" fontWeight={700}>
              All Bookings
              <Typography component="span" color="text.disabled" sx={{ ml: 1 }}>({bookings.length})</Typography>
            </Typography>
          }
          action={
            (upcomingCount > 0 || activeCount > 0) ? (
              <Stack direction="row" spacing={1}>
                {activeCount > 0 && <StatusChip tone="success" label={`${activeCount} active`} />}
                {upcomingCount > 0 && <StatusChip tone="info" label={`${upcomingCount} upcoming`} />}
              </Stack>
            ) : undefined
          }
        >
          <DataTable
            rows={sortedBookings}
            rowKey={(b) => b.id}
            columns={columns}
            emptyText="No bookings yet."
            flush
          />
        </DsCard>
      )}

      {/* Modals */}
      {cancelTarget && (
        <CancelBookingModal
          booking={cancelTarget}
          onClose={() => !cancel.isPending && setCancelTarget(null)}
          onConfirm={(reason) => cancel.mutate({ id: cancelTarget.id, reason })}
          isPending={cancel.isPending}
        />
      )}
      {editTarget && (
        <EditBookingModal
          booking={editTarget}
          onClose={() => !editBooking.isPending && setEditTarget(null)}
          onSave={(data) => editBooking.mutate({ id: editTarget.id, data })}
          isPending={editBooking.isPending}
        />
      )}
    </Box>
  );
};

export const CustomerDetailsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <CustomerDetailsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
