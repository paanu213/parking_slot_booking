import { Fragment, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  AlertTriangle, Ban, Car, IndianRupee, Pencil, PhoneCall,
  ShieldCheck, TrendingUp, Undo2, Wallet,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard as DsStatCard, StatusChip,
  TextField, Select, Tabs, Tab, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { statusCls, fmtDateTime, errMsg } from '@/lib/qrCallingFormat';
import { Pagination, usePage, ADMIN_PAGE_SIZE, type PageInfo } from '@/components/Pagination';
import { MaskedPhone } from '@/components/MaskedPhone';
import {
  QrFilterBar, EMPTY_QR_FILTERS, VehicleTypeBadge, EmergencyBlock,
  qrFilterParams, useDebounced,
  type QrFilters, type EmergencyInfo,
} from '@/components/QrFilters';
import { VehicleActionsMenu } from '@/components/VehicleActionsMenu';

interface QrOverview {
  totalRegistrations: number; activeRegistrations: number; pausedRegistrations: number; emergencyEnabled: number;
  callsToday: number; callsTotal: number; answerRate: number; avgDurationSec: number;
  failedTotal: number; blockedNumbersCount: number; spendTodayPaise: number;
  revenuePaise: number; refundedPaise: number;
  busiestCars: { registrationId: string; plate: string; calls: number }[];
  topCallers: { callerPhoneHash: string; callerMasked: string; calls: number; sampleCallId: string | null }[];
}
interface VehicleOwner { id: string; fullName: string; email: string; phone: string | null }
interface VehicleRow {
  id: string; plateNumber: string; vehicleType: 'CAR' | 'BIKE'; contactPhone: string; contactVerified: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'TRANSFERRED' | 'DELETED';
  emergencyPublic: boolean; ownerName: string | null;
  city: string | null; state: string | null; emergency: EmergencyInfo;
  validUntil: string | null; validityCustom?: boolean;
  callCount: number; emergencyContactCount: number; owner: VehicleOwner; createdAt: string;
}
interface CallRow {
  id: string; status: string; provider: string; initiatedAt: string; answeredAt: string | null;
  endedAt: string | null; durationSec: number | null; costPaise: number | null;
  callerMasked: string; plate: string; ownerEmail: string;
}
interface BlockedRow {
  id: string; scope: 'REGISTRATION' | 'GLOBAL'; reason: string | null;
  plate: string | null; blockedBy: string; createdAt: string;
}
interface PaymentRow {
  id: string; status: 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
  provider: string; amount: string; currency: string;
  providerOrderId: string | null; providerPaymentId: string | null;
  failureCode: string | null; failureReason: string | null;
  createdAt: string; updatedAt: string; qrOrderId: string | null;
  customer: { userId: string; name: string; email: string; accountPhone: string | null; shippingPhone: string; plate: string | null } | null;
}

type Tab = 'overview' | 'vehicles' | 'calls' | 'blocked' | 'payments';

interface CallLimitItem {
  name: string; label: string; description: string; unit: string;
  default: number; min: number; max: number; value: number;
}

export const CallLimitsSetting = () => {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const { data } = useQuery<{ items: CallLimitItem[] }>({
    queryKey: ['admin-qr-call-limits'],
    queryFn: async () => (await api.get('/admin/qr/settings/call-limits')).data,
  });
  const items = data?.items ?? [];

  const update = useMutation({
    mutationFn: (body: Record<string, number>) => api.patch('/admin/qr/settings/call-limits', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-qr-call-limits'] });
      setEditing(false);
    },
  });

  const startEdit = () => {
    setDraft(Object.fromEntries(items.map((i) => [i.name, String(i.value)])));
    setEditing(true);
  };
  const resetToDefaults = () => setDraft(Object.fromEntries(items.map((i) => [i.name, String(i.default)])));
  const isValid = (i: CallLimitItem) => {
    const n = Number(draft[i.name]);
    return draft[i.name] !== '' && Number.isInteger(n) && n >= i.min && n <= i.max;
  };
  const allValid = items.length > 0 && items.every(isValid);

  return (
    <DsCard
      sx={{ bgcolor: 'primary.lighter', borderColor: 'primary.light' }}
      title={
        <Stack direction="row" alignItems="center" spacing={1}>
          <PhoneCall size={16} color="var(--mui-palette-primary-main, #6366f1)" />
          <Typography variant="subtitle2" fontWeight={700}>Call limits</Typography>
        </Stack>
      }
      action={
        editing ? (
          <Stack direction="row" spacing={1}>
            <DsButton variant="text" tone="neutral" size="small" onClick={resetToDefaults}>
              Reset to defaults
            </DsButton>
            <DsButton variant="text" tone="neutral" size="small" onClick={() => setEditing(false)}>
              Cancel
            </DsButton>
            <DsButton size="small"
              disabled={update.isPending || !allValid}
              onClick={() => update.mutate(Object.fromEntries(items.map((i) => [i.name, Number(draft[i.name])])))}
            >
              {update.isPending ? 'Saving...' : 'Save changes'}
            </DsButton>
          </Stack>
        ) : (
          <DsButton variant="text" tone="primary" size="small"
            startIcon={<Pencil size={12} />}
            disabled={items.length === 0}
            onClick={startEdit}
          >
            Edit
          </DsButton>
        )
      }
    >
      <Grid container spacing={1.5}>
        {items.map((i) => (
          <Grid item xs={12} sm={6} key={i.name}>
            <Box sx={{ bgcolor: 'background.paper', p: 1.5, borderRadius: 1 }}>
              <Typography variant="caption" fontWeight={700} color="text.primary">{i.label}</Typography>
              {editing ? (
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.75 }}>
                  <TextField
                    size="small" type="number"
                    inputProps={{ min: i.min, max: i.max }}
                    error={!isValid(i)}
                    value={draft[i.name] ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, [i.name]: e.target.value }))}
                    sx={{ width: 96 }}
                  />
                  <Typography variant="caption" color="text.secondary">{i.unit}</Typography>
                  <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
                    {i.min}-{i.max} · default {i.default}
                  </Typography>
                </Stack>
              ) : (
                <Box sx={{ mt: 0.75 }}>
                  <StatusChip tone="primary" label={`${i.value} ${i.unit}`} />
                </Box>
              )}
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75, lineHeight: 1.4 }}>
                {i.description}
              </Typography>
            </Box>
          </Grid>
        ))}
      </Grid>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
        Applies to every car platform-wide and takes effect on the next call attempt. Only calls that connect count
        toward the daily limits, failed, unanswered or declined calls don't. Not customer-editable.
      </Typography>
      {update.isError && (
        <Typography variant="caption" color="error.main" display="block" sx={{ mt: 0.5 }}>
          {errMsg(update.error, 'Could not update the call limits.')}
        </Typography>
      )}
    </DsCard>
  );
};

const OverviewTab = () => {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<QrOverview>({
    queryKey: ['admin-qr-overview'],
    queryFn: async () => (await api.get('/admin/qr/overview')).data,
  });

  const block = useMutation({
    mutationFn: (callId: string) => api.post(`/admin/qr/calls/${callId}/block`, { reason: 'Flagged from top-caller abuse review' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-qr-overview'] });
      qc.invalidateQueries({ queryKey: ['admin-qr-blocked'] });
    },
  });

  if (isLoading || !data) return <Typography variant="body2" color="text.secondary">Loading...</Typography>;

  const stats: { label: string; value: string | number; caption?: string; icon: React.ReactNode; tone?: any }[] = [
    { label: 'Active cars', value: data.activeRegistrations, caption: `${data.totalRegistrations} total · ${data.pausedRegistrations} paused`, icon: <Car size={16} />, tone: 'primary' },
    { label: 'Emergency card on', value: data.emergencyEnabled, icon: <ShieldCheck size={16} />, tone: 'secondary' },
    { label: 'Calls today', value: data.callsToday, caption: `${data.callsTotal} all-time`, icon: <PhoneCall size={16} />, tone: 'primary' },
    { label: 'Answer rate', value: `${data.answerRate}%`, caption: `avg ${data.avgDurationSec}s`, icon: <TrendingUp size={16} />, tone: 'secondary' },
    { label: 'Failed / no-answer', value: data.failedTotal, icon: <AlertTriangle size={16} />, tone: 'error' },
    { label: 'Numbers blocked', value: data.blockedNumbersCount, icon: <Ban size={16} />, tone: 'error' },
    { label: 'Spend today', value: `₹${(data.spendTodayPaise / 100).toFixed(2)}`, caption: 'cost guard, sums CallSession.costPaise', icon: <IndianRupee size={16} />, tone: 'warning' },
    { label: 'Sticker revenue', value: `₹${(data.revenuePaise / 100).toFixed(2)}`, caption: 'received from QR sticker orders', icon: <Wallet size={16} />, tone: 'secondary' },
    { label: 'Refunded', value: `₹${(data.refundedPaise / 100).toFixed(2)}`, caption: 'refunded from sticker orders', icon: <Undo2 size={16} />, tone: 'warning' },
  ];

  const busyColumns: ColumnDef<any>[] = [
    { key: 'plate', header: 'Plate', render: (c) => <Typography sx={{ fontFamily: 'monospace' }}>{c.plate}</Typography> },
    { key: 'calls', header: 'Calls', render: (c) => c.calls },
  ];

  const topCallerColumns: ColumnDef<any>[] = [
    { key: 'num', header: 'Number', render: (c) => <MaskedPhone masked={c.callerMasked} callId={c.sampleCallId} /> },
    { key: 'calls', header: 'Calls', render: (c) => c.calls },
    { key: 'actions', header: '', align: 'right',
      render: (c) => c.sampleCallId ? (
        <DsButton variant="text" tone="danger" size="small"
          startIcon={<Ban size={12} />}
          onClick={() => block.mutate(c.sampleCallId!)}
          disabled={block.isPending}
        >
          Block globally
        </DsButton>
      ) : null,
    },
  ];

  return (
    <Stack spacing={3}>
      <Grid container spacing={2} alignItems="stretch">
        {stats.map((s) => (
          <Grid item xs={6} sm={4} lg={3} key={s.label} sx={{ display: 'flex' }}>
            <DsStatCard label={s.label} value={s.value} caption={s.caption} icon={s.icon} iconTone={s.tone} />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2.5} alignItems="stretch">
        <Grid item xs={12} lg={6} sx={{ display: 'flex' }}>
          <DsCard title="Busiest cars"
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
            disableContentPadding
          >
            {data.busiestCars.length === 0 ? (
              <Box sx={{ p: 2 }}>
                <Typography variant="caption" color="text.disabled">No calls yet.</Typography>
              </Box>
            ) : (
              <DataTable rows={data.busiestCars} rowKey={(c) => c.registrationId} columns={busyColumns} flush />
            )}
          </DsCard>
        </Grid>
        <Grid item xs={12} lg={6} sx={{ display: 'flex' }}>
          <DsCard title="Top callers (last 30 days)"
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
            disableContentPadding
          >
            {data.topCallers.length === 0 ? (
              <Box sx={{ p: 2 }}>
                <Typography variant="caption" color="text.disabled">No calls yet.</Typography>
              </Box>
            ) : (
              <DataTable rows={data.topCallers} rowKey={(c) => c.callerPhoneHash} columns={topCallerColumns} flush />
            )}
          </DsCard>
        </Grid>
      </Grid>
    </Stack>
  );
};

const VehiclesTab = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filters, setFilters] = useState<QrFilters>(EMPTY_QR_FILTERS);
  const [status, setStatus] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const dq = useDebounced(filters.q);

  const [page, setPage] = usePage([dq, status, filters.vehicleType, filters.state, filters.city]);
  const { data, isLoading, isFetching } = useQuery<{ items: VehicleRow[] } & PageInfo>({
    queryKey: ['admin-qr-vehicles', dq, status, filters.vehicleType, filters.state, filters.city, page],
    queryFn: async () =>
      (await api.get('/admin/qr/vehicles', {
        params: {
          page, pageSize: ADMIN_PAGE_SIZE,
          ...qrFilterParams({ ...filters, q: dq }, 'search'),
          status: status || undefined,
        },
      })).data,
    placeholderData: keepPreviousData,
  });
  const items = data?.items ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-qr-vehicles'] });

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
        <QrFilterBar value={filters} onChange={setFilters} placeholder="Search name, phone, email, car number, city..." />
        <Select
          size="small" value={status}
          onChange={(v) => setStatus(String(v))}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'PAUSED', label: 'Paused' },
          ]}
          sx={{ minWidth: 160 }}
        />
      </Stack>

      <DsCard disableContentPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <Box component="thead" sx={{ bgcolor: 'action.hover' }}>
              <tr>
                {['Plate', 'Type', 'Owner', 'Contact', 'Status', 'ICE', 'QR validity', 'Calls', 'Registered', ''].map((h, i) => (
                  <Box key={i} component="th" sx={{ p: 1.25, textAlign: 'left', fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary' }}>
                    {h}
                  </Box>
                ))}
              </tr>
            </Box>
            <Box component="tbody">
              {isLoading ? (
                <tr><Box component="td" colSpan={10} sx={{ py: 3, textAlign: 'center', color: 'text.disabled' }}>Loading...</Box></tr>
              ) : items.length === 0 ? (
                <tr><Box component="td" colSpan={10} sx={{ py: 3, textAlign: 'center', color: 'text.disabled' }}>No vehicles found.</Box></tr>
              ) : (
                items.map((v) => {
                  const expired = v.validUntil ? new Date(v.validUntil).getTime() < Date.now() : false;
                  const hasIce = !!(v.emergency.bloodGroup || v.emergency.medicalNotes || v.emergency.contacts.length);
                  return (
                    <Fragment key={v.id}>
                      <Box component="tr"
                        onClick={() => navigate(`/qr-calling/vehicles/${v.id}`)}
                        sx={{ cursor: 'pointer', borderTop: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}
                      >
                        <Box component="td" sx={{ p: 1.25, fontFamily: 'monospace', fontWeight: 700 }}>{v.plateNumber}</Box>
                        <Box component="td" sx={{ p: 1.25 }}><VehicleTypeBadge type={v.vehicleType} /></Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <Typography variant="body2" fontWeight={600}>{v.owner.fullName}</Typography>
                          <Typography variant="caption" color="text.disabled" display="block">{v.owner.email}</Typography>
                          {(v.city || v.state) && (
                            <Typography variant="caption" color="text.disabled" display="block">
                              {[v.city, v.state].filter(Boolean).join(', ')}
                            </Typography>
                          )}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>{v.contactPhone}</Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(v.status))}>
                            {v.status}
                          </Box>
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          {hasIce ? (
                            <DsButton variant="text" tone="danger" size="small"
                              startIcon={<ShieldCheck size={14} />}
                              onClick={(e) => { e.stopPropagation(); setExpanded(expanded === v.id ? null : v.id); }}
                            >
                              {v.emergency.contacts.length}
                            </DsButton>
                          ) : '-'}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          {v.validUntil && (
                            <Typography variant="caption" fontWeight={700}
                              sx={{ color: expired ? 'error.main' : v.validityCustom ? 'warning.main' : 'text.secondary' }}
                            >
                              {expired ? 'Expired ' : 'Until '}
                              {new Date(v.validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              {v.validityCustom && !expired && (
                                <Typography component="span" variant="caption" display="block" sx={{ fontSize: '0.625rem', fontWeight: 400 }}>
                                  custom date
                                </Typography>
                              )}
                            </Typography>
                          )}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>{v.callCount}</Box>
                        <Box component="td" sx={{ p: 1.25, fontSize: '0.75rem', color: 'text.disabled' }}>{fmtDateTime(v.createdAt)}</Box>
                        <Box component="td" sx={{ p: 1.25, textAlign: 'right' }}>
                          <VehicleActionsMenu
                            vehicle={{ id: v.id, status: v.status, contactPhone: v.contactPhone, validUntil: v.validUntil, validityCustom: v.validityCustom }}
                            onChanged={refresh}
                          />
                        </Box>
                      </Box>
                      {expanded === v.id && (
                        <Box component="tr" sx={{ bgcolor: 'action.hover' }}>
                          <Box component="td" colSpan={10} sx={{ p: 1.5 }}>
                            <EmergencyBlock info={v.emergency} />
                          </Box>
                        </Box>
                      )}
                    </Fragment>
                  );
                })
              )}
            </Box>
          </Box>
        </Box>
        <Pagination info={data} onPage={setPage} isFetching={isFetching} noun="vehicles" />
      </DsCard>
    </Stack>
  );
};

const CALL_STATUS_OPTIONS = ['COMPLETED', 'BRIDGED', 'NO_ANSWER', 'BUSY', 'OWNER_REJECTED', 'FAILED', 'BLOCKED', 'CANCELLED'];

const CallsTab = () => {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');

  const { data, isLoading } = useQuery<{ items: CallRow[] }>({
    queryKey: ['admin-qr-calls', status],
    queryFn: async () => (await api.get('/admin/qr/calls', { params: { status: status || undefined } })).data,
  });
  const items = data?.items ?? [];

  const block = useMutation({
    mutationFn: (callId: string) => api.post(`/admin/qr/calls/${callId}/block`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-qr-calls'] });
      qc.invalidateQueries({ queryKey: ['admin-qr-blocked'] });
    },
  });

  const columns: ColumnDef<CallRow>[] = [
    { key: 'plate', header: 'Plate', render: (c) => <Typography sx={{ fontFamily: 'monospace' }}>{c.plate}</Typography> },
    { key: 'owner', header: 'Owner', render: (c) => <Typography variant="caption" color="text.disabled">{c.ownerEmail}</Typography> },
    { key: 'caller', header: 'Caller', render: (c) => <MaskedPhone masked={c.callerMasked} callId={c.id} /> },
    { key: 'status', header: 'Status', render: (c) => (
      <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(c.status))}>{c.status}</Box>
    ) },
    { key: 'when', header: 'When', render: (c) => <Typography variant="caption" color="text.disabled">{fmtDateTime(c.initiatedAt)}</Typography> },
    { key: 'dur', header: 'Duration', render: (c) => c.durationSec != null ? `${c.durationSec}s` : '-' },
    { key: 'actions', header: '', align: 'right',
      render: (c) => (
        <DsButton variant="text" tone="danger" size="small"
          startIcon={<Ban size={12} />}
          onClick={() => block.mutate(c.id)}
          disabled={block.isPending}
        >
          Block
        </DsButton>
      ),
    },
  ];

  return (
    <Stack spacing={2}>
      <Select
        size="small" value={status}
        onChange={(v) => setStatus(String(v))}
        options={[
          { value: '', label: 'All statuses' },
          ...CALL_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
        ]}
        sx={{ width: 192 }}
      />
      <DsCard disableContentPadding>
        <DataTable
          rows={items} rowKey={(c) => c.id} columns={columns}
          loading={isLoading} emptyText="No calls found." flush
        />
      </DsCard>
    </Stack>
  );
};

const BlockedTab = () => {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ items: BlockedRow[] }>({
    queryKey: ['admin-qr-blocked'],
    queryFn: async () => (await api.get('/admin/qr/blocked')).data,
  });
  const items = data?.items ?? [];

  const unblock = useMutation({
    mutationFn: (rowId: string) => api.delete(`/admin/qr/blocked/${rowId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-qr-blocked'] }),
  });

  const columns: ColumnDef<BlockedRow>[] = [
    { key: 'scope', header: 'Scope',
      render: (r) => <StatusChip
        tone={r.scope === 'GLOBAL' ? 'danger' : 'neutral'}
        label={r.scope === 'GLOBAL' ? 'All cars' : 'One car'}
      />,
    },
    { key: 'plate', header: 'Plate', render: (r) => <Typography sx={{ fontFamily: 'monospace' }}>{r.plate ?? '-'}</Typography> },
    { key: 'reason', header: 'Reason', render: (r) => <Typography variant="caption" color="text.secondary">{r.reason ?? '-'}</Typography> },
    { key: 'by', header: 'Blocked by', render: (r) => <Typography variant="caption" color="text.disabled">{r.blockedBy}</Typography> },
    { key: 'when', header: 'Date', render: (r) => <Typography variant="caption" color="text.disabled">{fmtDateTime(r.createdAt)}</Typography> },
    { key: 'actions', header: '', align: 'right',
      render: (r) => (
        <DsButton variant="text" tone="primary" size="small"
          onClick={() => unblock.mutate(r.id)} disabled={unblock.isPending}
        >
          Unblock
        </DsButton>
      ),
    },
  ];

  return (
    <DsCard disableContentPadding>
      <DataTable
        rows={items} rowKey={(r) => r.id} columns={columns}
        loading={isLoading} emptyText="No numbers blocked." flush
      />
    </DsCard>
  );
};

const PaymentsTab = () => {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [qInput, setQInput] = useState('');

  const { data, isLoading } = useQuery<{ items: PaymentRow[] }>({
    queryKey: ['admin-qr-payments', status, q],
    queryFn: async () => (await api.get('/admin/qr/payments', { params: { status: status || undefined, q: q || undefined } })).data,
  });
  const items = data?.items ?? [];

  const summary = items.reduce(
    (acc, p) => {
      if (p.status === 'PAID') { acc.paidCount++; acc.paidTotal += Number(p.amount); }
      else if (p.status === 'FAILED') acc.failedCount++;
      return acc;
    },
    { paidCount: 0, paidTotal: 0, failedCount: 0 },
  );

  const columns: ColumnDef<PaymentRow>[] = [
    { key: 'customer', header: 'Customer',
      render: (p) => p.customer ? (
        <Box>
          <Typography variant="body2" fontWeight={600}>{p.customer.name}</Typography>
          <Typography variant="caption" color="text.disabled" display="block">{p.customer.email}</Typography>
          <Typography variant="caption" color="text.disabled" display="block">
            {[p.customer.accountPhone, p.customer.shippingPhone].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map((ph) => (
              <Box component="a" key={ph} href={`tel:${ph}`} sx={{ mr: 1, color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                {ph}
              </Box>
            ))}
          </Typography>
        </Box>
      ) : <Typography color="text.disabled">-</Typography>,
    },
    { key: 'plate', header: 'Plate', render: (p) => <Typography sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{p.customer?.plate ?? '-'}</Typography> },
    { key: 'amount', header: 'Amount', render: (p) => `₹${Number(p.amount).toFixed(0)}` },
    { key: 'status', header: 'Status',
      render: (p) => (
        <Box>
          <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(p.status))}>{p.status}</Box>
          {p.status === 'FAILED' && p.failureReason && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 0.5, maxWidth: 220 }}>
              {p.failureCode ? `${p.failureCode}: ` : ''}{p.failureReason}
            </Typography>
          )}
        </Box>
      ),
    },
    { key: 'ref', header: 'Gateway ref',
      render: (p) => (
        <Box sx={{ fontSize: '0.75rem', color: 'text.disabled' }}>
          {p.providerPaymentId && <Typography variant="caption" sx={{ fontFamily: 'monospace' }} display="block">{p.providerPaymentId}</Typography>}
          {p.providerOrderId && <Typography variant="caption" sx={{ fontFamily: 'monospace' }} display="block">{p.providerOrderId}</Typography>}
          <Typography variant="caption" display="block" sx={{ mt: 0.25, textTransform: 'uppercase' }}>{p.provider}</Typography>
        </Box>
      ),
    },
    { key: 'when', header: 'When', render: (p) => <Typography variant="caption" color="text.disabled">{fmtDateTime(p.createdAt)}</Typography> },
  ];

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
        <Select
          size="small" value={status}
          onChange={(v) => setStatus(String(v))}
          options={[
            { value: '', label: 'All statuses' },
            ...['CREATED', 'PAID', 'FAILED', 'REFUNDED'].map((s) => ({ value: s, label: s })),
          ]}
          sx={{ width: 192 }}
        />
        <Box component="form" onSubmit={(e) => { e.preventDefault(); setQ(qInput.trim()); }}
          sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
        >
          <TextField
            size="small" value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search name, email, phone, plate, order id..."
            sx={{ width: 288 }}
          />
          <DsButton type="submit" variant="text" tone="neutral" size="small">Search</DsButton>
          {q && (
            <DsButton variant="text" tone="neutral" size="small" onClick={() => { setQ(''); setQInput(''); }}>
              Clear
            </DsButton>
          )}
        </Box>
        <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
          {summary.paidCount} paid (₹{summary.paidTotal.toFixed(0)}) · {summary.failedCount} failed, of {items.length} shown
        </Typography>
      </Stack>

      <DsCard disableContentPadding>
        <DataTable
          rows={items} rowKey={(p) => p.id} columns={columns}
          loading={isLoading} emptyText="No payment attempts yet." flush
        />
      </DsCard>
    </Stack>
  );
};

const QrCallingPageBody = () => {
  const [tab, setTab] = useState<Tab>('overview');

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="QR Calling"
        subtitle="Vehicle registrations, call log, abuse blocking, and plate disputes."
      />

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v as Tab)}
        sx={{ mb: 2.5, minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none' } }}
      >
        <Tab value="overview" label="Overview" />
        <Tab value="vehicles" label="Vehicles" />
        <Tab value="calls" label="Call log" />
        <Tab value="blocked" label="Blocked numbers" />
        <Tab value="payments" label="Payments" />
      </Tabs>

      {tab === 'overview' && <OverviewTab />}
      {tab === 'vehicles' && <VehiclesTab />}
      {tab === 'calls' && <CallsTab />}
      {tab === 'blocked' && <BlockedTab />}
      {tab === 'payments' && <PaymentsTab />}
    </Box>
  );
};

export default function QrCallingPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <QrCallingPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
