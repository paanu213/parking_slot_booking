import { Fragment, useState } from 'react';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { CheckCircle2, ClipboardList, Plus, X } from 'lucide-react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton, StatusChip,
  Stack, Box, Typography, Tabs, Tab, IconButton,
} from '@ps/ui/mui';
import {
  Table, TableBody, TableCell, TableHead, TableRow, TablePagination,
} from '@mui/material';
import { OrderSourceBadge, OrderTypeSelect, OrderPhones, paymentLabel } from '@/components/OrderStickerQr';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { QrFilterBar, EMPTY_QR_FILTERS, VehicleTypeBadge, EmergencyBlock, qrFilterParams, useDebounced, type QrFilters, type EmergencyInfo } from '@/components/QrFilters';
import { QrVehicleEditDrawer } from '@/components/QrVehicleEditDrawer';
import { statusCls, fmtDateTime, ORDER_STATUS_LABEL, type QrOrderStatus } from '@/lib/qrCallingFormat';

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

  const [page, setPage] = usePage([tab, orderType, dq, filters.vehicleType, filters.state, filters.city]);
  const [pageSize, setPageSize] = useState(15);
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
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
        <Box sx={{
          width: 40, height: 40, borderRadius: 1.5, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          bgcolor: 'action.hover', color: 'text.secondary',
        }}>
          <ClipboardList size={18} />
        </Box>
        <PageHeader
          title="Registrations"
          subtitle="Every sticker request: paid, awaiting payment, or failed."
          actions={
            <DsButton
              component={RouterLink}
              to="/sticker-orders/new"
              startIcon={<Plus size={14} />}
              size="small"
            >
              New order
            </DsButton>
          }
        />
      </Stack>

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

      {/* Payment-status filter tabs */}
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ mb: 2, minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none' } }}
      >
        <Tab value="ALL"      label="All" />
        <Tab value="PAID"     label="Successful" />
        <Tab value="FAILED"   label="Failed" />
        <Tab value="REFUNDED" label="Refunded" />
      </Tabs>

      {/* Advanced filters row (legacy inputs for now) */}
      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 2.5 }}>
        <QrFilterBar value={filters} onChange={setFilters} />
        <OrderTypeSelect value={orderType} onChange={setOrderType} />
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
                        <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{o.plate ?? '-'}</TableCell>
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
                          <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(o.paymentStatus))}>
                            {paymentLabel(o.paymentStatus, o.paymentMode)}
                          </Box>
                          {o.paymentRef && (
                            <Typography variant="caption" color="text.disabled" display="block">{o.paymentRef}</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(o.status))}>
                            {ORDER_STATUS_LABEL[o.status]}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', color: 'text.disabled' }}>
                          {fmtDateTime(o.createdAt)}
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
          sx={{ borderTop: '1px solid', borderColor: 'divider' }}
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
