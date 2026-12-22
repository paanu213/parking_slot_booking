import { useEffect, Suspense } from 'react';
import { BrowserRouter, Route, Routes, Link, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Clock, CheckCircle2, Layers, CalendarCheck, CircleDot, Wallet, TrendingUp, ArrowRight, Percent } from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard as DsStatCard, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Skeleton,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { AppShell } from '@/components/AppShell';
import { lazyPage } from '@/lib/lazyPage';
import { PageLoader } from '@/components/PageLoader';
const ParkingSpacesPage = lazyPage(() => import('@/pages/ParkingSpacesPage').then((m) => ({ default: m.ParkingSpacesPage })));
const MyRequestsPage = lazyPage(() => import('@/pages/MyRequestsPage').then((m) => ({ default: m.MyRequestsPage })));
const AddParkingSpacePage = lazyPage(() => import('@/pages/AddParkingSpacePage').then((m) => ({ default: m.AddParkingSpacePage })));
const BookingsPage = lazyPage(() => import('@/pages/BookingsPage').then((m) => ({ default: m.BookingsPage })));
const CommissionsPage = lazyPage(() => import('@/pages/CommissionsPage').then((m) => ({ default: m.CommissionsPage })));
const SlotBookingsPage = lazyPage(() => import('@/pages/SlotBookingsPage').then((m) => ({ default: m.SlotBookingsPage })));
const ProfilePage = lazyPage(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const LoginPage = lazyPage(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazyPage(() => import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const SubmitSpacePage = lazyPage(() => import('@/pages/SubmitSpacePage').then((m) => ({ default: m.SubmitSpacePage })));

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

const HydrateSession = () => {
  const setSession = useAuth((s) => s.setSession);
  useEffect(() => {
    api
      .get('/auth/me')
      .then((r) => setSession(r.data?.user ?? null))
      .catch(() => setSession(null));
  }, [setSession]);
  return null;
};

const fmtDate = (d: string) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const bookingTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING' || s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED') return 'danger';
  return 'neutral';
};

const DashboardBody = () => {
  const { data: locData, isLoading: locLoading } = useQuery({
    queryKey: ['vendor-spaces'],
    queryFn: async () => (await api.get('/vendor/locations')).data,
  });
  const { data: bookingData, isLoading: bookingLoading } = useQuery({
    queryKey: ['vendor-bookings'],
    queryFn: async () => (await api.get('/vendor/bookings')).data,
  });
  const { data: commission } = useQuery({
    queryKey: ['vendor-commission-summary', { period: 'month' }],
    queryFn: async () => (await api.get('/vendor/commission/summary', { params: { period: 'month' } })).data,
  });

  const locations: any[] = locData?.items ?? [];
  const bookings: any[] = bookingData?.items ?? [];
  const now = Date.now();

  // Today's window
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayEnd   = new Date(); todayEnd.setHours(23, 59, 59, 999);

  // Location stats
  const pendingSubmissions = locations.filter((l) => l.approvalStatus === 'PENDING_REVIEW').length;
  const approvedLocations = locations.filter((l) => l.approvalStatus === 'APPROVED');
  const allActiveSlots = approvedLocations.flatMap((l) =>
    l.slots.filter((s: any) => s.status === 'ACTIVE'),
  );
  const activeSlotIds = new Set(allActiveSlots.map((s: any) => s.id));

  // Reserved = CONFIRMED bookings whose window covers right now
  const reservedSlotIds = new Set(
    bookings
      .filter(
        (b) =>
          b.status === 'CONFIRMED' &&
          new Date(b.startAt).getTime() <= now &&
          new Date(b.endAt).getTime() >= now,
      )
      .map((b) => b.slot?.id)
      .filter((id: string | undefined) => id && activeSlotIds.has(id)),
  );

  const totalActive   = allActiveSlots.length;
  const totalReserved = reservedSlotIds.size;
  const totalFree     = totalActive - totalReserved;

  // Booking revenue stats
  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const revenue = confirmedBookings.reduce((sum: number, b: any) => sum + Number(b.totalAmount), 0);

  // Today's stats
  const todayBookings = bookings.filter((b) => {
    const t = new Date(b.createdAt).getTime();
    return t >= todayStart.getTime() && t <= todayEnd.getTime();
  });
  const todayRevenue = todayBookings
    .filter((b) => b.status === 'CONFIRMED')
    .reduce((sum: number, b: any) => sum + Number(b.totalAmount), 0);

  // Recent bookings (last 5)
  const recentBookings = [...bookings]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  const loading = locLoading || bookingLoading;

  const StatTile = ({
    icon, label, value, caption, iconTone, linkTo,
  }: {
    icon: React.ReactNode;
    label: string;
    value: number | string;
    caption?: string;
    iconTone?: any;
    linkTo?: string;
  }) => {
    // Full-height wrapper so every tile in a Grid row renders at the same
    // size, regardless of whether it has a caption / link / long label.
    const fullSize = { width: '100%', height: '100%', minHeight: 128, display: 'flex' } as const;
    if (loading) {
      return (
        <Box sx={{
          ...fullSize,
          flexDirection: 'column', gap: 0.75,
          p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper',
        }}>
          <Skeleton width="50%" />
          <Skeleton width="33%" height={28} />
          <Skeleton width="66%" />
        </Box>
      );
    }
    const card = (
      <Box sx={{ ...fullSize, '& > *': { flex: 1, width: '100%' } }}>
        <DsStatCard label={label} value={value} caption={caption} icon={icon} iconTone={iconTone} />
      </Box>
    );
    return linkTo
      ? <Box component={Link} to={linkTo} sx={{ ...fullSize, textDecoration: 'none', color: 'inherit' }}>{card}</Box>
      : card;
  };

  const recentColumns: ColumnDef<any>[] = [
    { key: 'customer', header: 'Guest / Customer',
      render: (b) => (
        <Box>
          <Typography variant="body2" fontWeight={500}>
            {b.isDirectBooking ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-')}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {b.isDirectBooking ? (b.guestPhone ?? 'Direct') : (b.user?.email ?? '')}
          </Typography>
        </Box>
      ),
    },
    { key: 'slot', header: 'Space · Slot',
      render: (b) => (
        <Typography variant="body2">
          {b.slot?.location?.name ?? '-'}
          <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 0.5, fontFamily: 'monospace' }}>
            · {b.slot?.code}
          </Typography>
        </Typography>
      ),
    },
    { key: 'date', header: 'Date',
      render: (b) => <Typography variant="caption" color="text.secondary">{fmtDate(b.startAt)}</Typography>,
    },
    { key: 'amount', header: 'Amount', align: 'right',
      render: (b) => <Typography variant="body2" fontWeight={700}>₹{Number(b.totalAmount).toLocaleString('en-IN')}</Typography>,
    },
    { key: 'status', header: 'Status',
      render: (b) => <StatusChip tone={bookingTone(b.status)} label={b.status} />,
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Dashboard"
        subtitle={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      />

      <Typography variant="caption" fontWeight={700} color="text.disabled" display="block"
        sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1 }}
      >
        Parking Spaces
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }} alignItems="stretch">
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<Clock size={16} />} iconTone="warning"
            label="Pending Approval" value={pendingSubmissions}
            caption="awaiting admin review" linkTo="/spaces"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<Layers size={16} />} iconTone="primary"
            label="Active Slots" value={totalActive}
            caption={`across ${approvedLocations.length} approved location${approvedLocations.length !== 1 ? 's' : ''}`}
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<CircleDot size={16} />} iconTone="error"
            label="Currently Reserved" value={totalReserved}
            caption="slots occupied right now"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<CheckCircle2 size={16} />} iconTone="secondary"
            label="Currently Free" value={totalFree}
            caption="slots available right now"
          />
        </Grid>
      </Grid>

      <Typography variant="caption" fontWeight={700} color="text.disabled" display="block"
        sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1 }}
      >
        Bookings
      </Typography>
      <Grid container spacing={2} sx={{ mb: 3 }} alignItems="stretch">
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<CalendarCheck size={16} />} iconTone="secondary"
            label="Confirmed Bookings" value={confirmedBookings.length}
            caption="all time" linkTo="/bookings"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<Clock size={16} />} iconTone="warning"
            label="Pending Payment"
            value={bookings.filter((b) => b.status === 'PENDING_PAYMENT').length}
            caption="awaiting payment"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<Wallet size={16} />} iconTone="primary"
            label="Total Revenue"
            value={`₹${revenue.toLocaleString('en-IN')}`}
            caption="from confirmed bookings"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
          <StatTile icon={<TrendingUp size={16} />} iconTone="secondary"
            label="Today's Earnings"
            value={`₹${todayRevenue.toLocaleString('en-IN')}`}
            caption={`${todayBookings.length} booking${todayBookings.length !== 1 ? 's' : ''} today`}
          />
        </Grid>
      </Grid>

      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
        <Typography variant="caption" fontWeight={700} color="text.disabled"
          sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
        >
          Commission Payable · This Month
        </Typography>
        <DsButton component={Link} to="/commissions" variant="text" tone="primary" size="small"
          endIcon={<ArrowRight size={12} />}
        >
          View details
        </DsButton>
      </Stack>
      <Grid container spacing={2} sx={{ mb: 3 }} alignItems="stretch">
        <Grid item xs={12} sm={6} lg={4} sx={{ display: 'flex' }}>
          <StatTile icon={<Percent size={16} />} iconTone="warning"
            label="Total Commission"
            value={`₹${Number(commission?.totalCommission ?? 0).toLocaleString('en-IN')}`}
            caption={`at ${commission?.rate ?? '-'}% rate`}
            linkTo="/commissions"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={4} sx={{ display: 'flex' }}>
          <StatTile icon={<CheckCircle2 size={16} />} iconTone="secondary"
            label="Paid"
            value={`₹${Number(commission?.paidCommission ?? 0).toLocaleString('en-IN')}`}
            caption="settled with company"
          />
        </Grid>
        <Grid item xs={12} sm={6} lg={4} sx={{ display: 'flex' }}>
          <StatTile icon={<Clock size={16} />} iconTone="error"
            label="Pending"
            value={`₹${Number(commission?.pendingCommission ?? 0).toLocaleString('en-IN')}`}
            caption="to be paid"
          />
        </Grid>
      </Grid>

      <DsCard
        disableContentPadding
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <CalendarCheck size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Typography variant="subtitle2" fontWeight={700}>Recent Bookings</Typography>
          </Stack>
        }
        action={
          <DsButton component={Link} to="/bookings" variant="text" tone="primary" size="small"
            endIcon={<ArrowRight size={12} />}
          >
            View all
          </DsButton>
        }
      >
        <DataTable
          rows={recentBookings}
          rowKey={(b) => b.id}
          columns={recentColumns}
          loading={loading}
          emptyText="No bookings yet."
          flush
        />
      </DsCard>
    </Box>
  );
};

const Dashboard = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <DashboardBody />
    </ToastProvider>
  </DesignSystemProvider>
);

const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const loc = useLocation();

  if (loading) {
    return <PageLoader />;
  }

  // Preserve the page the user was trying to reach so the login flow can
  // send them back there on success.
  const loginUrl =
    loc.pathname === '/login'
      ? '/login'
      : `/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`;

  if (!user) return <Navigate to={loginUrl} replace />;
  // The user is allowed in if they're a full vendor OR they have at least one
  // listing request pending review. The backend's requireVendorPortal gate
  // enforces this per-request; the flag mirrors that for the frontend.
  const canAccess = user.canAccessVendorPortal ?? (user.role === 'VENDOR');
  if (!canAccess) return <Navigate to={loginUrl} replace />;

  // Lead-only users don't have the Vendor row yet, so the Dashboard's
  // vendor-only widgets don't apply. Send them to My Requests instead —
  // that's where they'll see their submission status.
  if (user.role !== 'VENDOR' && loc.pathname === '/') {
    return <Navigate to="/my-requests" replace />;
  }

  return <>{children}</>;
};

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <HydrateSession />
        <Suspense fallback={<PageLoader />}>
<Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/*"
            element={
              <AuthGuard>
                <AppShell>
                  <Suspense fallback={<PageLoader />}>
<Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/spaces" element={<ParkingSpacesPage />} />
                    <Route path="/spaces/add" element={<AddParkingSpacePage />} />
                    <Route path="/my-requests" element={<MyRequestsPage />} />
                    <Route path="/submit-space" element={<SubmitSpacePage />} />
                    <Route path="/slots/:id/bookings" element={<SlotBookingsPage />} />
                    <Route path="/bookings" element={<BookingsPage />} />
                    <Route path="/commissions" element={<CommissionsPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                  </Routes>
</Suspense>
                </AppShell>
              </AuthGuard>
            }
          />
        </Routes>
</Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
