import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card, StatCard, DataTable, StatusChip, Button,
  Stack, Grid, Box, Typography, Chip,
  Menu, MenuItem, ListItemIcon, ListItemText,
  Tabs, Tab,
  type ColumnDef,
} from '@ps/ui/mui';
import TrendingUpRoundedIcon        from '@mui/icons-material/esm/TrendingUpRounded';
import EventAvailableRoundedIcon    from '@mui/icons-material/esm/EventAvailableRounded';
import CheckCircleRoundedIcon       from '@mui/icons-material/esm/CheckCircleRounded';
import CancelRoundedIcon            from '@mui/icons-material/esm/CancelRounded';
import PlaceRoundedIcon             from '@mui/icons-material/esm/PlaceRounded';
import GroupsRoundedIcon            from '@mui/icons-material/esm/GroupsRounded';
import ErrorOutlineRoundedIcon      from '@mui/icons-material/esm/ErrorOutlineRounded';
import ShowChartRoundedIcon         from '@mui/icons-material/esm/ShowChartRounded';
import PercentRoundedIcon           from '@mui/icons-material/esm/PercentRounded';
import AccountBalanceWalletRounded  from '@mui/icons-material/esm/AccountBalanceWalletRounded';
import AccessTimeRoundedIcon        from '@mui/icons-material/esm/AccessTimeRounded';
import DescriptionRoundedIcon       from '@mui/icons-material/esm/DescriptionRounded';
import DateRangeRoundedIcon         from '@mui/icons-material/esm/DateRangeRounded';
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/esm/KeyboardArrowDownRounded';
import FiberManualRecordRoundedIcon from '@mui/icons-material/esm/FiberManualRecordRounded';
import { api } from '@/lib/api';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const inr = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

const fmtDate = (d: string) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

type RangeKey =
  | 'today' | 'this_week' | 'this_month' | 'this_year'
  | 'last_week' | 'last_month' | 'last_year'
  | 'this_fy' | 'last_fy' | 'custom';

interface DateRange { start: Date; end: Date; label: string }

function buildRange(key: RangeKey, custom?: { start: string; end: string }): DateRange {
  const now    = new Date();
  const todayS = new Date(now); todayS.setHours(0,  0,  0,   0);
  const todayE = new Date(now); todayE.setHours(23, 59, 59, 999);

  switch (key) {
    case 'today':
      return { start: todayS, end: todayE, label: 'Today' };
    case 'this_week': {
      const mon = new Date(todayS);
      mon.setDate(todayS.getDate() - ((now.getDay() + 6) % 7));
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6); sun.setHours(23, 59, 59, 999);
      return { start: mon, end: sun, label: 'This Week' };
    }
    case 'this_month': {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      const e = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      return { start: s, end: e, label: 'This Month' };
    }
    case 'this_year': {
      const s = new Date(now.getFullYear(), 0, 1);
      const e = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      return { start: s, end: e, label: 'This Year' };
    }
    case 'last_week': {
      const thisMon = new Date(todayS);
      thisMon.setDate(todayS.getDate() - ((now.getDay() + 6) % 7));
      const lastMon = new Date(thisMon); lastMon.setDate(thisMon.getDate() - 7);
      const lastSun = new Date(thisMon); lastSun.setDate(thisMon.getDate() - 1); lastSun.setHours(23, 59, 59, 999);
      return { start: lastMon, end: lastSun, label: 'Last Week' };
    }
    case 'last_month': {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start: s, end: e, label: 'Last Month' };
    }
    case 'last_year': {
      const s = new Date(now.getFullYear() - 1, 0, 1);
      const e = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
      return { start: s, end: e, label: 'Last Year' };
    }
    case 'this_fy': {
      const fyY = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      const s = new Date(fyY, 3, 1);
      const e = new Date(fyY + 1, 2, 31, 23, 59, 59, 999);
      return { start: s, end: e, label: `FY ${fyY}–${String(fyY + 1).slice(2)}` };
    }
    case 'last_fy': {
      const fyY = (now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1) - 1;
      const s = new Date(fyY, 3, 1);
      const e = new Date(fyY + 1, 2, 31, 23, 59, 59, 999);
      return { start: s, end: e, label: `FY ${fyY}–${String(fyY + 1).slice(2)}` };
    }
    case 'custom':
      if (custom?.start && custom?.end) {
        const s = new Date(custom.start + 'T00:00:00');
        const e = new Date(custom.end   + 'T23:59:59');
        const fmt = (d: Date) =>
          d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
        return { start: s, end: e, label: `${fmt(s)} – ${fmt(e)}` };
      }
      return { start: todayS, end: todayE, label: 'Custom' };
    default:
      return { start: todayS, end: todayE, label: 'Today' };
  }
}

const QUICK_RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today',      label: 'Today' },
  { key: 'this_week',  label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'this_year',  label: 'This Year' },
];
const MORE_RANGES: { key: RangeKey; label: string }[] = [
  { key: 'last_week',  label: 'Last Week' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_year',  label: 'Last Year' },
  { key: 'this_fy',    label: 'This Financial Year' },
  { key: 'last_fy',    label: 'Last Financial Year' },
  { key: 'custom',     label: 'Custom Range...' },
];

const BOOKING_STATUS_TONE: Record<string, React.ComponentProps<typeof StatusChip>['tone']> = {
  CONFIRMED: 'success',
  PENDING:   'warning',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
};

// ─── Pending list row ─────────────────────────────────────────────────────────
const PendingRow = ({
  title, subtitle, badge, right, to,
}: {
  title: React.ReactNode; subtitle?: React.ReactNode;
  badge?: React.ReactNode; right: React.ReactNode;
  to?: string;
}) => (
  <Stack
    direction="row"
    alignItems="center"
    justifyContent="space-between"
    spacing={2}
    sx={{
      py: 1.25,
      borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 },
      ...(to ? { cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } } : {}),
      transition: 'background-color 150ms',
    }}
    {...(to ? { component: RouterLink, to } : {})}
  >
    <Box sx={{ minWidth: 0, flex: 1 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography variant="body2" fontWeight={600} noWrap>{title}</Typography>
        {badge}
      </Stack>
      {subtitle && (
        <Typography variant="caption" color="text.secondary" noWrap display="block">
          {subtitle}
        </Typography>
      )}
    </Box>
    <Box sx={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>{right}</Box>
  </Stack>
);

// ─── Overview ─────────────────────────────────────────────────────────────────
const OverviewInner = () => {
  const client = useQueryClient();

  const [rangeKey,    setRangeKey]    = useState<RangeKey>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd,   setCustomEnd]   = useState('');
  const [moreAnchor,  setMoreAnchor]  = useState<HTMLElement | null>(null);
  const [showCustom,  setShowCustom]  = useState(false);

  const range = buildRange(
    rangeKey,
    rangeKey === 'custom' ? { start: customStart, end: customEnd } : undefined,
  );

  const { data: stats, isLoading } = useQuery({
    queryKey: ['admin-stats', range.start.toISOString(), range.end.toISOString()],
    queryFn: async () =>
      (await api.get('/admin/stats', {
        params: { start: range.start.toISOString(), end: range.end.toISOString() },
      })).data,
    refetchInterval: 60_000,
    enabled: rangeKey !== 'custom' || (customStart !== '' && customEnd !== ''),
  });

  const { data: commission } = useQuery({
    queryKey: ['admin-commission-overview'],
    queryFn: async () => (await api.get('/admin/commission/summary')).data,
    refetchInterval: 60_000,
  });

  const approve = useMutation({
    mutationFn: ({ type, id }: { type: 'vendor' | 'space'; id: string }) =>
      type === 'vendor'
        ? api.post(`/admin/vendors/${id}/approve`)
        : api.post(`/admin/spaces/${id}/approve`),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['admin-stats'] });
      client.invalidateQueries({ queryKey: ['vendors'] });
      client.invalidateQueries({ queryKey: ['admin-spaces'] });
    },
  });

  const selectRange = (key: RangeKey) => {
    setRangeKey(key);
    setMoreAnchor(null);
    setShowCustom(key === 'custom');
  };

  const activeIsMore = MORE_RANGES.some((r) => r.key === rangeKey);
  const quickTabIndex = QUICK_RANGES.findIndex((r) => r.key === rangeKey);

  const bookings: any[] = stats?.recent?.bookings ?? [];

  const bookingColumns: ColumnDef<any>[] = useMemo(() => [
    {
      key: 'customer', header: 'Customer',
      render: (b) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {b.isDirectBooking ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-')}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {b.isDirectBooking ? (b.guestPhone ?? 'Direct booking') : (b.user?.email ?? '')}
          </Typography>
        </Box>
      ),
    },
    {
      key: 'space', header: 'Space / Slot',
      render: (b) => (
        <Typography variant="body2">
          {b.slot?.location?.name}
          <Typography component="span" variant="caption" color="text.secondary" ml={0.5} fontFamily="monospace">
            · {b.slot?.code}
          </Typography>
        </Typography>
      ),
    },
    {
      key: 'date', header: 'Date',
      render: (b) => <Typography variant="caption" color="text.secondary">{fmtDate(b.startAt)}</Typography>,
    },
    {
      key: 'hrs', header: 'Hrs', align: 'right',
      render: (b) => {
        const hrs = Math.max(1, Math.ceil(
          (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 3_600_000,
        ));
        return (
          <Typography variant="body2">
            <strong>{hrs}</strong> <Typography component="span" variant="caption" color="text.secondary">hr{hrs !== 1 ? 's' : ''}</Typography>
          </Typography>
        );
      },
    },
    {
      key: 'amt', header: 'Amount', align: 'right',
      render: (b) => <Typography variant="body2" fontWeight={700}>{inr(Number(b.totalAmount))}</Typography>,
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (b) => <StatusChip tone={BOOKING_STATUS_TONE[b.status] ?? 'neutral'} label={b.status} />,
    },
  ], []);

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Dashboard"
        subtitle={todayLabel}
        actions={
          <Chip
            icon={<FiberManualRecordRoundedIcon sx={{ fontSize: 10, color: 'success.main !important' }} />}
            label="Live"
            variant="outlined"
            size="small"
          />
        }
      />

      {/* ══ Period Analysis card ═════════════════════════════════════════════ */}
      <Card sx={{ mb: 3 }} disableContentPadding>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          alignItems={{ md: 'flex-start' }}
          justifyContent="space-between"
          spacing={2}
          sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {/* Left */}
          <Stack direction="row" alignItems="center" spacing={1} sx={{ pt: 0.5 }}>
            <DateRangeRoundedIcon color="primary" fontSize="small" />
            <Typography variant="subtitle2" fontWeight={700}>Period Analysis</Typography>
            <Chip
              label={range.label}
              size="small"
              sx={{ bgcolor: 'primary.light', color: 'primary.dark', fontWeight: 600 }}
            />
          </Stack>

          {/* Right controls column */}
          <Stack alignItems={{ md: 'flex-end' }} spacing={1.5}>
            <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
              <Tabs
                value={quickTabIndex === -1 ? false : quickTabIndex}
                onChange={(_, i) => selectRange(QUICK_RANGES[i].key)}
                variant="scrollable"
                scrollButtons={false}
                sx={{
                  minHeight: 36,
                  bgcolor: 'action.hover',
                  borderRadius: 2,
                  p: 0.5,
                  '& .MuiTabs-indicator': { display: 'none' },
                  '& .MuiTab-root': {
                    minHeight: 28, minWidth: 'auto', px: 1.5, py: 0.5,
                    fontSize: '0.75rem', fontWeight: 500, textTransform: 'none',
                    borderRadius: 1.5,
                  },
                  '& .Mui-selected': {
                    bgcolor: 'background.paper',
                    boxShadow: '0 1px 2px rgba(15,23,42,0.08)',
                  },
                }}
              >
                {QUICK_RANGES.map((r) => <Tab key={r.key} label={r.label} />)}
              </Tabs>

              <Button
                variant={activeIsMore ? 'outline' : 'outline'}
                tone={activeIsMore ? 'primary' : 'neutral'}
                size="small"
                endIcon={<KeyboardArrowDownRoundedIcon />}
                onClick={(e) => setMoreAnchor(e.currentTarget)}
              >
                {activeIsMore ? range.label : 'More'}
              </Button>
              <Menu
                anchorEl={moreAnchor}
                open={!!moreAnchor}
                onClose={() => setMoreAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ paper: { sx: { minWidth: 190 } } }}
              >
                {MORE_RANGES.map((r) => (
                  <MenuItem
                    key={r.key}
                    selected={rangeKey === r.key}
                    onClick={() => selectRange(r.key)}
                  >
                    {rangeKey === r.key && (
                      <ListItemIcon sx={{ minWidth: 20 }}>
                        <FiberManualRecordRoundedIcon sx={{ fontSize: 8, color: 'primary.main' }} />
                      </ListItemIcon>
                    )}
                    <ListItemText primary={r.label} primaryTypographyProps={{ variant: 'body2' }} />
                  </MenuItem>
                ))}
              </Menu>
            </Stack>

            {showCustom && (
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="caption" color="text.secondary">From</Typography>
                <Box
                  component="input"
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={(e: any) => setCustomStart(e.target.value)}
                  sx={{
                    px: 1.25, py: 0.5, fontSize: '0.75rem',
                    border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
                    bgcolor: 'background.paper', color: 'text.primary',
                    width: 150,
                  }}
                />
                <Typography variant="caption" color="text.secondary">→</Typography>
                <Box
                  component="input"
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  onChange={(e: any) => setCustomEnd(e.target.value)}
                  sx={{
                    px: 1.25, py: 0.5, fontSize: '0.75rem',
                    border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
                    bgcolor: 'background.paper', color: 'text.primary',
                    width: 150,
                  }}
                />
                {customStart && customEnd && <StatusChip tone="success" label="✓ Applied" />}
              </Stack>
            )}
          </Stack>
        </Stack>

        {/* Filtered KPIs */}
        <Box sx={{ p: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={6} lg={3}>
              <StatCard
                label="Revenue"
                value={inr(stats?.range?.revenue ?? 0)}
                caption="from paid bookings"
                icon={<TrendingUpRoundedIcon fontSize="small" />}
                iconTone="secondary"
              />
            </Grid>
            <Grid item xs={6} lg={3}>
              <StatCard
                label="New Bookings"
                value={(stats?.range?.bookings ?? 0).toLocaleString()}
                caption={`${stats?.range?.confirmed ?? 0} confirmed`}
                icon={<EventAvailableRoundedIcon fontSize="small" />}
                iconTone="primary"
              />
            </Grid>
            <Grid item xs={6} lg={3}>
              <StatCard
                label="Confirmed"
                value={(stats?.range?.confirmed ?? 0).toLocaleString()}
                caption="successfully confirmed"
                icon={<CheckCircleRoundedIcon fontSize="small" />}
                iconTone="secondary"
              />
            </Grid>
            <Grid item xs={6} lg={3}>
              <StatCard
                label="Cancelled"
                value={(stats?.range?.cancelled ?? 0).toLocaleString()}
                caption="cancelled in period"
                icon={<CancelRoundedIcon fontSize="small" />}
                iconTone="warning"
              />
            </Grid>
          </Grid>
        </Box>
      </Card>

      {/* ══ Platform Overview ════════════════════════════════════════════════ */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline" color="text.secondary" fontWeight={700} sx={{ mb: 1, display: 'block' }}>
          Platform Overview
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Active Spaces"
              value={stats?.spaces?.approved ?? 0}
              caption={`${stats?.spaces?.total ?? 0} total listed`}
              icon={<PlaceRoundedIcon fontSize="small" />}
              iconTone="primary"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Approved Vendors"
              value={stats?.vendors?.approved ?? 0}
              caption={`${stats?.vendors?.total ?? 0} total registered`}
              icon={<GroupsRoundedIcon fontSize="small" />}
              iconTone="primary"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Pending Approvals"
              value={(stats?.vendors?.pending ?? 0) + (stats?.spaces?.pending ?? 0) + (stats?.spaces?.pendingEdits ?? 0)}
              caption={`${stats?.vendors?.pending ?? 0} vendors · ${(stats?.spaces?.pending ?? 0) + (stats?.spaces?.pendingEdits ?? 0)} spaces`}
              icon={<ErrorOutlineRoundedIcon fontSize="small" />}
              iconTone="warning"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Profile Edit Requests"
              value={stats?.vendors?.pendingProfileEdits ?? 0}
              caption="vendor edits pending review"
              icon={<ShowChartRoundedIcon fontSize="small" />}
              iconTone="primary"
            />
          </Grid>
        </Grid>
      </Box>

      {/* ══ Commission ═══════════════════════════════════════════════════════ */}
      <Box sx={{ mb: 3 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
          <Typography variant="overline" color="text.secondary" fontWeight={700}>
            Commission Owed by Vendors · All time
          </Typography>
          <Typography
            component={RouterLink}
            to="/commissions"
            variant="caption"
            fontWeight={600}
            sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
            View details →
          </Typography>
        </Stack>
        <Grid container spacing={2}>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Total Commission"
              value={inr(commission?.totalCommission ?? 0)}
              caption={`at ${commission?.rate ?? '-'}% rate`}
              icon={<PercentRoundedIcon fontSize="small" />}
              iconTone="warning"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Collected"
              value={inr(commission?.paidCommission ?? 0)}
              caption="received from vendors"
              icon={<CheckCircleRoundedIcon fontSize="small" />}
              iconTone="secondary"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Pending Collection"
              value={inr(commission?.pendingCommission ?? 0)}
              caption="still owed"
              icon={<AccessTimeRoundedIcon fontSize="small" />}
              iconTone="warning"
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <StatCard
              label="Gross Revenue"
              value={inr(commission?.grossRevenue ?? 0)}
              caption="confirmed + completed"
              icon={<AccountBalanceWalletRounded fontSize="small" />}
              iconTone="primary"
            />
          </Grid>
        </Grid>
      </Box>

      {/* ══ Pending actions (3 columns) ══════════════════════════════════════ */}
      <Grid container spacing={2} sx={{ mb: 3 }} alignItems="stretch">
        {/* Pending Vendor Approvals */}
        <Grid item xs={12} lg={4} sx={{ display: 'flex' }}>
          <Card
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
            title={
              <Stack direction="row" alignItems="center" spacing={1}>
                <GroupsRoundedIcon color="warning" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>Pending Vendor Approvals</Typography>
                {stats?.vendors?.pending > 0 && (
                  <Chip label={stats.vendors.pending} size="small" color="warning" />
                )}
              </Stack>
            }
            action={
              <Typography component={RouterLink} to="/vendors" variant="caption"
                sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                View all →
              </Typography>
            }
            disableContentPadding
          >
            <Box sx={{ px: 2.5, pb: 1 }}>
              {isLoading ? (
                <Typography variant="body2" color="text.disabled" sx={{ py: 3 }}>Loading...</Typography>
              ) : (stats?.recent?.pendingVendors ?? []).length === 0 ? (
                <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 3 }}>
                  <CheckCircleRoundedIcon fontSize="small" color="success" />
                  <Typography variant="body2" color="text.secondary">All clear, no pending vendors</Typography>
                </Stack>
              ) : (
                stats.recent.pendingVendors.map((v: any) => (
                  <PendingRow
                    key={v.id}
                    title={v.businessName}
                    subtitle={v.user?.email}
                    right={
                      <Button
                        size="small"
                        loading={approve.isPending}
                        onClick={() => approve.mutate({ type: 'vendor', id: v.id })}
                      >
                        Approve
                      </Button>
                    }
                  />
                ))
              )}
            </Box>
          </Card>
        </Grid>

        {/* Pending Space Reviews */}
        <Grid item xs={12} lg={4} sx={{ display: 'flex' }}>
          <Card
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
            title={
              <Stack direction="row" alignItems="center" spacing={1}>
                <PlaceRoundedIcon color="primary" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>Pending Space Reviews</Typography>
                {((stats?.spaces?.pending ?? 0) + (stats?.spaces?.pendingEdits ?? 0)) > 0 && (
                  <Chip label={(stats?.spaces?.pending ?? 0) + (stats?.spaces?.pendingEdits ?? 0)} size="small" color="warning" />
                )}
              </Stack>
            }
            action={
              <Typography component={RouterLink} to="/spaces" variant="caption"
                sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                View all →
              </Typography>
            }
            disableContentPadding
          >
            <Box sx={{ px: 2.5, pb: 1 }}>
              {isLoading ? (
                <Typography variant="body2" color="text.disabled" sx={{ py: 3 }}>Loading...</Typography>
              ) : (stats?.recent?.pendingSpaces ?? []).length === 0 && (stats?.recent?.spaceEdits ?? []).length === 0 ? (
                <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 3 }}>
                  <CheckCircleRoundedIcon fontSize="small" color="success" />
                  <Typography variant="body2" color="text.secondary">All clear, no spaces pending review</Typography>
                </Stack>
              ) : (
                <>
                  {(stats?.recent?.pendingSpaces ?? []).map((s: any) => (
                    <PendingRow
                      key={s.id}
                      title={s.name}
                      badge={<StatusChip tone="primary" label="New" />}
                      subtitle={`${s.city}, ${s.state} · ${s.vendor?.businessName}`}
                      to={`/spaces/${s.id}`}
                      right={
                        <Button
                          size="small"
                          loading={approve.isPending}
                          onClick={() => approve.mutate({ type: 'space', id: s.id })}
                        >
                          Approve
                        </Button>
                      }
                    />
                  ))}
                  {(stats?.recent?.spaceEdits ?? []).map((s: any) => (
                    <PendingRow
                      key={`edit-${s.id}`}
                      title={s.name}
                      badge={<StatusChip tone="info" label="Edit request" />}
                      subtitle={`${s.city}, ${s.state} · ${s.vendor?.businessName}`}
                      to={`/spaces/${s.id}`}
                      right={
                        <Button
                          component={RouterLink}
                          to={`/spaces/${s.id}`}
                          size="small"
                          variant="outline"
                          tone="neutral"
                        >
                          Review
                        </Button>
                      }
                    />
                  ))}
                </>
              )}
            </Box>
          </Card>
        </Grid>

        {/* Pending Profile Edit Requests */}
        <Grid item xs={12} lg={4} sx={{ display: 'flex' }}>
          <Card
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
            title={
              <Stack direction="row" alignItems="center" spacing={1}>
                <ErrorOutlineRoundedIcon color="info" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>Pending Profile Edit Requests</Typography>
                {stats?.vendors?.pendingProfileEdits > 0 && (
                  <Chip label={stats.vendors.pendingProfileEdits} size="small" color="warning" />
                )}
              </Stack>
            }
            action={
              <Typography component={RouterLink} to="/vendors" variant="caption"
                sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                View all →
              </Typography>
            }
            disableContentPadding
          >
            <Box sx={{ px: 2.5, pb: 1 }}>
              {isLoading ? (
                <Typography variant="body2" color="text.disabled" sx={{ py: 3 }}>Loading...</Typography>
              ) : (stats?.recent?.profileEdits ?? []).length === 0 ? (
                <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 3 }}>
                  <CheckCircleRoundedIcon fontSize="small" color="success" />
                  <Typography variant="body2" color="text.secondary">All clear, no pending profile edits</Typography>
                </Stack>
              ) : (
                stats.recent.profileEdits.map((v: any) => {
                  const pending = v.pendingProfileData
                    ? (() => { try { return JSON.parse(v.pendingProfileData) as Record<string, string>; } catch { return {}; } })()
                    : {};
                  const changedFields = Object.keys(pending).filter((k) => pending[k]);
                  return (
                    <PendingRow
                      key={v.id}
                      title={v.businessName}
                      badge={<StatusChip tone="info" label="edit" />}
                      subtitle={
                        <>
                          {v.user?.email}
                          {changedFields.length > 0 && <> · Changes: {changedFields.join(', ')}</>}
                        </>
                      }
                      right={
                        <Button
                          component={RouterLink}
                          to={`/vendors/${v.id}`}
                          size="small"
                          variant="text"
                          tone="primary"
                        >
                          Review →
                        </Button>
                      }
                    />
                  );
                })
              )}
            </Box>
          </Card>
        </Grid>
      </Grid>

      {/* ══ Space Listing Requests ═══════════════════════════════════════════ */}
      <Card
        sx={{ mb: 3 }}
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <DescriptionRoundedIcon color="success" fontSize="small" />
            <Typography variant="subtitle2" fontWeight={700}>Space Listing Requests</Typography>
            {stats?.leads?.pending > 0 && <Chip label={stats.leads.pending} size="small" color="warning" />}
          </Stack>
        }
        action={
          <Typography component={RouterLink} to="/requests" variant="caption"
            sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
            View all →
          </Typography>
        }
        disableContentPadding
      >
        <Box sx={{ px: 2.5, pb: 1 }}>
          {isLoading ? (
            <Typography variant="body2" color="text.disabled" sx={{ py: 3 }}>Loading...</Typography>
          ) : (stats?.recent?.listingLeads ?? []).length === 0 ? (
            <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 3 }}>
              <CheckCircleRoundedIcon fontSize="small" color="success" />
              <Typography variant="body2" color="text.secondary">All clear, no new listing requests</Typography>
            </Stack>
          ) : (
            stats.recent.listingLeads.map((l: any) => (
              <PendingRow
                key={l.id}
                title={l.businessName}
                badge={<StatusChip tone="success" label="New" />}
                subtitle={
                  <>
                    {l.fullName} · {l.city} · {l.phone}
                    {(l.email || l.slotsApprox) && (
                      <><br/>{l.email}{l.slotsApprox ? ` · ~${l.slotsApprox} slots` : ''}</>
                    )}
                  </>
                }
                right={
                  <Button
                    component={RouterLink}
                    to="/requests"
                    size="small"
                    variant="text"
                  >
                    View details →
                  </Button>
                }
              />
            ))
          )}
        </Box>
      </Card>

      {/* ══ Recent Bookings ══════════════════════════════════════════════════ */}
      <Card
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <EventAvailableRoundedIcon color="primary" fontSize="small" />
            <Typography variant="subtitle2" fontWeight={700}>Recent Bookings</Typography>
          </Stack>
        }
        action={
          <Typography component={RouterLink} to="/bookings" variant="caption"
            sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
            View all →
          </Typography>
        }
        disableContentPadding
      >
        <DataTable
          rows={bookings}
          columns={bookingColumns}
          rowKey={(b) => b.id}
          loading={isLoading}
          flush
          emptyText="No bookings yet."
          skeletonRows={3}
        />
      </Card>
    </Box>
  );
};

// Public entry: wraps the page in the design system's providers so the MUI
// theme and toasts are self-contained for this page. Nothing else in the admin
// app needs to be wrapped yet — other pages continue to render with the legacy
// Tailwind styling until they are migrated in turn.
export default function OverviewPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <OverviewInner />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
