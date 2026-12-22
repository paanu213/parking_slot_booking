import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { useDebounced } from '@/components/QrFilters';
import {
  Clock, CheckCircle2, XCircle, MapPin, Layers, Plus,
  Bike, Car, Truck, Pencil, ToggleLeft, ToggleRight,
  ArrowLeft, Building2, CalendarCheck, Search,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, DataTable, type ColumnDef,
  Modal, FormRow, TextField,
  Stack, Box, Typography, Grid, Tabs, Tab,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';

type ApprovalStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
type SlotStatus = 'ACTIVE' | 'INACTIVE';

interface Slot {
  id: string;
  code: string;
  vehicleType: string;
  hourlyPrice: number;
  dailyPrice?: number | null;
  monthlyPrice?: number | null;
  status: SlotStatus;
}

interface Space {
  id: string;
  displayId?: string | null;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  approvalStatus: ApprovalStatus;
  approvalNote?: string;
  pendingData?: string;
  isActive: boolean;
  createdAt: string;
  slots: Slot[];
  vendor: { businessName: string; user: { fullName: string; email: string } };
}

const STATUS_TONE: Record<ApprovalStatus, { tone: 'warning' | 'success' | 'danger'; Icon: typeof Clock; label: string }> = {
  PENDING_REVIEW: { tone: 'warning', Icon: Clock,        label: 'Pending Review' },
  APPROVED:       { tone: 'success', Icon: CheckCircle2, label: 'Approved'       },
  REJECTED:       { tone: 'danger',  Icon: XCircle,      label: 'Rejected'       },
};

const VT_MAP: Record<string, { Icon: typeof Car; label: string }> = {
  TWO_WHEELER:  { Icon: Bike,  label: '2W' },
  FOUR_WHEELER: { Icon: Car,   label: '4W' },
  HEAVY:        { Icon: Truck, label: 'HV' },
  CAR:          { Icon: Car,   label: '4W' },
};

const VT_OPTIONS = [
  { value: 'TWO_WHEELER',  label: '2-Wheeler', Icon: Bike  },
  { value: 'FOUR_WHEELER', label: '4-Wheeler', Icon: Car   },
  { value: 'HEAVY',        label: 'Heavy',     Icon: Truck },
] as const;

const normalizeVT = (v: string) => (v === 'CAR' ? 'FOUR_WHEELER' : v);

// ── Reject modal ──────────────────────────────────────────────────────────────
const RejectModal = ({
  space, mode, onConfirm, onClose, loading,
}: {
  space: Space;
  mode: 'space' | 'edits';
  onConfirm: (note: string) => void;
  onClose: () => void;
  loading: boolean;
}) => {
  const [note, setNote] = useState('');
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="xs"
      title={mode === 'edits' ? 'Reject Vendor Changes' : 'Reject Space'}
      subtitle={space.name}
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose}>Cancel</DsButton>
          <DsButton tone="danger" loading={loading} onClick={() => onConfirm(note)}>
            {mode === 'edits' ? 'Reject Changes' : 'Reject Space'}
          </DsButton>
        </>
      }
    >
      <FormRow label={mode === 'edits' ? 'Reason for rejecting changes' : 'Rejection reason (shown to vendor)'}>
        <TextField
          fullWidth multiline rows={3}
          placeholder={mode === 'edits'
            ? 'Explain why the changes are not approved...'
            : 'Explain why this space is being rejected...'}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </FormRow>
    </Modal>
  );
};

// ── Slot row (edit + toggle) ──────────────────────────────────────────────────
const SlotRow = ({
  slot, onToggleStatus, onSaveEdit, onViewBookings, isToggling, isSaving,
}: {
  slot: Slot;
  onToggleStatus: () => void;
  onSaveEdit: (code: string, hourlyPrice: string, dailyPrice: string, monthlyPrice: string, vehicleType: string) => void;
  onViewBookings: () => void;
  isToggling: boolean;
  isSaving: boolean;
}) => {
  const [editing, setEditing]         = useState(false);
  const [code, setCode]               = useState(slot.code);
  const [price, setPrice]             = useState(String(slot.hourlyPrice));
  const [daily, setDaily]             = useState(slot.dailyPrice != null && Number(slot.dailyPrice) > 0 ? String(slot.dailyPrice) : '');
  const [monthly, setMonthly]         = useState(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');
  const [vehicleType, setVehicleType] = useState(normalizeVT(slot.vehicleType));
  const vt = VT_MAP[slot.vehicleType] ?? { Icon: Car, label: slot.vehicleType };

  const handleSave = () => { onSaveEdit(code.trim(), price, daily, monthly, vehicleType); setEditing(false); };
  const handleCancel = () => {
    setCode(slot.code); setPrice(String(slot.hourlyPrice));
    setDaily(slot.dailyPrice != null && Number(slot.dailyPrice) > 0 ? String(slot.dailyPrice) : '');
    setMonthly(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');
    setVehicleType(normalizeVT(slot.vehicleType)); setEditing(false);
  };

  return (
    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 1.5, py: 1.25 }}>
        <Box sx={{
          width: 32, height: 32, borderRadius: 1.5, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: 'action.hover', color: 'text.secondary',
        }}>
          <vt.Icon size={16} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" fontWeight={700} sx={{ fontFamily: 'monospace' }}>{slot.code}</Typography>
          <Typography variant="caption" color="text.disabled">
            {vt.label}
            {' · '}₹{Number(slot.hourlyPrice).toLocaleString('en-IN')}/hr
            {slot.dailyPrice != null && Number(slot.dailyPrice) > 0 && (
              <> · ₹{Number(slot.dailyPrice).toLocaleString('en-IN')}/day</>
            )}
            {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && (
              <> · ₹{Number(slot.monthlyPrice).toLocaleString('en-IN')}/mo</>
            )}
          </Typography>
        </Box>
        <StatusChip tone={slot.status === 'ACTIVE' ? 'success' : 'neutral'} label={slot.status} />
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <DsButton size="small" variant="text" tone="neutral" startIcon={<CalendarCheck size={14} />} onClick={onViewBookings}>
            Bookings
          </DsButton>
          <DsButton size="small" variant="text" tone="neutral" onClick={() => setEditing((e) => !e)}>
            <Pencil size={14} />
          </DsButton>
          <DsButton size="small" variant="text" tone="neutral" disabled={isToggling} onClick={onToggleStatus}>
            {slot.status === 'ACTIVE'
              ? <ToggleRight size={16} color="var(--mui-palette-success-main, #16a34a)" />
              : <ToggleLeft size={16} />}
          </DsButton>
        </Stack>
      </Stack>

      {editing && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', px: 1.5, py: 1.5 }}>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75 }}>Vehicle Type</Typography>
          <Stack direction="row" spacing={0.5} sx={{ mb: 1.5 }}>
            {VT_OPTIONS.map((opt) => (
              <DsButton key={opt.value} size="small"
                variant={vehicleType === opt.value ? 'solid' : 'outline'}
                tone={vehicleType === opt.value ? 'primary' : 'neutral'}
                startIcon={<opt.Icon size={14} />}
                onClick={() => setVehicleType(opt.value)}
              >
                {opt.label}
              </DsButton>
            ))}
          </Stack>
          <Grid container spacing={1} alignItems="flex-end">
            <Grid item xs={12} sm={3}>
              <FormRow label="Slot Code">
                <TextField fullWidth size="small" value={code} onChange={(e) => setCode(e.target.value)} />
              </FormRow>
            </Grid>
            <Grid item xs={6} sm={3}>
              <FormRow label="Hourly ₹">
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }} value={price} onChange={(e) => setPrice(e.target.value)} />
              </FormRow>
            </Grid>
            <Grid item xs={6} sm={3}>
              <FormRow label="Daily ₹">
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }} placeholder="Optional" value={daily} onChange={(e) => setDaily(e.target.value)} />
              </FormRow>
            </Grid>
            <Grid item xs={6} sm={3}>
              <FormRow label="Monthly ₹">
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }} placeholder="Optional" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
              </FormRow>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" spacing={1}>
                <DsButton size="small" loading={isSaving} onClick={handleSave}>Save</DsButton>
                <DsButton size="small" variant="text" tone="neutral" onClick={handleCancel}>Cancel</DsButton>
              </Stack>
            </Grid>
          </Grid>
        </Box>
      )}
    </Box>
  );
};

const AddSlotForm = ({ locationId, onDone }: {
  locationId: string;
  onDone: () => void;
}) => {
  const qc = useQueryClient();
  const [vehicleType, setVehicleType] = useState('FOUR_WHEELER');
  const [quantity,    setQuantity]    = useState('1');
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [dailyPrice,  setDailyPrice]  = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');

  const addBulk = useMutation({
    mutationFn: (body: object) => api.post(`/admin/locations/${locationId}/slots/bulk`, body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-spaces'] }); onDone(); },
  });

  const canSubmit = hourlyPrice.trim() !== '' && Number(quantity) >= 1;

  const submit = () => {
    if (!canSubmit) return;
    addBulk.mutate({
      vehicleType,
      quantity:     Number(quantity),
      hourlyPrice:  Number(hourlyPrice),
      dailyPrice:   dailyPrice.trim()   !== '' ? Number(dailyPrice)   : undefined,
      monthlyPrice: monthlyPrice.trim() !== '' ? Number(monthlyPrice) : undefined,
    });
  };

  return (
    <Box sx={{ mt: 1.5, border: '1px dashed', borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
      <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1.25 }}>
        Add Slots
      </Typography>

      {/* Vehicle type picker */}
      <Stack direction="row" spacing={0.75} sx={{ mb: 1.5 }}>
        {VT_OPTIONS.map((opt) => (
          <DsButton
            key={opt.value}
            size="small"
            variant={vehicleType === opt.value ? 'solid' : 'outline'}
            tone={vehicleType === opt.value ? 'primary' : 'neutral'}
            startIcon={<opt.Icon size={14} />}
            onClick={() => setVehicleType(opt.value)}
          >
            {opt.label}
          </DsButton>
        ))}
      </Stack>

      {/* Pricing + quantity row */}
      <Grid container spacing={1} alignItems="flex-end">
        <Grid item xs={6} sm={3}>
          <FormRow label="Quantity">
            <TextField
              fullWidth size="small" type="number"
              inputProps={{ min: 1, max: 50 }}
              placeholder="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </FormRow>
        </Grid>
        <Grid item xs={6} sm={3}>
          <FormRow label="Hourly ₹" required>
            <TextField
              fullWidth size="small" type="number"
              inputProps={{ min: 0 }}
              placeholder="e.g. 30"
              value={hourlyPrice}
              onChange={(e) => setHourlyPrice(e.target.value)}
            />
          </FormRow>
        </Grid>
        <Grid item xs={6} sm={3}>
          <FormRow label="Daily ₹">
            <TextField
              fullWidth size="small" type="number"
              inputProps={{ min: 0 }}
              placeholder="Optional"
              value={dailyPrice}
              onChange={(e) => setDailyPrice(e.target.value)}
            />
          </FormRow>
        </Grid>
        <Grid item xs={6} sm={3}>
          <FormRow label="Monthly ₹">
            <TextField
              fullWidth size="small" type="number"
              inputProps={{ min: 0 }}
              placeholder="Optional"
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
            />
          </FormRow>
        </Grid>
        <Grid item xs={12}>
          <Typography variant="caption" color="text.disabled">
            Slot codes are auto-generated. Daily / Monthly left blank = disabled for this slot type.
          </Typography>
        </Grid>
        <Grid item xs={12}>
          <DsButton
            size="small"
            loading={addBulk.isPending}
            disabled={!canSubmit}
            onClick={submit}
            startIcon={<Plus size={14} />}
          >
            Add {Number(quantity) > 1 ? `${quantity} Slots` : 'Slot'}
          </DsButton>
        </Grid>
      </Grid>
    </Box>
  );
};

// ── Slots modal ───────────────────────────────────────────────────────────────
const SlotsModal = ({ space, onClose }: { space: Space; onClose: () => void }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [showAdd, setShowAdd] = useState(false);

  const toggleSlotStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/slots/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const updateSlot = useMutation({
    mutationFn: ({ id, code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType }: {
      id: string; code: string; hourlyPrice: number;
      dailyPrice: number | null; monthlyPrice: number | null; vehicleType: string;
    }) => api.patch(`/admin/slots/${id}`, { code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="sm"
      title={`Slots — ${space.name}`}
      subtitle={`${space.slots.length} slot${space.slots.length !== 1 ? 's' : ''}`}
    >
      <Stack spacing={1}>
        {space.slots.length === 0 && !showAdd && (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
            No slots yet.
          </Typography>
        )}
        {space.slots.map((slot) => (
          <SlotRow
            key={slot.id}
            slot={slot}
            isToggling={toggleSlotStatus.isPending}
            isSaving={updateSlot.isPending}
            onViewBookings={() => { onClose(); navigate(`/slots/${slot.id}/bookings`); }}
            onToggleStatus={() =>
              toggleSlotStatus.mutate({ id: slot.id, status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })
            }
            onSaveEdit={(code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType) => {
              updateSlot.mutate({
                id: slot.id, code,
                hourlyPrice:  Number(hourlyPrice),
                dailyPrice:   dailyPrice.trim()   === '' ? null : Number(dailyPrice),
                monthlyPrice: monthlyPrice.trim() === '' ? null : Number(monthlyPrice),
                vehicleType,
              });
            }}
          />
        ))}

        {showAdd ? (
          <AddSlotForm
            locationId={space.id}
            onDone={() => setShowAdd(false)}
          />
        ) : (
          <Box sx={{ pt: 0.5 }}>
            <DsButton
              size="small" variant="outline" tone="primary"
              startIcon={<Plus size={14} />}
              onClick={() => setShowAdd(true)}
            >
              Add Slots
            </DsButton>
          </Box>
        )}
      </Stack>
    </Modal>
  );
};

// ── Main page ─────────────────────────────────────────────────────────────────
const SpacesPageBody = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const vendorId   = searchParams.get('vendorId')   ?? undefined;
  const vendorName = searchParams.get('vendorName') ?? undefined;
  const isVendorScoped = Boolean(vendorId);

  const [tab, setTab]           = useState<ApprovalStatus | 'ALL'>('ALL');
  const [search, setSearch]     = useState('');
  const [rejectSpace, setRejectSpace] = useState<{ space: Space; mode: 'space' | 'edits' } | null>(null);
  const [slotsSpace, setSlotsSpace]   = useState<Space | null>(null);
  const [pageSize, setPageSize] = useState(15);

  const dSearch = useDebounced(search);
  const [page, setPage] = usePage([tab, dSearch, vendorId]);

  const { data, isLoading } = useQuery<{ items: Space[] } & PageInfo>({
    queryKey: ['admin-spaces', tab, dSearch, vendorId, page, pageSize],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, pageSize };
      if (tab !== 'ALL')     params.status   = tab;
      if (vendorId)          params.vendorId = vendorId;
      if (dSearch.trim())    params.q        = dSearch.trim();
      return (await api.get('/admin/spaces', { params })).data;
    },
    placeholderData: keepPreviousData,
  });

  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/admin/spaces/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const reject = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/spaces/${id}/reject`, { note }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-spaces'] }); setRejectSpace(null); },
  });

  const rejectEdits = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/spaces/${id}/reject-edits`, { note }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-spaces'] }); setRejectSpace(null); },
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/admin/locations/${id}/status`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const spaces: Space[] = data?.items ?? [];

  const columns: readonly ColumnDef<Space>[] = [
    {
      key: 'space',
      header: 'Space',
      render: (s) => (
        <Box>
          <Stack direction="row" alignItems="center" spacing={0.75} flexWrap="wrap" sx={{ mb: 0.25 }}>
            {s.displayId && (
              <Typography variant="caption" sx={{
                px: 0.6, py: 0.15, borderRadius: 0.75, bgcolor: 'action.hover',
                fontFamily: 'monospace', letterSpacing: 0.3, color: 'text.secondary',
              }}>
                {s.displayId}
              </Typography>
            )}
            <Typography variant="body2" fontWeight={700}>{s.name}</Typography>
            {s.approvalStatus === 'APPROVED' && !s.isActive && (
              <StatusChip tone="neutral" label="Inactive" />
            )}
            {Boolean(s.pendingData) && <StatusChip tone="info" label="Pending edits" />}
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5} color="text.disabled">
            <MapPin size={11} />
            <Typography variant="caption">{s.city}, {s.state}</Typography>
          </Stack>
        </Box>
      ),
    },
    {
      key: 'vendor',
      header: 'Vendor',
      render: (s) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{s.vendor?.businessName ?? '-'}</Typography>
          <Typography variant="caption" color="text.disabled">{s.vendor?.user?.email ?? ''}</Typography>
        </Box>
      ),
    },
    {
      key: 'slots',
      header: 'Slots',
      render: (s) => (
        <Stack direction="row" alignItems="center" spacing={0.5} flexWrap="wrap">
          {s.slots.length === 0 ? (
            <Typography variant="caption" color="text.disabled">No slots</Typography>
          ) : (
            <>
              {(['TWO_WHEELER', 'FOUR_WHEELER', 'HEAVY'] as const).map((vt) => {
                const count = s.slots.filter((sl) => normalizeVT(sl.vehicleType) === vt).length;
                if (!count) return null;
                const meta = VT_MAP[vt];
                return (
                  <Stack key={vt} direction="row" alignItems="center" spacing={0.25}
                    sx={{ color: 'text.secondary', fontSize: '0.75rem' }}
                  >
                    <meta.Icon size={12} />
                    <span>{count}</span>
                  </Stack>
                );
              })}
            </>
          )}
        </Stack>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => {
        const meta = STATUS_TONE[s.approvalStatus];
        return (
          <StatusChip
            tone={meta.tone}
            label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
              <meta.Icon size={11} /> {meta.label}
            </Stack>}
          />
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (s) => (
        <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5}>
          {s.approvalStatus === 'PENDING_REVIEW' && (
            <>
              <DsButton
                size="small" tone="secondary"
                loading={approve.isPending && approve.variables === s.id}
                onClick={(e) => { e.stopPropagation(); approve.mutate(s.id); }}
              >
                Approve
              </DsButton>
              <DsButton
                size="small" variant="outline" tone="danger"
                onClick={(e) => { e.stopPropagation(); setRejectSpace({ space: s, mode: 'space' }); }}
              >
                Reject
              </DsButton>
            </>
          )}
          {s.approvalStatus === 'APPROVED' && Boolean(s.pendingData) && (
            <DsButton
              size="small" tone="secondary"
              loading={approve.isPending && approve.variables === s.id}
              onClick={(e) => { e.stopPropagation(); approve.mutate(s.id); }}
            >
              Approve Changes
            </DsButton>
          )}
          <DsButton
            size="small" variant="text" tone="neutral"
            onClick={(e) => { e.stopPropagation(); navigate(`/spaces/${s.displayId ?? s.id}`); }}
          >
            View
          </DsButton>
          <KebabMenu>
            <MenuItem onClick={() => navigate(`/spaces/${s.displayId ?? s.id}/edit`)}>
              Edit Space
            </MenuItem>
            {s.approvalStatus === 'APPROVED' && (
              <MenuItem onClick={() => toggleActive.mutate({ id: s.id, isActive: !s.isActive })}>
                {s.isActive ? 'Deactivate' : 'Activate'}
              </MenuItem>
            )}
            {s.approvalStatus === 'APPROVED' && Boolean(s.pendingData) && (
              <MenuItem variant="warning" onClick={() => setRejectSpace({ space: s, mode: 'edits' })}>
                Reject Changes
              </MenuItem>
            )}
          </KebabMenu>
        </Stack>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      {isVendorScoped && (
        <DsButton
          variant="text" tone="neutral" size="small"
          startIcon={<ArrowLeft size={14} />}
          onClick={() => navigate('/vendors')}
          sx={{ mb: 1.5, ml: -1 }}
        >
          Back to Vendors
        </DsButton>
      )}

      <PageHeader
        title={isVendorScoped ? 'Vendor Spaces' : 'Parking Spaces'}
        subtitle={
          isVendorScoped ? (
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Box sx={{ color: 'primary.main', display: 'flex' }}><Building2 size={14} /></Box>
              <Box component="span">Spaces for{' '}
                <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>{vendorName ?? 'this vendor'}</Box>
              </Box>
            </Stack>
          ) : 'Review, approve, and manage all parking locations and their slots.'
        }
        actions={
          <DsButton
            startIcon={<Plus size={14} />}
            size="small"
            onClick={() =>
              navigate(
                isVendorScoped
                  ? `/spaces/add?vendorId=${vendorId}&vendorName=${encodeURIComponent(vendorName ?? '')}`
                  : '/spaces/add',
              )
            }
          >
            Add Parking Space
          </DsButton>
        }
      />

      {/* Filter bar: tabs left, search right */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 2 }}
      >
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, textTransform: 'none', py: 0 } }}
        >
          <Tab value="ALL"            label={`All (${data?.total ?? 0})`} />
          <Tab value="PENDING_REVIEW" label="Pending Review" />
          <Tab value="APPROVED"       label="Approved" />
          <Tab value="REJECTED"       label="Rejected" />
        </Tabs>

        <TextField
          placeholder="Search name, city, vendor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ width: 240 }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
          }}
        />
      </Stack>

      <DsCard disableContentPadding>
        <DataTable
          rows={spaces}
          rowKey={(s) => s.id}
          columns={columns}
          loading={isLoading}
          emptyText="No spaces found."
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

      {rejectSpace && (
        <RejectModal
          space={rejectSpace.space}
          mode={rejectSpace.mode}
          loading={reject.isPending || rejectEdits.isPending}
          onClose={() => setRejectSpace(null)}
          onConfirm={(note) =>
            rejectSpace.mode === 'edits'
              ? rejectEdits.mutate({ id: rejectSpace.space.id, note })
              : reject.mutate({ id: rejectSpace.space.id, note })
          }
        />
      )}

      {slotsSpace && (
        <SlotsModal space={slotsSpace} onClose={() => setSlotsSpace(null)} />
      )}
    </Box>
  );
};

export const SpacesPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <SpacesPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
