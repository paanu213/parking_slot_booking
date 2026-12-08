import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { useDebounced } from '@/components/QrFilters';
import {
  Wallet, Search, TrendingUp, Globe, UserCheck,
  Banknote, Smartphone, CreditCard, Building, RotateCcw,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, DataTable, type ColumnDef,
  Modal, FormRow, TextField, Select,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';

const inr = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

const fmtDate = (d: string) =>
  new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

const METHOD_META: Record<string, { label: string; Icon: typeof Wallet; tone: 'success' | 'info' | 'primary' | 'warning' | 'neutral' }> = {
  CASH:        { label: 'Cash',        Icon: Banknote,   tone: 'success' },
  UPI:         { label: 'UPI',         Icon: Smartphone, tone: 'primary' },
  CARD_DEBIT:  { label: 'Debit Card',  Icon: CreditCard, tone: 'info' },
  CARD_CREDIT: { label: 'Credit Card', Icon: CreditCard, tone: 'primary' },
  NETBANKING:  { label: 'Net Banking', Icon: Building,   tone: 'warning' },
  WALLET:      { label: 'Wallet',      Icon: Wallet,     tone: 'neutral' },
  ONLINE:      { label: 'Online',      Icon: Globe,      tone: 'info' },
};

const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD_DEBIT', 'CARD_CREDIT', 'NETBANKING', 'WALLET'] as const;

type DerivedStatus = 'COMPLETED' | 'PENDING' | 'FAILED' | 'PARTIAL_REFUND' | 'FULLY_REFUNDED';

const STATUS_TONE: Record<DerivedStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'info' | 'primary' }> = {
  COMPLETED:      { label: 'Completed',      tone: 'success' },
  PENDING:        { label: 'Pending',        tone: 'warning' },
  FAILED:         { label: 'Failed',         tone: 'danger' },
  PARTIAL_REFUND: { label: 'Partial Refund', tone: 'warning' },
  FULLY_REFUNDED: { label: 'Fully Refunded', tone: 'info' },
};

interface Row {
  id: string; date: string; reference: string; orderId: string | null;
  isDirect: boolean; customerName: string; customerEmail: string;
  spaceName: string; city: string; vendorId: string; vendorName: string;
  paymentMethod: string | null; amount: number; refundAmount: number;
  refundNote: string | null; status: DerivedStatus;
}

function deriveStatus(b: any): DerivedStatus {
  const total   = Number(b.totalAmount ?? 0);
  const payment = b.payments?.[0] ?? null;

  if (b.isDirectBooking) {
    const refund = Number(b.refundAmount ?? 0);
    if (refund > 0 && refund >= total) return 'FULLY_REFUNDED';
    if (refund > 0)                    return 'PARTIAL_REFUND';
    return 'COMPLETED';
  }

  if (!payment) return 'PENDING';
  const pStatus = payment.status as string;
  const refund  = Number(payment.refundAmount ?? 0);
  const paid    = Number(payment.amount ?? 0);

  if (pStatus === 'FAILED') return 'FAILED';
  if (pStatus === 'PAID' || pStatus === 'REFUNDED') {
    if (refund > 0 && refund >= paid) return 'FULLY_REFUNDED';
    if (refund > 0)                   return 'PARTIAL_REFUND';
    return 'COMPLETED';
  }
  return 'PENDING';
}

function normalise(b: any): Row {
  const isDirect = Boolean(b.isDirectBooking);
  const payment  = b.payments?.[0] ?? null;
  return {
    id: b.id, date: b.createdAt, reference: b.reference ?? '-',
    orderId: payment?.providerOrderId ?? null, isDirect,
    customerName:  isDirect ? (b.guestName  ?? 'Walk-in Guest') : (b.user?.fullName ?? '-'),
    customerEmail: isDirect ? (b.guestPhone ?? '')              : (b.user?.email   ?? ''),
    spaceName:     b.slot?.location?.name ?? '-',
    city:          b.slot?.location?.city ?? '',
    vendorId:      b.slot?.location?.vendor?.id ?? '',
    vendorName:    b.slot?.location?.vendor?.businessName ?? '-',
    paymentMethod: isDirect ? (b.paymentMethod ?? null) : (payment ? 'ONLINE' : null),
    amount:        Number(b.totalAmount ?? 0),
    refundAmount:  isDirect ? Number(b.refundAmount ?? 0) : Number(payment?.refundAmount ?? 0),
    refundNote:    isDirect ? (b.refundNote ?? null) : (payment?.refundNote ?? null),
    status:        deriveStatus(b),
  };
}

const RefundModal = ({ row, onClose }: { row: Row; onClose: () => void }) => {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [note, setNote]     = useState('');
  const [err, setErr]       = useState('');

  const refund = useMutation({
    mutationFn: () =>
      api.post(`/admin/bookings/${row.id}/refund`, {
        amount: Number(amount), note: note.trim() || undefined,
      }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-payments'] }); onClose(); },
    onError:   (e: any) => setErr(e?.response?.data?.message ?? 'Failed to record refund'),
  });

  const maxRefund = row.amount - row.refundAmount;

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="xs"
      title="Record Refund"
      subtitle={<>Ref: <Box component="span" sx={{ fontFamily: 'monospace' }}>{row.reference}</Box></>}
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose}>Cancel</DsButton>
          <DsButton
            loading={refund.isPending}
            onClick={() => {
              if (!amount || Number(amount) <= 0) { setErr('Enter a valid amount'); return; }
              if (Number(amount) > maxRefund)     { setErr(`Cannot exceed ${inr(maxRefund)}`); return; }
              refund.mutate();
            }}
          >
            Record Refund
          </DsButton>
        </>
      }
    >
      <Grid container spacing={1.5} sx={{
        p: 1.5, mb: 2, borderRadius: 2, bgcolor: 'action.hover',
      }}>
        <Grid item xs={6}>
          <Typography variant="caption" color="text.disabled">Total</Typography>
          <Typography variant="body2" fontWeight={700}>{inr(row.amount)}</Typography>
        </Grid>
        {row.refundAmount > 0 && (
          <Grid item xs={6}>
            <Typography variant="caption" color="text.disabled">Already Refunded</Typography>
            <Typography variant="body2" fontWeight={700} color="warning.dark">{inr(row.refundAmount)}</Typography>
          </Grid>
        )}
        <Grid item xs={6}>
          <Typography variant="caption" color="text.disabled">Max Refundable</Typography>
          <Typography variant="body2" fontWeight={700} color="success.dark">{inr(maxRefund)}</Typography>
        </Grid>
      </Grid>

      <Stack spacing={2}>
        <FormRow label="Refund Amount (₹)" required>
          <TextField
            fullWidth type="number"
            inputProps={{ min: 1, max: maxRefund, step: 0.01 }}
            placeholder={`Max ${inr(maxRefund)}`}
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setErr(''); }}
          />
        </FormRow>
        <FormRow label="Reason / Note">
          <TextField
            fullWidth multiline rows={2}
            placeholder="e.g. Customer cancelled, full refund"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormRow>
        {err && <Typography variant="caption" color="error.main">{err}</Typography>}
      </Stack>
    </Modal>
  );
};

const PaymentMethodModal = ({ row, onClose }: { row: Row; onClose: () => void }) => {
  const qc = useQueryClient();
  const [method, setMethod] = useState(
    (row.paymentMethod && row.paymentMethod !== 'ONLINE') ? row.paymentMethod : 'CASH',
  );

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/bookings/${row.id}/payment-method`, { paymentMethod: method }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-payments'] }); onClose(); },
  });

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="xs"
      title="Set Payment Method"
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose}>Cancel</DsButton>
          <DsButton loading={save.isPending} onClick={() => save.mutate()}>Save</DsButton>
        </>
      }
    >
      <Grid container spacing={1}>
        {PAYMENT_METHODS.map((m) => {
          const meta = METHOD_META[m];
          const active = method === m;
          return (
            <Grid item xs={6} key={m}>
              <Box
                component="button"
                type="button"
                onClick={() => setMethod(m)}
                sx={{
                  width: '100%', textAlign: 'left',
                  display: 'flex', alignItems: 'center', gap: 1,
                  px: 1.5, py: 1.25, borderRadius: 2,
                  border: '1px solid',
                  borderColor: active ? 'primary.main' : 'divider',
                  bgcolor: active ? 'rgba(47,102,255,0.08)' : 'transparent',
                  color: active ? 'primary.dark' : 'text.secondary',
                  cursor: 'pointer',
                  fontSize: '0.8125rem', fontWeight: 600,
                  '&:hover': { bgcolor: active ? 'rgba(47,102,255,0.12)' : 'action.hover' },
                }}
              >
                <meta.Icon size={14} />
                {meta.label}
              </Box>
            </Grid>
          );
        })}
      </Grid>
    </Modal>
  );
};

interface PaymentSummary {
  total: number; online: number; direct: number; netCollected: number; totalRefunded: number;
  byStatus: Record<string, number>;
}

const PaymentsPageBody = () => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | DerivedStatus>('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [search, setSearch]             = useState('');
  const [refundRow, setRefundRow]       = useState<Row | null>(null);
  const [methodRow, setMethodRow]       = useState<Row | null>(null);

  const dSearch = useDebounced(search);
  const [page, setPage] = usePage([statusFilter, vendorFilter, dSearch]);
  const [pageSize, setPageSize] = useState(15);

  const { data, isLoading } = useQuery<{ items: any[]; summary?: PaymentSummary } & PageInfo>({
    queryKey: ['admin-payments', statusFilter, vendorFilter, dSearch, page, pageSize],
    queryFn:  async () => (await api.get('/admin/payments', {
      params: { page, pageSize, status: statusFilter, vendorId: vendorFilter, q: dSearch.trim() || undefined },
    })).data,
    placeholderData: keepPreviousData,
  });

  const { data: vendorsData } = useQuery({
    queryKey: ['admin-vendors-all'],
    queryFn:  async () => (await api.get('/admin/vendors')).data,
  });

  const raw: any[] = data?.items ?? [];
  const rows: Row[] = raw.map(normalise);

  const vendors: { id: string; name: string }[] = (vendorsData?.items ?? [])
    .map((v: any) => ({ id: v.id, name: v.businessName ?? '-' }))
    .sort((a: { id: string; name: string }, b: { id: string; name: string }) => a.name.localeCompare(b.name));

  const summary = data?.summary;
  const netCollected  = summary?.netCollected ?? 0;
  const totalRefunded = summary?.totalRefunded ?? 0;
  const statusCount = (st: 'ALL' | DerivedStatus) => (st === 'ALL' ? summary?.total ?? 0 : summary?.byStatus?.[st] ?? 0);

  const columns: readonly ColumnDef<Row>[] = [
    { key: 'date', header: 'Date',
      render: (r) => <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</Typography> },
    { key: 'type', header: 'Type',
      render: (r) => r.isDirect
        ? <StatusChip tone="info" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><UserCheck size={11} />Direct</Stack>} />
        : <StatusChip tone="info" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><Globe size={11} />Online</Stack>} />
    },
    { key: 'customer', header: 'Customer',
      render: (r) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{r.customerName}</Typography>
          <Typography variant="caption" color="text.disabled">{r.customerEmail}</Typography>
        </Box>
      ),
    },
    { key: 'space', header: 'Space · Vendor',
      render: (r) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{r.spaceName}</Typography>
          <Typography variant="caption" color="text.disabled">{r.city} · {r.vendorName}</Typography>
        </Box>
      ),
    },
    { key: 'method', header: 'Method',
      render: (r) => {
        const mm = r.paymentMethod ? METHOD_META[r.paymentMethod] : null;
        if (!mm) return <Typography variant="caption" color="text.disabled">-</Typography>;
        return (
          <StatusChip
            tone={mm.tone}
            label={
              <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                <mm.Icon size={11} />{mm.label}
              </Stack>
            }
          />
        );
      },
    },
    { key: 'amount', header: 'Amount', align: 'right',
      render: (r) => <Typography variant="body2" fontWeight={700}>{inr(r.amount)}</Typography> },
    { key: 'refund', header: 'Refund',
      render: (r) => r.refundAmount > 0 ? (
        <Box>
          <Typography variant="body2" fontWeight={700} color="warning.dark">−{inr(r.refundAmount)}</Typography>
          {r.refundNote && (
            <Typography variant="caption" color="text.disabled"
              sx={{ display: 'block', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={r.refundNote}
            >
              {r.refundNote}
            </Typography>
          )}
        </Box>
      ) : <Typography variant="caption" color="text.disabled">-</Typography>,
    },
    { key: 'status', header: 'Status',
      render: (r) => {
        const sm = STATUS_TONE[r.status];
        return <StatusChip tone={sm.tone} label={sm.label} />;
      },
    },
    { key: 'actions', header: '', align: 'right',
      render: (r) => (
        <KebabMenu>
          {r.isDirect && (
            <MenuItem
              icon={<Wallet className="h-4 w-4 text-slate-400" />}
              onClick={() => setMethodRow(r)}
            >
              Set Payment Method
            </MenuItem>
          )}
          {(r.status === 'COMPLETED' || r.status === 'PARTIAL_REFUND') &&
            (r.amount - r.refundAmount) > 0 && (
              <MenuItem
                variant="warning"
                icon={<RotateCcw className="h-4 w-4" />}
                onClick={() => setRefundRow(r)}
              >
                Record Refund
              </MenuItem>
            )}
        </KebabMenu>
      ),
    },
  ];

  const statusTabs: ('ALL' | DerivedStatus)[] = ['ALL', 'COMPLETED', 'PENDING', 'PARTIAL_REFUND', 'FULLY_REFUNDED', 'FAILED'];

  return (
    <Box sx={{ p: 3 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'flex-start' }}
        justifyContent="space-between" spacing={2} sx={{ mb: 2 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Box sx={{
            width: 40, height: 40, borderRadius: 1.5, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            bgcolor: 'rgba(34,197,94,0.1)', color: 'success.dark',
          }}>
            <Wallet size={18} />
          </Box>
          <PageHeader
            title="Payments"
            subtitle={`${summary?.online ?? 0} online · ${summary?.direct ?? 0} direct · ${summary?.total ?? 0} total`}
          />
        </Stack>

        <Stack direction="row" spacing={1.5} flexWrap="wrap">
          <Stack direction="row" alignItems="center" spacing={1}
            sx={{
              border: '1px solid', borderColor: 'success.light',
              bgcolor: 'rgba(34,197,94,0.08)', borderRadius: 2, px: 2, py: 1,
            }}
          >
            <TrendingUp size={14} color="var(--mui-palette-success-dark, #15803d)" />
            <Box>
              <Typography variant="caption" color="success.dark" display="block" sx={{ lineHeight: 1 }}>Net Collected</Typography>
              <Typography variant="body2" fontWeight={700} color="success.dark">{inr(netCollected)}</Typography>
            </Box>
          </Stack>
          {totalRefunded > 0 && (
            <Stack direction="row" alignItems="center" spacing={1}
              sx={{
                border: '1px solid', borderColor: 'warning.light',
                bgcolor: 'rgba(245,158,11,0.08)', borderRadius: 2, px: 2, py: 1,
              }}
            >
              <RotateCcw size={14} color="var(--mui-palette-warning-dark, #b45309)" />
              <Box>
                <Typography variant="caption" color="warning.dark" display="block" sx={{ lineHeight: 1 }}>Total Refunded</Typography>
                <Typography variant="body2" fontWeight={700} color="warning.dark">{inr(totalRefunded)}</Typography>
              </Box>
            </Stack>
          )}
        </Stack>
      </Stack>

      {/* Status filter buttons */}
      <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mb: 1.5 }}>
        {statusTabs.map((s) => {
          const label = s === 'ALL' ? 'All' : STATUS_TONE[s].label;
          return (
            <DsButton
              key={s}
              size="small"
              variant={statusFilter === s ? 'solid' : 'text'}
              tone={statusFilter === s ? 'primary' : 'neutral'}
              onClick={() => setStatusFilter(s)}
            >
              {label}
              <Box component="span" sx={{ ml: 0.75, fontWeight: 700, opacity: 0.8 }}>({statusCount(s)})</Box>
            </DsButton>
          );
        })}
      </Stack>

      {/* Secondary filters */}
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" sx={{ mb: 2 }}>
        <Select
          value={vendorFilter}
          onChange={(v) => setVendorFilter(String(v))}
          size="small"
          sx={{ minWidth: 200 }}
          options={[
            { value: 'ALL', label: 'All Vendors' },
            ...vendors.map((v) => ({ value: v.id, label: v.name })),
          ]}
        />
        <TextField
          placeholder="Search name, email, space, ref..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ flex: 1, minWidth: 220, maxWidth: 360 }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
          }}
        />
        {(statusFilter !== 'ALL' || vendorFilter !== 'ALL' || search) && (
          <DsButton
            variant="text" tone="neutral" size="small"
            onClick={() => { setStatusFilter('ALL'); setVendorFilter('ALL'); setSearch(''); }}
          >
            Clear filters
          </DsButton>
        )}
      </Stack>

      <DsCard disableContentPadding>
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          columns={columns}
          loading={isLoading}
          emptyText={(summary?.total ?? 0) === 0 ? 'No bookings found.' : 'No payments match this filter.'}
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

      {refundRow && <RefundModal row={refundRow} onClose={() => setRefundRow(null)} />}
      {methodRow && <PaymentMethodModal row={methodRow} onClose={() => setMethodRow(null)} />}
    </Box>
  );
};

export const PaymentsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <PaymentsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
