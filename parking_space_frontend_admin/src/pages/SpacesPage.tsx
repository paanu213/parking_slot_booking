import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Clock, CheckCircle2, XCircle, MapPin, Layers, Plus,
  Bike, Car, Truck, ChevronDown, ChevronUp, Pencil, ToggleLeft, ToggleRight,
  ArrowLeft, Building2, CalendarCheck,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, FormRow, TextField,
  Stack, Box, Typography, Tabs, Tab, Skeleton,
} from '@ps/ui/mui';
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
  PENDING_REVIEW: { tone: 'warning', Icon: Clock,         label: 'Pending Review' },
  APPROVED:       { tone: 'success', Icon: CheckCircle2,  label: 'Approved' },
  REJECTED:       { tone: 'danger',  Icon: XCircle,       label: 'Rejected' },
};

const VT_MAP: Record<string, { Icon: typeof Car; label: string }> = {
  TWO_WHEELER:  { Icon: Bike,  label: '2-Wheeler' },
  FOUR_WHEELER: { Icon: Car,   label: '4-Wheeler' },
  HEAVY:        { Icon: Truck, label: 'Heavy' },
  CAR:          { Icon: Car,   label: '4-Wheeler' },
};

const VT_OPTIONS = [
  { value: 'TWO_WHEELER',  label: '2-Wheeler', Icon: Bike  },
  { value: 'FOUR_WHEELER', label: '4-Wheeler', Icon: Car   },
  { value: 'HEAVY',        label: 'Heavy',     Icon: Truck },
] as const;

const normalizeVT = (v: string) => (v === 'CAR' ? 'FOUR_WHEELER' : v);

// ── Slot management row ───────────────────────────────────────────────────────
const SlotRow = ({
  slot, onToggleStatus, onSaveEdit, onViewBookings, isToggling, isSaving,
}: {
  slot: Slot;
  onToggleStatus: () => void;
  onSaveEdit: (code: string, hourlyPrice: string, monthlyPrice: string, vehicleType: string) => void;
  onViewBookings: () => void;
  isToggling: boolean;
  isSaving: boolean;
}) => {
  const [editing, setEditing]         = useState(false);
  const [code, setCode]               = useState(slot.code);
  const [price, setPrice]             = useState(String(slot.hourlyPrice));
  const [monthly, setMonthly]         = useState(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');
  const [vehicleType, setVehicleType] = useState(normalizeVT(slot.vehicleType));
  const vt = VT_MAP[slot.vehicleType] ?? { Icon: Car, label: slot.vehicleType };

  const handleSave = () => { onSaveEdit(code.trim(), price, monthly, vehicleType); setEditing(false); };
  const handleCancel = () => {
    setCode(slot.code); setPrice(String(slot.hourlyPrice));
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
            {vt.label} · ₹{Number(slot.hourlyPrice).toLocaleString('en-IN')}/hr
            {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && (
              <> · ₹{Number(slot.dailyPrice).toLocaleString('en-IN')}/day</>
            )}
            {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && (
              <> · ₹{Number(slot.monthlyPrice).toLocaleString('en-IN')}/mo</>
            )}
          </Typography>
        </Box>

        <StatusChip
          tone={slot.status === 'ACTIVE' ? 'success' : 'neutral'}
          label={slot.status}
        />

        <Stack direction="row" alignItems="center" spacing={0.5}>
          <DsButton
            size="small" variant="text" tone="neutral"
            startIcon={<CalendarCheck size={14} />}
            onClick={onViewBookings}
          >
            Bookings
          </DsButton>
          <DsButton size="small" variant="text" tone="neutral" onClick={() => setEditing((e) => !e)}>
            <Pencil size={14} />
          </DsButton>
          <DsButton
            size="small" variant="text" tone="neutral"
            disabled={isToggling}
            onClick={onToggleStatus}
          >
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

          <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="flex-end">
            <Box sx={{ minWidth: 160, flex: 1 }}>
              <FormRow label="Slot Code">
                <TextField fullWidth size="small" value={code} onChange={(e) => setCode(e.target.value)} />
              </FormRow>
            </Box>
            <Box sx={{ width: 120 }}>
              <FormRow label="Price / hr (₹)">
                <TextField size="small" type="number" inputProps={{ min: 0 }} value={price} onChange={(e) => setPrice(e.target.value)} />
              </FormRow>
            </Box>
            <Box sx={{ width: 140 }}>
              <FormRow label="Monthly (₹)">
                <TextField size="small" type="number" inputProps={{ min: 0 }} placeholder="Optional" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
              </FormRow>
            </Box>
            <DsButton size="small" loading={isSaving} onClick={handleSave}>Save</DsButton>
            <DsButton size="small" variant="text" tone="neutral" onClick={handleCancel}>Cancel</DsButton>
          </Stack>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.75 }}>
            Monthly = 30-day subscription pass. Leave blank to disable monthly bookings for this slot.
          </Typography>
        </Box>
      )}
    </Box>
  );
};

const AddSlotForm = ({
  submitting, onAdd,
}: {
  submitting: boolean;
  onAdd: (code: string, hourlyPrice: string, monthlyPrice: string, vehicleType: string) => void;
}) => {
  const [code, setCode]               = useState('');
  const [vehicleType, setVehicleType] = useState('FOUR_WHEELER');
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('');

  const submit = () => {
    if (!code.trim() || hourlyPrice.trim() === '') return;
    onAdd(code.trim(), hourlyPrice, monthlyPrice, vehicleType);
    setCode(''); setHourlyPrice(''); setMonthlyPrice(''); setVehicleType('FOUR_WHEELER');
  };

  return (
    <Box sx={{ mt: 2, border: '1px dashed', borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
      <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
        Add New Slot
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
        <TextField size="small" placeholder="Code (A1)" value={code}
          onChange={(e) => setCode(e.target.value)} sx={{ flex: 1 }} />
        <TextField
          size="small" select SelectProps={{ native: true }}
          value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}
          sx={{ width: { xs: '100%', sm: 140 } }}
        >
          {VT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </TextField>
        <TextField size="small" type="number" inputProps={{ min: 0 }} placeholder="Hourly ₹"
          value={hourlyPrice} onChange={(e) => setHourlyPrice(e.target.value)}
          sx={{ width: { xs: '100%', sm: 140 } }} />
        <TextField size="small" type="number" inputProps={{ min: 0 }} placeholder="Monthly ₹ (optional)"
          value={monthlyPrice} onChange={(e) => setMonthlyPrice(e.target.value)}
          sx={{ width: { xs: '100%', sm: 160 } }} />
        <DsButton
          size="small"
          loading={submitting}
          disabled={!code.trim() || hourlyPrice.trim() === ''}
          onClick={submit}
          startIcon={<Plus size={14} />}
        >
          Add Slot
        </DsButton>
      </Stack>
      <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.75 }}>
        Monthly = 30-day pass. Leave blank to disable monthly bookings for this slot.
      </Typography>
    </Box>
  );
};

// ── Main page body ────────────────────────────────────────────────────────────
const SpacesPageBody = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const vendorId   = searchParams.get('vendorId')   ?? undefined;
  const vendorName = searchParams.get('vendorName') ?? undefined;
  const isVendorScoped = Boolean(vendorId);

  const [tab, setTab]               = useState<ApprovalStatus | 'ALL'>('ALL');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote]   = useState('');
  const [rejectMode, setRejectMode]   = useState<'space' | 'edits'>('space');
  const [expandedSlotsId, setExpandedSlotsId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-spaces', tab, vendorId],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (tab !== 'ALL') params.status   = tab;
      if (vendorId)      params.vendorId = vendorId;
      return (await api.get('/admin/spaces', { params })).data;
    },
  });

  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/admin/spaces/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const reject = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/spaces/${id}/reject`, { note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-spaces'] });
      setRejectingId(null); setRejectNote('');
    },
  });

  const rejectEdits = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.post(`/admin/spaces/${id}/reject-edits`, { note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-spaces'] });
      setRejectingId(null); setRejectNote('');
    },
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/admin/locations/${id}/status`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const toggleSlotStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/slots/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const updateSlot = useMutation({
    mutationFn: ({ id, code, hourlyPrice, monthlyPrice, vehicleType }: {
      id: string; code: string; hourlyPrice: number;
      monthlyPrice: number | null; vehicleType: string;
    }) => api.patch(`/admin/slots/${id}`, { code, hourlyPrice, monthlyPrice, vehicleType }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const addSlot = useMutation({
    mutationFn: ({ locationId, code, hourlyPrice, monthlyPrice, vehicleType }: {
      locationId: string; code: string; hourlyPrice: number;
      monthlyPrice: number | null; vehicleType: string;
    }) => api.post(`/admin/locations/${locationId}/slots`, {
      code, hourlyPrice, vehicleType,
      ...(monthlyPrice != null && monthlyPrice > 0 ? { monthlyPrice } : {}),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-spaces'] }),
  });

  const openReject = (id: string, mode: 'space' | 'edits') => {
    setRejectingId(id); setRejectMode(mode); setRejectNote('');
  };

  const anyPending = approve.isPending || reject.isPending || rejectEdits.isPending || toggleActive.isPending;

  const spaces: Space[] = data?.items ?? [];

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
              <Box component="span">Showing spaces for{' '}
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

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ mb: 2.5, minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none' } }}
      >
        <Tab value="ALL"            label="All" />
        <Tab value="PENDING_REVIEW" label="Pending Review" />
        <Tab value="APPROVED"       label="Approved" />
        <Tab value="REJECTED"       label="Rejected" />
      </Tabs>

      <Stack spacing={1.5}>
        {isLoading ? (
          [1, 2, 3].map((i) => <Skeleton key={i} variant="rectangular" height={96} />)
        ) : spaces.length === 0 ? (
          <DsCard sx={{ textAlign: 'center' }}>
            <Typography color="text.secondary">No spaces found for this filter.</Typography>
          </DsCard>
        ) : (
          spaces.map((space) => {
            const meta            = STATUS_TONE[space.approvalStatus];
            const isRejecting     = rejectingId === space.id;
            const isApproved      = space.approvalStatus === 'APPROVED';
            const hasPendingEdits = Boolean(space.pendingData);
            const slotsExpanded   = expandedSlotsId === space.id;

            return (
              <DsCard key={space.id} disableContentPadding>
                <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'flex-start' }}
                  justifyContent="space-between" spacing={1.5} sx={{ p: 2 }}
                >
                  {/* Left info */}
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 0.5 }}>
                      {space.displayId && (
                        <Typography variant="caption" fontWeight={700}
                          sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'action.hover',
                                color: 'text.secondary', letterSpacing: 0.3, fontFamily: 'monospace' }}>
                          {space.displayId}
                        </Typography>
                      )}
                      <Typography variant="subtitle1" fontWeight={700}>{space.name}</Typography>
                      <StatusChip
                        tone={meta.tone}
                        label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                          <meta.Icon size={11} /> {meta.label}
                        </Stack>}
                      />
                      {isApproved && !space.isActive && <StatusChip tone="neutral" label="Inactive" />}
                      {hasPendingEdits && <StatusChip tone="info" label="Has pending edits" />}
                    </Stack>

                    <Stack direction="row" spacing={2} flexWrap="wrap" sx={{ color: 'text.disabled', mb: 0.25 }}>
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <MapPin size={11} />
                        <Typography variant="caption">
                          {space.addressLine}, {space.city}, {space.state}
                        </Typography>
                      </Stack>
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <Layers size={11} />
                        <Typography variant="caption">
                          {space.slots.length} slot{space.slots.length !== 1 ? 's' : ''}
                        </Typography>
                      </Stack>
                    </Stack>

                    <Typography variant="caption" color="text.disabled">
                      Vendor:{' '}
                      <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                        {space.vendor?.businessName}
                      </Box>
                      {' · '}{space.vendor?.user?.email}
                    </Typography>

                    {space.approvalStatus === 'REJECTED' && space.approvalNote && (
                      <Box sx={{
                        mt: 1, borderRadius: 1.5, border: '1px solid', borderColor: 'error.light',
                        bgcolor: 'rgba(225,29,72,0.08)', px: 1.5, py: 1,
                      }}>
                        <Typography variant="caption" color="error.dark">
                          <Box component="span" sx={{ fontWeight: 600 }}>Rejection note: </Box>
                          {space.approvalNote}
                        </Typography>
                      </Box>
                    )}
                  </Box>

                  {/* Right actions */}
                  <Stack direction="row" alignItems="center" spacing={1} flexShrink={0}>
                    <DsButton variant="text" tone="neutral" size="small"
                      onClick={() => navigate(`/spaces/${space.displayId ?? space.id}`)}>
                      View Details
                    </DsButton>

                    {space.approvalStatus === 'PENDING_REVIEW' && (
                      <>
                        <DsButton size="small" loading={approve.isPending && approve.variables === space.id}
                          onClick={() => approve.mutate(space.id)}>
                          Approve
                        </DsButton>
                        <DsButton size="small" variant="outline" tone="danger"
                          onClick={() => openReject(space.id, 'space')}>
                          Reject
                        </DsButton>
                      </>
                    )}

                    {isApproved && hasPendingEdits && (
                      <DsButton size="small" loading={approve.isPending && approve.variables === space.id}
                        onClick={() => approve.mutate(space.id)}>
                        Approve Changes
                      </DsButton>
                    )}

                    {space.slots.length > 0 && (
                      <DsButton
                        size="small" variant="text" tone="neutral"
                        startIcon={<Layers size={14} />}
                        endIcon={slotsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        onClick={() => setExpandedSlotsId(slotsExpanded ? null : space.id)}
                      >
                        Slots
                      </DsButton>
                    )}

                    <KebabMenu>
                      <MenuItem onClick={() => navigate(`/spaces/${space.displayId ?? space.id}/edit`)}>
                        Edit Space
                      </MenuItem>
                      {isApproved && (
                        <MenuItem
                          disabled={anyPending}
                          onClick={() => toggleActive.mutate({ id: space.id, isActive: !space.isActive })}
                        >
                          {space.isActive ? 'Deactivate Space' : 'Activate Space'}
                        </MenuItem>
                      )}
                    </KebabMenu>
                  </Stack>
                </Stack>

                {/* Slots panel */}
                {slotsExpanded && (
                  <Box sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', p: 2 }}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                      Slots ({space.slots.length})
                    </Typography>
                    <Stack spacing={1}>
                      {space.slots.map((slot) => (
                        <SlotRow
                          key={slot.id}
                          slot={slot}
                          isToggling={toggleSlotStatus.isPending}
                          isSaving={updateSlot.isPending}
                          onViewBookings={() =>
                            navigate(`/slots/${slot.id}/bookings?backTo=${encodeURIComponent(`/spaces${window.location.search}`)}`)
                          }
                          onToggleStatus={() =>
                            toggleSlotStatus.mutate({
                              id: slot.id,
                              status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                            })
                          }
                          onSaveEdit={(code, hourlyPrice, monthlyPrice, vehicleType) => {
                            const mp = monthlyPrice.trim();
                            updateSlot.mutate({
                              id: slot.id, code,
                              hourlyPrice: Number(hourlyPrice),
                              monthlyPrice: mp === '' ? null : Number(mp),
                              vehicleType,
                            });
                          }}
                        />
                      ))}
                    </Stack>

                    <AddSlotForm
                      submitting={addSlot.isPending}
                      onAdd={(code, hourlyPrice, monthlyPrice, vehicleType) =>
                        addSlot.mutate({
                          locationId: space.id, code,
                          hourlyPrice: Number(hourlyPrice),
                          monthlyPrice: monthlyPrice.trim() === '' ? null : Number(monthlyPrice),
                          vehicleType,
                        })
                      }
                    />
                  </Box>
                )}

                {/* Reject panel */}
                {isRejecting && (
                  <Box sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', p: 2 }}>
                    <FormRow
                      label={rejectMode === 'edits'
                        ? 'Reason for rejecting vendor changes'
                        : 'Rejection reason (shown to vendor)'}
                    >
                      <TextField
                        fullWidth multiline rows={2}
                        placeholder={rejectMode === 'edits'
                          ? 'Explain why the changes are not approved...'
                          : 'Explain why this space is being rejected...'}
                        value={rejectNote}
                        onChange={(e) => setRejectNote(e.target.value)}
                      />
                    </FormRow>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                      <DsButton
                        tone="danger" size="small"
                        loading={reject.isPending || rejectEdits.isPending}
                        onClick={() =>
                          rejectMode === 'edits'
                            ? rejectEdits.mutate({ id: space.id, note: rejectNote })
                            : reject.mutate({ id: space.id, note: rejectNote })
                        }
                      >
                        {rejectMode === 'edits' ? 'Confirm Reject Changes' : 'Confirm Reject'}
                      </DsButton>
                      <DsButton variant="text" tone="neutral" size="small"
                        onClick={() => { setRejectingId(null); setRejectNote(''); }}
                      >
                        Cancel
                      </DsButton>
                    </Stack>
                  </Box>
                )}
              </DsCard>
            );
          })
        )}
      </Stack>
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
