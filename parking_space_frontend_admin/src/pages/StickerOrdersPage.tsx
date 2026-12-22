import { Fragment, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  Ban, CheckCircle2, Handshake, Plus, X, FileText, IndianRupee, MapPin,
  Package, PackageX, Pencil, QrCode, Repeat, RotateCcw, Truck, UserCog,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, TextField, Select, FormRow, Modal,
  Stack, Box, Typography, Grid, TablePagination,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { usePage, type PageInfo } from '@/components/Pagination';
import { statusTone, statusLabel, fmtDateTime, errMsg, ORDER_STATUS_LABEL, type QrOrderStatus } from '@/lib/qrCallingFormat';
import { KebabMenu, MenuItem, MenuDivider } from '@/components/KebabMenu';
import { QrVehicleEditDrawer } from '@/components/QrVehicleEditDrawer';
import {
  StickerQrPanel, FulfilmentSummary, ReplacementModal, downloadOrderStickerPdf,
  OrderSourceBadge, OrderPhones, HandoverModal, ORDER_TYPES,
  type OrderFulfilment,
} from '@/components/OrderStickerQr';
import {
  EMPTY_QR_FILTERS, VehicleTypeBadge, EmergencyBlock,
  qrFilterParams, useDebounced, useQrLocationOptions, hasActiveQrFilters,
  type QrFilters, type EmergencyInfo,
} from '@/components/QrFilters';

interface OrderRow {
  id: string; displayId?: string | null; status: QrOrderStatus;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'; paidAt: string | null; paymentRef: string | null;
  stickerPricePaise: number; monthlyPricePaise: number;
  plate: string | null; vehicleType: 'CAR' | 'BIKE' | null; registrationId: string | null; emergency: EmergencyInfo | null;
  source?: 'WEBSITE' | 'ADMIN'; channel?: string | null; paymentMode?: 'ONLINE' | 'OFFLINE' | 'COMPLIMENTARY';
  scanPhone?: string | null;
  ownerName: string; ownerEmail: string; ownerPhone: string | null;
  shippingName: string; shippingPhone: string; addressLine: string;
  city: string; state: string; pincode: string; note: string | null;
  confirmedAt: string | null; pickedUpAt: string | null; outForDeliveryAt: string | null;
  deliveredAt: string | null; returnedAt: string | null; deliveryAttempt: number;
  qrConfigured: boolean; qrToken: string | null; qrConfiguredAt: string | null;
  dispatchedStickerToken: string | null; dispatchedAt: string | null;
  stickerToken: string | null; stickerUrl: string | null; fulfilment: OrderFulfilment;
  stickerBatch?: { id: string; label: string } | null;
  createdAt: string;
}

interface OrderStatusEvent {
  id: string; status: QrOrderStatus; note: string | null; createdAt: string;
  actor: { fullName: string; email: string } | null;
}

const ORDER_NEXT_ACTION: Partial<Record<QrOrderStatus, { next: QrOrderStatus; label: string; icon: typeof Package }>> = {
  CONFIRMED:        { next: 'PICKED_UP',        label: 'Mark picked up from store', icon: Package },
  PICKED_UP:        { next: 'OUT_FOR_DELIVERY', label: 'Mark out for delivery',     icon: Truck },
  OUT_FOR_DELIVERY: { next: 'DELIVERED',        label: 'Mark delivered',            icon: CheckCircle2 },
  RETURNED:         { next: 'CONFIRMED',        label: 'Send again',                icon: RotateCcw },
};

const ORDER_RETURNABLE_FROM: QrOrderStatus[] = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const ORDER_CANCELLABLE_FROM: QrOrderStatus[] = ['PENDING', 'CONFIRMED'];

const OrderTimeline = ({ orderId }: { orderId: string }) => {
  const { data, isLoading } = useQuery<{ items: OrderStatusEvent[] }>({
    queryKey: ['admin-qr-order-events', orderId],
    queryFn: async () => (await api.get(`/admin/qr/orders/${orderId}/events`)).data,
  });
  const items = data?.items ?? [];

  if (isLoading) return <Typography variant="caption" color="text.disabled" sx={{ mt: 1.5, display: 'block' }}>Loading timeline...</Typography>;
  if (items.length === 0) return null;

  return (
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: 1.5, borderTop: '1px solid', borderColor: 'divider', pt: 1.5 }}>
      {items.map((e) => (
        <Stack key={e.id} component="li" direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 0.75 }}>
          <StatusChip tone={statusTone(e.status)} label={ORDER_STATUS_LABEL[e.status]} />
          <Typography variant="caption" color="text.disabled">
            {fmtDateTime(e.createdAt)}{e.actor ? ` · ${e.actor.fullName}` : ''}
          </Typography>
          {e.note && <Typography variant="caption" color="text.secondary">· {e.note}</Typography>}
        </Stack>
      ))}
    </Box>
  );
};

const ReturnReasonModal = ({
  orderId, onClose, onDone,
}: { orderId: string; onClose: () => void; onDone: () => void }) => {
  const [note, setNote] = useState('');

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/qr/orders/${orderId}/status`, { status: 'RETURNED', note: note.trim() || undefined }),
    onSuccess: () => { onDone(); onClose(); },
  });

  return (
    <Modal
      open onClose={onClose} maxWidth="sm"
      title="Mark sticker returned"
      subtitle="Damaged, undeliverable, or sent back by the customer, record why. You can resend once it's ready to go out again."
      footer={
        <DsButton fullWidth onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? 'Saving...' : 'Mark returned'}
        </DsButton>
      }
    >
      <TextField
        fullWidth multiline rows={3}
        autoFocus value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Reason (optional)"
      />
      {save.isError && (
        <Typography variant="caption" color="error.main" sx={{ mt: 1, display: 'block' }}>
          {errMsg(save.error, 'Could not update')}
        </Typography>
      )}
    </Modal>
  );
};

const RefundModal = ({
  order, onClose, onDone,
}: { order: OrderRow; onClose: () => void; onDone: () => void }) => {
  const maxRefund = (order.stickerPricePaise + order.monthlyPricePaise) / 100;
  const [amount, setAmount] = useState(String(maxRefund));
  const [note, setNote] = useState('');

  const save = useMutation({
    mutationFn: () => api.post(`/admin/qr/orders/${order.id}/refund`, { amount: Number(amount), note: note.trim() || undefined }),
    onSuccess: () => { onDone(); onClose(); },
  });

  return (
    <Modal
      open onClose={onClose} maxWidth="sm"
      title="Refund this order"
      subtitle="Sends the order to Cancelled and records the refund against the original payment, the same trail shown in Payments and Registrations."
      footer={
        <DsButton fullWidth onClick={() => save.mutate()}
          disabled={save.isPending || !amount || Number(amount) <= 0 || Number(amount) > maxRefund}
        >
          {save.isPending ? 'Processing...' : `Refund ₹${amount || '0'}`}
        </DsButton>
      }
    >
      <Stack spacing={2}>
        <FormRow label="Refund amount (₹)" hint={`Order total: ₹${maxRefund.toFixed(2)}`}>
          <TextField
            fullWidth autoFocus type="number"
            inputProps={{ min: 1, max: maxRefund, step: '0.01' }}
            value={amount} onChange={(e) => setAmount(e.target.value)}
          />
        </FormRow>
        <FormRow label="Reason / note">
          <TextField
            fullWidth multiline rows={2}
            value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Customer cancelled before dispatch"
          />
        </FormRow>
      </Stack>
      {save.isError && (
        <Typography variant="caption" color="error.main" sx={{ mt: 1, display: 'block' }}>
          {errMsg(save.error, 'Could not process refund')}
        </Typography>
      )}
    </Modal>
  );
};

const EditShippingModal = ({
  order, onClose, onDone,
}: { order: OrderRow; onClose: () => void; onDone: () => void }) => {
  const [f, setF] = useState({
    addressLine: order.addressLine,
    city: order.city, state: order.state, pincode: order.pincode, note: order.note ?? '',
  });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/qr/orders/${order.id}/details`, { ...f, note: f.note.trim() || null }),
    onSuccess: () => { onDone(); onClose(); },
  });
  const valid = f.addressLine.trim().length >= 5
    && f.city.trim().length >= 2 && f.state.trim().length >= 2 && /^[0-9]{4,10}$/.test(f.pincode.trim());

  return (
    <Modal
      open onClose={onClose} maxWidth="sm"
      title="Edit shipping details"
      subtitle="Correct the delivery address. The delivery name and number follow the vehicle's name and contact number (Edit customer details)."
      footer={
        <DsButton fullWidth onClick={() => save.mutate()} disabled={save.isPending || !valid}>
          {save.isPending ? 'Saving...' : 'Save'}
        </DsButton>
      }
    >
      <Stack spacing={1.5}>
        <TextField fullWidth multiline rows={2} placeholder="Address"
          value={f.addressLine} onChange={(e) => set('addressLine', e.target.value)} />
        <Grid container spacing={1}>
          <Grid item xs={6}>
            <TextField fullWidth placeholder="City" value={f.city} onChange={(e) => set('city', e.target.value)} />
          </Grid>
          <Grid item xs={6}>
            <TextField fullWidth placeholder="State" value={f.state} onChange={(e) => set('state', e.target.value)} />
          </Grid>
        </Grid>
        <TextField fullWidth placeholder="Pincode"
          inputProps={{ inputMode: 'numeric', maxLength: 10 }}
          value={f.pincode}
          onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))}
        />
        <TextField fullWidth placeholder="Note (optional)"
          value={f.note} onChange={(e) => set('note', e.target.value)} />
      </Stack>
      {save.isError && (
        <Typography variant="caption" color="error.main" sx={{ mt: 1, display: 'block' }}>
          {errMsg(save.error, 'Could not update')}
        </Typography>
      )}
    </Modal>
  );
};

const DispatchStickerModal = ({
  order, onClose, onDone,
}: { order: OrderRow; onClose: () => void; onDone: () => void }) => {
  const [token, setToken] = useState(order.dispatchedStickerToken ?? '');

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/qr/orders/${order.id}/dispatch-sticker`, { token: token.trim() }),
    onSuccess: () => { onDone(); onClose(); },
  });

  return (
    <Modal
      open onClose={onClose} maxWidth="sm"
      title="Record dispatched sticker"
      subtitle={order.dispatchedStickerToken
        ? `Currently ${order.dispatchedStickerToken}. Fix a wrong code here before the customer sets it up; the old code goes back to stock.`
        : "Enter the code printed on the sticker going into this package, or paste its scanned link. Only this customer can then set it up, for this vehicle."}
      footer={
        <DsButton fullWidth onClick={() => save.mutate()} disabled={save.isPending || !token.trim()}>
          {save.isPending ? 'Saving...' : 'Save'}
        </DsButton>
      }
    >
      <TextField
        fullWidth autoFocus value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="Sticker code or scanned link"
        InputProps={{ sx: { fontFamily: 'monospace' } }}
      />
      {save.isError && (
        <Typography variant="caption" color="error.main" sx={{ mt: 1, display: 'block' }}>
          {errMsg(save.error, 'Could not record this sticker. Check the code is correct.')}
        </Typography>
      )}
    </Modal>
  );
};

const StickerOrderActionsMenu = ({
  order, isPending, onSetStatus, onMarkReturned, onRefund, onDispatchSticker, onEditShipping, onEditCustomer, onReplacement, onHandover,
}: {
  order: OrderRow;
  isPending: boolean;
  onSetStatus: (next: QrOrderStatus) => void;
  onMarkReturned: () => void;
  onRefund: () => void;
  onDispatchSticker: () => void;
  onEditShipping: () => void;
  onEditCustomer: () => void;
  onReplacement: () => void;
  onHandover: () => void;
}) => {
  const nextAction = ORDER_NEXT_ACTION[order.status];
  const canReturn = ORDER_RETURNABLE_FROM.includes(order.status);
  const canCancel = ORDER_CANCELLABLE_FROM.includes(order.status);
  const canRefund = order.paymentStatus === 'PAID';
  const hasFulfilmentActions = !!nextAction || canReturn || canCancel || canRefund;

  return (
    <Box onClick={(e) => e.stopPropagation()} component="span">
      <KebabMenu>
        {order.registrationId && (
          <MenuItem icon={<UserCog className="h-4 w-4" />} onClick={onEditCustomer}>
            Edit customer details
          </MenuItem>
        )}
        <MenuItem icon={<MapPin className="h-4 w-4" />} onClick={onEditShipping}>
          Edit shipping details
        </MenuItem>
        <MenuDivider />
        {!order.qrConfigured && order.paymentStatus === 'PAID' && order.status !== 'CANCELLED' && (
          <MenuItem icon={<QrCode className="h-4 w-4" />} onClick={onDispatchSticker} disabled={isPending}>
            {order.dispatchedStickerToken ? 'Change dispatched sticker' : 'Record dispatched sticker'}
          </MenuItem>
        )}
        {order.stickerToken && (
          <MenuItem icon={<FileText className="h-4 w-4" />} onClick={() => { void downloadOrderStickerPdf(order.id, order.plate ?? order.stickerToken!); }}>
            Download sticker for reprint
          </MenuItem>
        )}
        {order.paymentStatus === 'PAID' && order.status !== 'CANCELLED' && (
          <MenuItem
            icon={<Repeat className="h-4 w-4" />}
            onClick={onReplacement}
            disabled={isPending || order.status !== 'DELIVERED' || !order.stickerToken}
          >
            <Box component="span" sx={{ display: 'flex', flexDirection: 'column' }}>
              <span>Replace sticker (damaged / lost / stolen)</span>
              {order.status !== 'DELIVERED' ? (
                <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.6875rem' }}>
                  Available after the order is delivered
                </Typography>
              ) : !order.stickerToken ? (
                <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.6875rem' }}>
                  Record the dispatched sticker first
                </Typography>
              ) : null}
            </Box>
          </MenuItem>
        )}
        {hasFulfilmentActions && <MenuDivider />}
        {order.paymentStatus === 'PAID' && ['CONFIRMED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'RETURNED'].includes(order.status) && (
          <MenuItem icon={<Handshake className="h-4 w-4" />} onClick={onHandover} disabled={isPending}>
            Hand over to customer (offline)
          </MenuItem>
        )}
        {nextAction && (
          <MenuItem icon={<nextAction.icon className="h-4 w-4" />} onClick={() => onSetStatus(nextAction.next)} disabled={isPending}>
            {nextAction.label}
          </MenuItem>
        )}
        {canReturn && (
          <MenuItem variant="warning" icon={<PackageX className="h-4 w-4" />} onClick={onMarkReturned} disabled={isPending}>
            Mark returned
          </MenuItem>
        )}
        {(canCancel || canRefund) && (nextAction || canReturn) && <MenuDivider />}
        {canCancel && (
          <MenuItem variant="danger" icon={<Ban className="h-4 w-4" />} onClick={() => onSetStatus('CANCELLED')} disabled={isPending}>
            Cancel order
          </MenuItem>
        )}
        {canRefund && (
          <MenuItem variant="danger" icon={<IndianRupee className="h-4 w-4" />} onClick={onRefund} disabled={isPending}>
            Refund
          </MenuItem>
        )}
      </KebabMenu>
    </Box>
  );
};

const StickerOrdersPageBody = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const createdOrderId = (location.state as { createdOrderId?: string } | null)?.createdOrderId;
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [orderType, setOrderType] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [shippingId, setShippingId] = useState<string | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [handoverId, setHandoverId] = useState<string | null>(null);
  const [filters, setFilters] = useState<QrFilters>(EMPTY_QR_FILTERS);
  const dq = useDebounced(filters.q);
  const { locations, states, cities } = useQrLocationOptions(filters.state);

  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = usePage([status, orderType, dq, filters.vehicleType, filters.state, filters.city, pageSize]);
  const { data, isLoading } = useQuery<{ items: OrderRow[] } & PageInfo>({
    queryKey: ['admin-qr-orders', status, orderType, dq, filters.vehicleType, filters.state, filters.city, page, pageSize],
    queryFn: async () => (await api.get('/admin/qr/orders', {
      params: {
        page, pageSize,
        status: status || undefined,
        paymentStatus: 'PAID,REFUNDED',
        channel: orderType || undefined,
        ...qrFilterParams({ ...filters, q: dq }, 'q'),
      },
    })).data,
    placeholderData: keepPreviousData,
  });
  const items = data?.items ?? [];

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-qr-orders'] });
    qc.invalidateQueries({ queryKey: ['admin-qr-order-events'] });
  };

  const setOrderStatus = useMutation({
    mutationFn: ({ id, next }: { id: string; next: QrOrderStatus }) =>
      api.patch(`/admin/qr/orders/${id}/status`, { status: next }),
    onSuccess: refresh,
  });

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Sticker Orders"
        subtitle={
          <>Pickup, dispatch, delivery, returns, and refunds. See{' '}
            <Box component={Link} to="/registrations" sx={{ fontWeight: 700, color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
              Registrations
            </Box>{' '}
            for pending or failed requests.
          </>
        }
        actions={
          <DsButton
            component={Link} to="/sticker-orders/new"
            startIcon={<Plus size={14} />}
            size="small"
          >
            New order
          </DsButton>
        }
      />

      {createdOrderId && (
        <DsCard sx={{ mb: 2.5, bgcolor: 'success.lighter', borderColor: 'success.light' }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <CheckCircle2 size={16} color="var(--mui-palette-success-main, #10b981)" />
            <Typography variant="body2" sx={{ flex: 1 }}>
              Order created. It is confirmed and ready to dispatch below.
            </Typography>
            <DsButton variant="text" tone="neutral" size="small"
              onClick={() => navigate('.', { replace: true, state: null })}
              aria-label="Dismiss"
            >
              <X size={14} />
            </DsButton>
          </Stack>
        </DsCard>
      )}

      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: 'nowrap', overflowX: 'auto', py: 0.5, mb: 1.5 }}>
        <TextField
          size="small" value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          placeholder="Search name, phone, email, car number, city..."
          sx={{ flex: '1 1 260px', minWidth: 240 }}
        />
        <Select
          size="small" value={filters.vehicleType ?? ''}
          onChange={(v) => setFilters({ ...filters, vehicleType: v ? String(v) : null })}
          options={[{ value: '', label: 'All types' }, { value: 'CAR', label: 'Car' }, { value: 'BIKE', label: 'Bike' }]}
          sx={{ flex: '0 0 130px' }}
        />
        <Select
          size="small" value={filters.state ?? ''}
          onChange={(v) => {
            const state = v ? String(v) : null;
            const cityStillValid = !state || !filters.city || locations.some((l) => l.state === state && l.city === filters.city);
            setFilters({ ...filters, state, city: cityStillValid ? filters.city : null });
          }}
          options={[{ value: '', label: 'All states' }, ...states.map((x) => ({ value: x, label: x }))]}
          sx={{ flex: '0 0 190px' }}
        />
        <Select
          size="small" value={filters.city ?? ''}
          onChange={(v) => setFilters({ ...filters, city: v ? String(v) : null })}
          options={[{ value: '', label: 'All cities' }, ...cities.map((c) => ({ value: c, label: c }))]}
          sx={{ flex: '0 0 170px' }}
        />
        <Select
          size="small" value={orderType}
          onChange={(v) => setOrderType(String(v))}
          options={[{ value: '', label: 'All order types' }, ...ORDER_TYPES.map((t) => ({ value: t.value, label: t.label }))]}
          sx={{ flex: '0 0 170px' }}
        />
        <Select
          size="small" value={status}
          onChange={(v) => setStatus(String(v))}
          options={[
            { value: '', label: 'All statuses' },
            ...(['CONFIRMED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED', 'CANCELLED'] as QrOrderStatus[])
              .map((x) => ({ value: x, label: ORDER_STATUS_LABEL[x] })),
          ]}
          sx={{ flex: '0 0 230px' }}
        />
        {(hasActiveQrFilters(filters) || orderType || status) && (
          <DsButton variant="text" tone="neutral" size="small" sx={{ flexShrink: 0 }}
            onClick={() => { setFilters(EMPTY_QR_FILTERS); setOrderType(''); setStatus(''); }}
          >
            Clear
          </DsButton>
        )}
      </Stack>

      <DsCard disableContentPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <Box component="thead" sx={{ bgcolor: 'action.hover' }}>
              <tr>
                {['Plate', 'Type', 'Requested by', 'Price', 'Payment', 'Fulfilment', 'QR code', 'Requested', ''].map((h, i) => (
                  <Box key={i} component="th" sx={{ p: 1.25, textAlign: 'left', fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary' }}>
                    {h}
                  </Box>
                ))}
              </tr>
            </Box>
            <Box component="tbody">
              {isLoading ? (
                <tr><Box component="td" colSpan={9} sx={{ py: 3, textAlign: 'center', color: 'text.disabled' }}>Loading...</Box></tr>
              ) : items.length === 0 ? (
                <tr><Box component="td" colSpan={9} sx={{ py: 3, textAlign: 'center', color: 'text.disabled' }}>No sticker orders match.</Box></tr>
              ) : (
                items.map((o) => {
                  const isOpen = expanded === o.id;
                  return (
                    <Fragment key={o.id}>
                      <Box component="tr"
                        onClick={() => setExpanded(isOpen ? null : o.id)}
                        sx={{ cursor: 'pointer', borderTop: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}
                      >
                        <Box component="td" sx={{ p: 1.25 }}>
                          {o.displayId && (
                            <Typography variant="caption" fontWeight={700} display="block"
                              sx={{ fontFamily: 'monospace', color: 'text.secondary', letterSpacing: 0.3 }}>
                              {o.displayId}
                            </Typography>
                          )}
                          <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                            {o.plate ?? '-'}
                          </Typography>
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}><VehicleTypeBadge type={o.vehicleType} /></Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <Typography variant="body2" fontWeight={600}>{o.ownerName}</Typography>
                          <OrderSourceBadge source={o.source} channel={o.channel} />
                          <Typography variant="caption" color="text.disabled" display="block">{o.ownerEmail}</Typography>
                          {o.ownerPhone ? (
                            <Typography variant="caption" color="text.secondary" display="block">
                              Account:{' '}
                              <Box component="a" href={`tel:${o.ownerPhone}`}
                                onClick={(e) => e.stopPropagation()}
                                sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                              >
                                {o.ownerPhone}
                              </Box>
                            </Typography>
                          ) : (
                            <Typography variant="caption" color="text.disabled" display="block">No account mobile</Typography>
                          )}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          {o.monthlyPricePaise > 0
                            ? `₹${(o.stickerPricePaise / 100).toFixed(0)} + ₹${(o.monthlyPricePaise / 100).toFixed(0)}/mo`
                            : `₹${(o.stickerPricePaise / 100).toFixed(0)} one-time`}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <StatusChip
                            tone={o.paymentStatus === 'PAID' && o.paymentMode === 'COMPLIMENTARY' ? 'primary' : statusTone(o.paymentStatus)}
                            label={
                              o.paymentStatus === 'PAID' && o.paymentMode === 'COMPLIMENTARY' ? 'Complimentary'
                                : o.paymentStatus === 'PAID' && o.paymentMode === 'OFFLINE' ? 'Paid offline'
                                : statusLabel(o.paymentStatus)
                            }
                          />
                          {o.paymentRef && (
                            <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.6875rem' }}>
                              {o.paymentRef}
                            </Typography>
                          )}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <StatusChip tone={statusTone(o.status)} label={ORDER_STATUS_LABEL[o.status]} />
                          {o.deliveryAttempt > 1 && (
                            <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 0.75, fontSize: '0.6875rem' }}>
                              Attempt {o.deliveryAttempt}
                            </Typography>
                          )}
                          <FulfilmentSummary f={o.fulfilment} />
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          {o.qrConfigured ? (
                            <>
                              <StatusChip tone="success"
                                label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                                  <CheckCircle2 size={10} />
                                  <span>Configured</span>
                                </Stack>}
                              />
                              <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5, fontFamily: 'monospace', fontSize: '0.6875rem' }}>
                                {o.qrToken}
                              </Typography>
                              {o.qrConfiguredAt && (
                                <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.6875rem' }}>
                                  {fmtDateTime(o.qrConfiguredAt)}
                                </Typography>
                              )}
                            </>
                          ) : o.dispatchedStickerToken ? (
                            <>
                              <StatusChip tone="primary"
                                label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                                  <QrCode size={10} />
                                  <span>Dispatched</span>
                                </Stack>}
                              />
                              <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5, fontFamily: 'monospace', fontSize: '0.6875rem' }}>
                                {o.dispatchedStickerToken}
                              </Typography>
                              {o.dispatchedAt && (
                                <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.6875rem' }}>
                                  {fmtDateTime(o.dispatchedAt)} · awaiting customer setup
                                </Typography>
                              )}
                            </>
                          ) : (
                            <StatusChip tone="neutral" label="Not configured" />
                          )}
                        </Box>
                        <Box component="td" sx={{ p: 1.25 }}>
                          <Typography variant="caption" color="text.disabled" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(o.createdAt)}</Typography>
                        </Box>
                        <Box component="td" sx={{ p: 1.25, textAlign: 'right' }}>
                          <StickerOrderActionsMenu
                            order={o}
                            isPending={setOrderStatus.isPending}
                            onSetStatus={(next) => setOrderStatus.mutate({ id: o.id, next })}
                            onMarkReturned={() => setReturningId(o.id)}
                            onRefund={() => setRefundingId(o.id)}
                            onDispatchSticker={() => setDispatchingId(o.id)}
                            onEditShipping={() => setShippingId(o.id)}
                            onEditCustomer={() => setEditingVehicle(o.registrationId)}
                            onReplacement={() => setReplacingId(o.id)}
                            onHandover={() => setHandoverId(o.id)}
                          />
                        </Box>
                      </Box>
                      {isOpen && (
                        <Box component="tr" sx={{ bgcolor: 'action.hover' }}>
                          <Box component="td" colSpan={9} sx={{ px: 1.5, py: 1.5, fontSize: '0.875rem' }}>
                            <Box sx={{ mb: 1.5 }}>
                              <OrderPhones
                                accountPhone={o.ownerPhone}
                                scanPhone={o.scanPhone ?? null}
                                deliveryPhone={o.shippingPhone}
                                deliveryName={o.shippingName}
                              />
                            </Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary"
                              sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
                            >
                              Deliver to
                            </Typography>
                            <Typography variant="body2" fontWeight={700}>{o.shippingName}</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {o.addressLine}, {o.city}, {o.state}, {o.pincode}
                            </Typography>
                            {o.note && (
                              <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
                                Note: {o.note}
                              </Typography>
                            )}
                            <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                              <StickerQrPanel
                                orderId={o.id} token={o.stickerToken} url={o.stickerUrl}
                                plate={o.plate} batch={o.stickerBatch}
                              />
                            </Box>
                            <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                              <EmergencyBlock info={o.emergency} />
                            </Box>
                            <OrderTimeline orderId={o.id} />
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
        <TablePagination
          component="div"
          count={data?.total ?? 0}
          page={page - 1}
          onPageChange={(_, p) => setPage(p + 1)}
          rowsPerPage={pageSize}
          onRowsPerPageChange={(e) => setPageSize(parseInt(e.target.value, 10))}
          rowsPerPageOptions={[15, 25, 50, 100]}
          sx={{ borderTop: '1px solid', borderColor: 'divider', '& .MuiTablePagination-toolbar': { minHeight: 48, pl: 2 } }}
        />
      </DsCard>

      {returningId && (
        <ReturnReasonModal orderId={returningId} onClose={() => setReturningId(null)} onDone={refresh} />
      )}
      {refundingId && (() => {
        const order = items.find((i) => i.id === refundingId);
        return order ? <RefundModal order={order} onClose={() => setRefundingId(null)} onDone={refresh} /> : null;
      })()}
      {handoverId && (() => {
        const order = items.find((i) => i.id === handoverId);
        return order ? <HandoverModal orderId={order.id} defaultReceiver={order.shippingName} onClose={() => setHandoverId(null)} onDone={refresh} /> : null;
      })()}
      {replacingId && (() => {
        const order = items.find((i) => i.id === replacingId);
        return order ? <ReplacementModal orderId={order.id} plate={order.plate} onClose={() => setReplacingId(null)} onDone={refresh} /> : null;
      })()}
      {shippingId && (() => {
        const order = items.find((i) => i.id === shippingId);
        return order ? <EditShippingModal order={order} onClose={() => setShippingId(null)} onDone={refresh} /> : null;
      })()}
      {editingVehicle && (
        <QrVehicleEditDrawer vehicleId={editingVehicle} onClose={() => setEditingVehicle(null)} onSaved={refresh} />
      )}
      {dispatchingId && (() => {
        const order = items.find((i) => i.id === dispatchingId);
        return order ? <DispatchStickerModal order={order} onClose={() => setDispatchingId(null)} onDone={refresh} /> : null;
      })()}
    </Box>
  );
};

export default function StickerOrdersPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <StickerOrdersPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
