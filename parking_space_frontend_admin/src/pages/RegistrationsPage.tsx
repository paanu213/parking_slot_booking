import { Fragment, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { CheckCircle2, LayoutList, CircleCheck, CircleX, Undo2, Plus, X } from 'lucide-react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton, StatusChip,
  Stack, Box, Typography, Tabs, Tab, IconButton, TablePagination,
  TextField, Select,
} from '@ps/ui/mui';
import { Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { OrderSourceBadge, OrderPhones, ORDER_TYPES } from '@/components/OrderStickerQr';
import { api } from '@/lib/api';
import { EMPTY_QR_FILTERS, VehicleTypeBadge, EmergencyBlock, qrFilterParams, useDebounced, useQrLocationOptions, hasActiveQrFilters, type QrFilters, type EmergencyInfo } from '@/components/QrFilters';
import { QrVehicleEditDrawer } from '@/components/QrVehicleEditDrawer';
import { statusTone, statusLabel, fmtDateTime, ORDER_STATUS_LABEL, type QrOrderStatus } from '@/lib/qrCallingFormat';

interface RegistrationRow {
  id: string; status: QrOrderStatus;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'; paidAt: string | null; paymentRef: string | null;
  stickerPricePaise: number; monthlyPricePaise: number;
  plate: string | null; vehicleType: 'CAR' | 'BIKE' | null; registrationId: string | null; emergency: EmergencyInfo | null;
  source?: 'WEBSITE' | 'ADMIN'; channel?: string | null; paymentMode?: 'ONLINE' | 'OFFLINE' | 'COMPLIMENTARY';
  scanPhone?: string | null;
  ownerName: string; ownerEmail: string; ownerPhone: string | null;
  shippingName: string; shippingPhone: string; addressLine: string;
  city: string; state: string; pincode: string; note: string | null;
  createdAt: string;
}

type FilterTab = 'ALL' | 'PAID' | 'FAILED' | 'REFUNDED';

/**
 * Every "Get your QR sticker" request, whatever happened to its payment —
 * the full funnel (paid, still pending, abandoned/failed). The Sticker
 * orders page (under QR Calling) only shows the paid subset.
 */
const RegistrationsPageBody = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const createdOrderId = (location.state as { createdOrderId?: string } | null)?.createdOrderId;
  const [tab, setTab] = useState<FilterTab>('ALL');
  const [orderType, setOrderType] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filters, setFilters] = useState<QrFilters>(EMPTY_QR_FILTERS);
  const [editingVehicle, setEditingVehicle] = useState<string | null>(null);
  const qc = useQueryClient();
  const dq = useDebounced(filters.q);
  const { locations, states, cities } = useQrLocationOptions(filters.state);

  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = usePage([tab, orderType, dq, filters.vehicleType, filters.state, filters.city, pageSize]);
  const { data, isLoading } = useQuery<{ items: RegistrationRow[] } & PageInfo>({
    queryKey: ['admin-qr-registrations', tab, orderType, dq, filters.vehicleType, filters.state, filters.city, page, pageSize],
    queryFn: async () => (await api.get('/admin/qr/orders', {
      params: {
        page, pageSize,
        paymentStatus: tab === 'ALL' ? undefined : tab,
        channel: orderType || undefined,
        ...qrFilterParams({ ...filters, q: dq }, 'q'),
      },
    })).data,
    placeholderData: keepPreviousData,
  });
  const items = data?.items ?? [];

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Registrations"
        subtitle="Every sticker request: paid, awaiting payment, or failed."
        actions={
          <DsButton component={RouterLink} to="/sticker-orders/new" startIcon={<Plus size={14} />} size="small">
            New order
          </DsButton>
        }
      />

      {createdOrderId && (
        <Stack
          direction="row" alignItems="center" spacing={1}
          sx={{
            mb: 2.5, px: 2, py: 1.5, borderRadius: 2,
            border: '1px solid', borderColor: 'success.light',
            bgcolor: 'rgba(34,197,94,0.08)', color: 'success.dark',
          }}
        >
          <CheckCircle2 size={16} />
          <Typography variant="body2" sx={{ flex: 1 }} color="success.dark">
            Order created and waiting for the customer to pay online from their account.
          </Typography>
          <IconButton size="small" onClick={() => navigate('.', { replace: true, state: null })} aria-label="Dismiss">
            <X size={14} />
          </IconButton>
        </Stack>
      )}

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v as FilterTab)} variant="scrollable" scrollButtons="auto">
          <Tab value="ALL" label={<Stack direction="row" alignItems="center" spacing={0.75}><LayoutList size={15} /><span>All</span></Stack>} />
          <Tab value="PAID" label={<Stack direction="row" alignItems="center" spacing={0.75}><CircleCheck size={15} /><span>Successful</span></Stack>} />
          <Tab value="FAILED" label={<Stack direction="row" alignItems="center" spacing={0.75}><CircleX size={15} /><span>Failed</span></Stack>} />
          <Tab value="REFUNDED" label={<Stack direction="row" alignItems="center" spacing={0.75}><Undo2 size={15} /><span>Refunded</span></Stack>} />
        </Tabs>
      </Box>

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
        {(hasActiveQrFilters(filters) || orderType) && (
          <DsButton variant="text" tone="neutral" size="small" sx={{ flexShrink: 0 }}
            onClick={() => { setFilters(EMPTY_QR_FILTERS); setOrderType(''); }}
          >
            Clear
          </DsButton>
        )}
      </Stack>

      <DsCard disableContentPadding>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Plate</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Requested by</TableCell>
                <TableCell>Price</TableCell>
                <TableCell>Payment</TableCell>
                <TableCell>Fulfilment</TableCell>
                <TableCell>Requested</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.disabled' }}>Loading...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.disabled' }}>No registrations match.</TableCell></TableRow>
              ) : (
                items.map((o) => {
                  const isOpen = expanded === o.id;
                  return (
                    <Fragment key={o.id}>
                      <TableRow
                        hover
                        onClick={() => setExpanded(isOpen ? null : o.id)}
                        sx={{ cursor: 'pointer' }}
                      >
                        <TableCell sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{o.plate ?? '-'}</TableCell>
                        <TableCell><VehicleTypeBadge type={o.vehicleType} /></TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{o.ownerName}</Typography>
                          <OrderSourceBadge source={o.source} channel={o.channel} />
                          <Typography variant="caption" color="text.disabled" display="block">{o.ownerEmail}</Typography>
                          {o.ownerPhone
                            ? <Typography variant="caption" color="text.secondary" display="block">
                                Account: <Box component="a" href={`tel:${o.ownerPhone}`} onClick={(e) => e.stopPropagation()}
                                  sx={{ color: 'primary.main', '&:hover': { textDecoration: 'underline' } }}>
                                  {o.ownerPhone}
                                </Box>
                              </Typography>
                            : <Typography variant="caption" color="text.disabled" display="block">No account mobile</Typography>}
                        </TableCell>
                        <TableCell>
                          {o.monthlyPricePaise > 0
                            ? `₹${(o.stickerPricePaise / 100).toFixed(0)} + ₹${(o.monthlyPricePaise / 100).toFixed(0)}/mo`
                            : `₹${(o.stickerPricePaise / 100).toFixed(0)} one-time`}
                        </TableCell>
                        <TableCell>
                          <StatusChip
                            tone={o.paymentStatus === 'PAID' && o.paymentMode === 'COMPLIMENTARY' ? 'primary' : statusTone(o.paymentStatus)}
                            label={
                              o.paymentStatus === 'PAID' && o.paymentMode === 'COMPLIMENTARY' ? 'Complimentary'
                                : o.paymentStatus === 'PAID' && o.paymentMode === 'OFFLINE' ? 'Paid offline'
                                : statusLabel(o.paymentStatus)
                            }
                          />
                          {o.paymentRef && (
                            <Typography variant="caption" color="text.disabled" display="block">{o.paymentRef}</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusChip tone={statusTone(o.status)} label={ORDER_STATUS_LABEL[o.status]} />
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.disabled" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(o.createdAt)}</Typography>
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow sx={{ bgcolor: 'action.hover' }}>
                          <TableCell colSpan={7} sx={{ py: 2 }}>
                            <Stack spacing={1.5}>
                              <Box sx={{ mb: 1.5 }}>
                                <OrderPhones
                                  accountPhone={o.ownerPhone}
                                  scanPhone={o.scanPhone ?? null}
                                  deliveryPhone={o.shippingPhone}
                                  deliveryName={o.shippingName}
                                />
                              </Box>
                              <Box>
                                <Typography variant="caption" fontWeight={700} color="text.secondary"
                                  sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }} display="block">
                                  Deliver to
                                </Typography>
                                <Typography variant="body2" fontWeight={700}>{o.shippingName}</Typography>
                                <Typography variant="body2" color="text.secondary">
                                  {o.addressLine}, {o.city}, {o.state}, {o.pincode}
                                </Typography>
                                {o.note && (
                                  <Typography variant="caption" color="text.disabled" display="block">Note: {o.note}</Typography>
                                )}
                              </Box>
                              <EmergencyBlock info={o.emergency} />
                              {o.registrationId && (
                                <Box>
                                  <DsButton
                                    size="small" variant="text" tone="neutral"
                                    onClick={(e) => { e.stopPropagation(); setEditingVehicle(o.registrationId); }}
                                  >
                                    Edit customer and emergency details
                                  </DsButton>
                                </Box>
                              )}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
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

      {editingVehicle && (
        <QrVehicleEditDrawer
          vehicleId={editingVehicle}
          onClose={() => setEditingVehicle(null)}
          onSaved={() => qc.invalidateQueries({ queryKey: ['admin-qr-registrations'] })}
        />
      )}
    </Box>
  );
};

export default function RegistrationsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <RegistrationsPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
