import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Clock, CheckCircle2, XCircle, AlertCircle, ChevronDown, ChevronUp,
  Sparkles, Bike, Car, Truck, Trash2, CalendarCheck, MapPin, ExternalLink,
} from 'lucide-react';
import type { LucideProps } from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, FormRow, TextField,
  Stack, Box, Typography, Grid, Skeleton, Divider,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { AmenityIcon } from '@ps/ui';
import { LocationImages } from '@/features/LocationImages';
import { SpaceForm, type SpaceFormValues } from '@/features/SpaceForm';

interface Amenity {
  id: string;
  name: string;
  icon: string;
  description?: string;
}

type ApprovalStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';

const VEHICLE_TYPE_MAP: Record<string, { Icon: React.ComponentType<LucideProps>; label: string }> = {
  TWO_WHEELER:  { Icon: Bike,  label: '2-Wheeler' },
  FOUR_WHEELER: { Icon: Car,   label: '4-Wheeler' },
  HEAVY:        { Icon: Truck, label: 'Heavy' },
};
const VEHICLE_TYPES = Object.entries(VEHICLE_TYPE_MAP) as [string, { Icon: React.ComponentType<LucideProps>; label: string }][];

interface Slot {
  id: string;
  code: string;
  vehicleType: string;
  hourlyPrice: number;
  dailyPrice?: number | null;
  monthlyPrice?: number | null;
  status: 'ACTIVE' | 'INACTIVE';
}

interface Image {
  id: string;
  url: string;
  sortOrder: number;
}

interface PendingEditRequest {
  data: Record<string, unknown>;
  submittedAt: string;
}

interface ParkingSpace {
  id: string;
  displayId?: string | null;
  name: string;
  addressLine: string;
  landmark?: string | null;
  area?: string | null;
  district?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude: number;
  longitude: number;
  description?: string;
  isActive: boolean;
  approvalStatus: ApprovalStatus;
  approvalNote?: string;
  pendingData?: string;
  pendingEdits?: PendingEditRequest[];
  hasPendingEdits?: boolean;
  lastEditRejectionNote?: string | null;
  lastEditRejectedAt?: string | null;
  slots: Slot[];
  images: Image[];
  amenities: { amenity: Amenity }[];
}

interface SlotFormValues {
  code: string;
  vehicleType: string;
  hourlyPrice: number;
  dailyPrice?: number | null;
  monthlyPrice?: number | null;
}

const editDefaultsFor = (space: ParkingSpace) => {
  let latest: Record<string, unknown> = {};
  if (space.pendingData) {
    try {
      const parsed = JSON.parse(space.pendingData);
      if (Array.isArray(parsed) && parsed.length) latest = parsed[parsed.length - 1]?.data ?? {};
      else if (parsed && typeof parsed === 'object') latest = parsed as Record<string, unknown>;
    } catch { latest = {}; }
  }
  const merged: any = { ...space, ...latest };
  return {
    ...merged,
    landmark: merged.landmark ?? undefined,
    area:     merged.area ?? undefined,
    district: merged.district ?? undefined,
  };
};

const STATUS_META: Record<ApprovalStatus, { label: string; tone: 'warning' | 'success' | 'danger'; icon: React.ReactNode }> = {
  PENDING_REVIEW: { label: 'Under Review', tone: 'warning', icon: <Clock size={10} /> },
  APPROVED:       { label: 'Live',         tone: 'success', icon: <CheckCircle2 size={10} /> },
  REJECTED:       { label: 'Rejected',     tone: 'danger',  icon: <XCircle size={10} /> },
};

const InfoBanner = ({
  tone, children,
}: {
  tone: 'info' | 'warning' | 'danger';
  children: React.ReactNode;
}) => {
  const palette = {
    info:    { bg: 'info.lighter',    border: 'info.light',    color: 'info.dark' },
    warning: { bg: 'warning.lighter', border: 'warning.light', color: 'warning.dark' },
    danger:  { bg: 'error.lighter',   border: 'error.light',   color: 'error.dark' },
  }[tone];
  return (
    <Box sx={{
      mx: 2, mb: 1.5, px: 1.5, py: 1, borderRadius: 1.5,
      border: 1, borderColor: palette.border, bgcolor: palette.bg,
    }}>
      <Typography variant="caption" sx={{ color: palette.color }}>{children}</Typography>
    </Box>
  );
};

const FIELD_LABELS: Record<string, string> = {
  name:        'Space Name',
  description: 'Description',
  addressLine: 'Street Address',
  landmark:    'Landmark',
  area:        'Area / Locality',
  district:    'District',
  city:        'City',
  state:       'State',
  pincode:     'Pincode',
  latitude:    'Latitude',
  longitude:   'Longitude',
};

const fmtVal = (v: unknown) => (v == null || v === '' ? '—' : String(v));
const fmtSubmittedAt = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const PendingEditsBanner = ({
  space, requests,
}: { space: ParkingSpace; requests: PendingEditRequest[] }) => {
  const [open, setOpen] = useState(false);
  if (requests.length === 0) return null;

  const live: Record<string, unknown> = Object.fromEntries(
    Object.keys(FIELD_LABELS).map((k) => [k, (space as any)[k]]),
  );

  return (
    <Box sx={{
      mx: 2, mb: 1.5, borderRadius: 1.5,
      border: 1, borderColor: 'warning.light', bgcolor: 'warning.lighter',
    }}>
      <Stack direction="row" alignItems="center" spacing={1}
        sx={{ px: 1.5, py: 1, flexWrap: 'wrap' }}
      >
        <AlertCircle size={14} color="var(--mui-palette-warning-dark, #b45309)" />
        <Typography variant="caption" sx={{ color: 'warning.dark', fontWeight: 600 }}>
          {requests.length} change{requests.length === 1 ? '' : 's'} awaiting admin review
        </Typography>
        <Typography variant="caption" sx={{ color: 'warning.dark', opacity: 0.8 }}>
          · Live values unchanged until approved
        </Typography>
        <Box sx={{ ml: 'auto' }}>
          <DsButton size="small" variant="text" tone="neutral"
            startIcon={open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'Hide details' : 'View what’s pending'}
          </DsButton>
        </Box>
      </Stack>
      {open && (
        <Box sx={{ borderTop: 1, borderColor: 'warning.light', p: 1.5 }}>
          {requests.map((req, idx) => {
            const prev = idx === 0 ? live : requests[idx - 1].data;
            const changed = Object.keys(FIELD_LABELS).filter(
              (f) => f in req.data && String(prev[f] ?? '') !== String(req.data[f] ?? ''),
            );
            if (changed.length === 0) return null;
            return (
              <Box key={idx} sx={{ mb: idx === requests.length - 1 ? 0 : 1.5 }}>
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                  <Typography variant="caption" fontWeight={700} color="warning.dark">
                    {requests.length > 1 ? `Request #${idx + 1}` : 'Requested changes'}
                  </Typography>
                  {req.submittedAt && (
                    <Typography variant="caption" color="text.disabled">
                      Submitted {fmtSubmittedAt(req.submittedAt)}
                    </Typography>
                  )}
                </Stack>
                <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', overflowX: 'auto' }}>
                  <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                    <Box component="thead" sx={{ bgcolor: 'action.hover' }}>
                      <tr>
                        <Box component="th" sx={{ p: 0.75, textAlign: 'left', fontWeight: 600, color: 'text.secondary' }}>Field</Box>
                        <Box component="th" sx={{ p: 0.75, textAlign: 'left', fontWeight: 600, color: 'text.secondary' }}>Current</Box>
                        <Box component="th" sx={{ p: 0.75, textAlign: 'left', fontWeight: 600, color: 'text.secondary' }}>Requested</Box>
                      </tr>
                    </Box>
                    <Box component="tbody">
                      {changed.map((f) => (
                        <Box component="tr" key={f} sx={{ borderTop: 1, borderColor: 'divider' }}>
                          <Box component="td" sx={{ p: 0.75, fontWeight: 600 }}>{FIELD_LABELS[f]}</Box>
                          <Box component="td" sx={{ p: 0.75, color: 'text.secondary', wordBreak: 'break-word' }}>{fmtVal(prev[f])}</Box>
                          <Box component="td" sx={{ p: 0.75, color: 'warning.dark', fontWeight: 600, wordBreak: 'break-word' }}>{fmtVal(req.data[f])}</Box>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
};

const RejectedEditsBanner = ({
  note, rejectedAt, onDismiss, dismissing,
}: { note: string; rejectedAt?: string | null; onDismiss: () => void; dismissing?: boolean }) => (
  <Box sx={{
    mx: 2, mb: 1.5, px: 1.5, py: 1, borderRadius: 1.5,
    border: 1, borderColor: 'error.light', bgcolor: 'error.lighter',
  }}>
    <Stack direction="row" alignItems="flex-start" spacing={1}>
      <XCircle size={14} color="var(--mui-palette-error-dark, #b91c1c)" style={{ marginTop: 2, flexShrink: 0 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" sx={{ color: 'error.dark', fontWeight: 700, display: 'block' }}>
          Admin rejected your last update{rejectedAt ? ` on ${fmtSubmittedAt(rejectedAt)}` : ''}
        </Typography>
        <Typography variant="caption" sx={{ color: 'error.dark', display: 'block', mt: 0.25 }}>
          Reason: {note}
        </Typography>
        <Typography variant="caption" sx={{ color: 'error.dark', opacity: 0.8, display: 'block', mt: 0.25 }}>
          Your live space is unchanged. Edit again below and resubmit for review.
        </Typography>
      </Box>
      <DsButton size="small" variant="text" tone="neutral"
        onClick={onDismiss} disabled={dismissing}
      >
        {dismissing ? 'Dismissing…' : 'Dismiss'}
      </DsButton>
    </Stack>
  </Box>
);

const SpaceDetail = ({
  label, value, mono, colSpan = 1,
}: { label: string; value?: React.ReactNode; mono?: boolean; colSpan?: number }) => {
  if (value == null || value === '') return null;
  return (
    <Grid item xs={colSpan === 3 ? 12 : 6} sm={colSpan === 3 ? 12 : colSpan === 2 ? 12 : 4}>
      <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.25 }}>{label}</Typography>
      <Typography variant="body2" sx={{
        wordBreak: 'break-word',
        fontFamily: mono ? 'monospace' : undefined,
        fontSize: mono ? '0.75rem' : undefined,
      }}>
        {value}
      </Typography>
    </Grid>
  );
};

const SlotEditForm = ({
  slot, onSubmit, submitting, onCancel,
}: {
  slot: Slot;
  onSubmit: (v: Partial<SlotFormValues>) => void;
  submitting: boolean;
  onCancel: () => void;
}) => {
  const [vehicleType, setVehicleType] = useState(slot.vehicleType || 'FOUR_WHEELER');
  const { register, handleSubmit } = useForm<SlotFormValues>({
    defaultValues: {
      code: slot.code,
      hourlyPrice: slot.hourlyPrice,
      dailyPrice: slot.dailyPrice ?? undefined,
      monthlyPrice: slot.monthlyPrice ?? undefined,
    },
  });
  return (
    <Box component="form" sx={{ p: 1.5 }}
      onSubmit={handleSubmit((v) =>
        onSubmit({
          code: v.code,
          vehicleType,
          hourlyPrice: Number(v.hourlyPrice),
          dailyPrice:   v.dailyPrice   != null && String(v.dailyPrice)   !== '' ? Number(v.dailyPrice)   : null,
          monthlyPrice: v.monthlyPrice != null && String(v.monthlyPrice) !== '' ? Number(v.monthlyPrice) : null,
        })
      )}
    >
      <Stack direction="row" spacing={0.75} sx={{ mb: 1.5 }}>
        {VEHICLE_TYPES.map(([key, { Icon, label }]) => {
          const active = vehicleType === key;
          return (
            <Box key={key} component="button" type="button"
              onClick={() => setVehicleType(key)}
              sx={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: 0.5, py: 1, borderRadius: 1.5,
                border: '2px solid', borderColor: active ? 'primary.main' : 'divider',
                bgcolor: active ? 'primary.lighter' : 'background.paper',
                color: active ? 'primary.dark' : 'text.secondary',
                fontSize: '0.75rem', cursor: 'pointer',
                '&:hover': { borderColor: active ? 'primary.main' : 'text.disabled' },
              }}
            >
              <Icon size={16} />
              {label}
            </Box>
          );
        })}
      </Stack>
      <Grid container spacing={1} sx={{ mb: 1.5 }}>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth placeholder="Code" required {...register('code')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Hourly ₹" required {...register('hourlyPrice')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Daily ₹" {...register('dailyPrice')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Monthly ₹" {...register('monthlyPrice')} />
        </Grid>
      </Grid>
      <Stack direction="row" spacing={1}>
        <DsButton fullWidth type="submit" size="small" variant="solid" tone="primary" disabled={submitting}>
          {submitting ? 'Saving…' : 'Save'}
        </DsButton>
        <DsButton size="small" variant="outline" tone="neutral" onClick={onCancel}>
          Cancel
        </DsButton>
      </Stack>
    </Box>
  );
};

const NewSlotForm = ({
  onSubmit, submitting,
}: {
  onSubmit: (v: Omit<SlotFormValues, 'code'>) => void;
  submitting: boolean;
}) => {
  const [vehicleType, setVehicleType] = useState('FOUR_WHEELER');
  const { register, handleSubmit, reset } = useForm<SlotFormValues>();
  return (
    <Box component="form"
      onSubmit={handleSubmit((v) => {
        onSubmit({
          vehicleType,
          hourlyPrice: Number(v.hourlyPrice),
          dailyPrice:   v.dailyPrice   != null && String(v.dailyPrice)   !== '' ? Number(v.dailyPrice)   : null,
          monthlyPrice: v.monthlyPrice != null && String(v.monthlyPrice) !== '' ? Number(v.monthlyPrice) : null,
        });
        reset();
        setVehicleType('FOUR_WHEELER');
      })}
    >
      <Stack direction="row" spacing={0.75} sx={{ mb: 1 }}>
        {VEHICLE_TYPES.map(([key, { Icon, label }]) => {
          const active = vehicleType === key;
          return (
            <Box key={key} component="button" type="button"
              onClick={() => setVehicleType(key)}
              sx={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: 0.5, py: 1, borderRadius: 1.5,
                border: '2px solid', borderColor: active ? 'primary.main' : 'divider',
                bgcolor: active ? 'primary.lighter' : 'background.paper',
                color: active ? 'primary.dark' : 'text.secondary',
                fontSize: '0.75rem', cursor: 'pointer',
                '&:hover': { borderColor: active ? 'primary.main' : 'text.disabled' },
              }}
            >
              <Icon size={16} />
              {label}
            </Box>
          );
        })}
      </Stack>
      <Grid container spacing={1}>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Hourly ₹ *" required {...register('hourlyPrice')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Daily ₹" {...register('dailyPrice')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <TextField size="small" fullWidth type="number" inputProps={{ step: 'any' }} placeholder="Monthly ₹" {...register('monthlyPrice')} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <DsButton fullWidth type="submit" size="small" variant="solid" tone="primary" disabled={submitting}>
            {submitting ? 'Adding…' : '+ Add Slot'}
          </DsButton>
        </Grid>
      </Grid>
    </Box>
  );
};

const ParkingSpacesPageBody = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editingAmenitiesId, setEditingAmenitiesId] = useState<string | null>(null);
  const [amenityDraft, setAmenityDraft] = useState<Set<string>>(new Set());

  const list = useQuery({
    queryKey: ['vendor-spaces'],
    queryFn: async () => (await api.get<{ items: ParkingSpace[] }>('/vendor/locations')).data,
  });

  const amenitiesQuery = useQuery<{ items: Amenity[] }>({
    queryKey: ['amenities'],
    queryFn: async () => (await api.get('/vendor/amenities')).data,
    staleTime: 60_000,
  });
  const allAmenities = amenitiesQuery.data?.items ?? [];

  const updateAmenities = useMutation({
    mutationFn: ({ id, amenityIds }: { id: string; amenityIds: string[] }) =>
      api.put(`/vendor/locations/${id}/amenities`, { amenityIds }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-spaces'] });
      setEditingAmenitiesId(null);
    },
  });

  const updateSpace = useMutation({
    mutationFn: ({ id, input }: { id: string; input: SpaceFormValues }) =>
      api.put(`/vendor/locations/${id}`, input).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-spaces'] });
      setEditingSpaceId(null);
    },
    onError: (e: any) => {
      const base =
        e?.response?.data?.error?.message ??
        e?.response?.data?.message ??
        e?.message ??
        'Failed to submit changes. Please try again.';
      const details = e?.response?.data?.error?.details;
      const fieldErrors = details?.fieldErrors ?? {};
      const extra = Object.keys(fieldErrors)
        .map((f) => `${f}: ${(fieldErrors[f] ?? []).join(', ')}`)
        .join('\n');
      alert(extra ? `${base}\n\n${extra}` : base);
    },
  });

  const toggleSpace = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/vendor/locations/${id}/status`, { isActive }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
  });

  const dismissEditRejection = useMutation({
    mutationFn: (id: string) =>
      api.post(`/vendor/locations/${id}/dismiss-edit-rejection`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
  });

  const deleteSpace = useMutation({
    mutationFn: (id: string) => api.delete(`/vendor/locations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
    onError: (e: any) => {
      const msg =
        e?.response?.data?.error?.message ??
        e?.response?.data?.message ??
        'Failed to delete. Please try again.';
      alert(msg);
    },
  });

  const addSlot = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Omit<SlotFormValues, 'code'> }) =>
      api.post(`/vendor/locations/${id}/slots`, input).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
  });

  const updateSlot = useMutation({
    mutationFn: ({ slotId, input }: { slotId: string; input: Partial<SlotFormValues> }) =>
      api.patch(`/vendor/slots/${slotId}`, input).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-spaces'] });
      setEditingSlotId(null);
    },
  });

  const toggleSlot = useMutation({
    mutationFn: ({ slotId, status }: { slotId: string; status: 'ACTIVE' | 'INACTIVE' }) =>
      api.patch(`/vendor/slots/${slotId}/status`, { status }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
  });

  const spaces = list.data?.items ?? [];

  return (
    <Box sx={{
      p: 3,
      // Fill the AppShell <main> so empty/loading cards can stretch to the
      // full section height instead of floating as small islands.
      minHeight: '100%',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <PageHeader
        title="Parking Spaces"
        actions={
          <DsButton variant="solid" tone="primary" onClick={() => navigate('/spaces/add')}>
            + Add Space
          </DsButton>
        }
      />

      <Stack spacing={2} sx={{ flex: 1, minHeight: 0 }}>
        {list.isLoading ? (
          <DsCard sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5, p: 2 }}>
            <Skeleton variant="rectangular" height={96} />
            <Skeleton variant="rectangular" height={96} />
            <Skeleton variant="rectangular" sx={{ flex: 1, minHeight: 96 }} />
          </DsCard>
        ) : spaces.length === 0 ? (
          <DsCard sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            p: { xs: 4, md: 6 },
            minHeight: 320,
          }}>
            <Box sx={{
              width: 72, height: 72, borderRadius: 2,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              bgcolor: 'action.hover', color: 'text.disabled', mb: 2,
            }}>
              <MapPin size={32} />
            </Box>
            <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>
              No parking spaces yet
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360, mb: 2.5 }}>
              Add your first space to start accepting bookings. It takes about 3 minutes.
            </Typography>
            <DsButton variant="solid" tone="primary" onClick={() => navigate('/spaces/add')}>
              + Add your first space
            </DsButton>
          </DsCard>
        ) : (
          spaces.map((space) => {
            const meta = STATUS_META[space.approvalStatus];
            const isApproved = space.approvalStatus === 'APPROVED';
            const isRejected = space.approvalStatus === 'REJECTED';
            const pendingRequests: PendingEditRequest[] =
              space.pendingEdits && space.pendingEdits.length > 0
                ? space.pendingEdits
                : (() => {
                    if (!space.pendingData) return [];
                    try {
                      const parsed = JSON.parse(space.pendingData);
                      if (Array.isArray(parsed)) return parsed.filter((e) => e && e.data);
                      if (parsed && typeof parsed === 'object') return [{ data: parsed, submittedAt: '' }];
                    } catch { /* ignore */ }
                    return [];
                  })();
            const hasPendingEdits = pendingRequests.length > 0;
            const hasRejectedEdits = Boolean(space.lastEditRejectionNote);
            const isExpanded = expandedId === space.id;
            const isEditingSpace = editingSpaceId === space.id;

            return (
              <DsCard key={space.id} disableContentPadding>
                <Stack direction="row" alignItems="flex-start" justifyContent="space-between"
                  flexWrap="wrap" gap={1.5} sx={{ p: 2 }}>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                      {space.displayId && (
                        <Typography variant="caption" fontWeight={700}
                          sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'action.hover',
                                color: 'text.secondary', fontFamily: 'monospace', letterSpacing: 0.3 }}>
                          {space.displayId}
                        </Typography>
                      )}
                      <Typography variant="subtitle1" fontWeight={700}>{space.name}</Typography>
                      <StatusChip tone={meta.tone}
                        label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>{meta.icon} {meta.label}</Stack>} />
                      {isApproved && !space.isActive && (
                        <StatusChip tone="neutral" label="Inactive" />
                      )}
                      {hasPendingEdits && (
                        <StatusChip tone="info"
                          label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><AlertCircle size={10} /> Changes under review</Stack>} />
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
                      {space.addressLine}, {space.city}, {space.state}
                    </Typography>
                  </Box>

                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                    {!isEditingSpace ? (
                      <DsButton size="small" variant="text" tone="neutral"
                        onClick={() => setEditingSpaceId(space.id)}>
                        Edit
                      </DsButton>
                    ) : (
                      <DsButton size="small" variant="text" tone="neutral"
                        onClick={() => setEditingSpaceId(null)}>
                        Cancel Edit
                      </DsButton>
                    )}
                    {isApproved && (
                      <DsButton size="small" variant="text" tone="neutral"
                        disabled={toggleSpace.isPending}
                        onClick={() => toggleSpace.mutate({ id: space.id, isActive: !space.isActive })}>
                        {space.isActive ? 'Deactivate' : 'Activate'}
                      </DsButton>
                    )}
                    {!isApproved && (
                      <DsButton size="small" variant="text" tone="danger"
                        startIcon={<Trash2 size={13} />}
                        disabled={deleteSpace.isPending && deleteSpace.variables === space.id}
                        onClick={() => {
                          if (confirm(`Delete "${space.name}"? This cannot be undone.`)) {
                            deleteSpace.mutate(space.id);
                          }
                        }}>
                        {deleteSpace.isPending && deleteSpace.variables === space.id ? 'Deleting…' : 'Delete'}
                      </DsButton>
                    )}
                    <DsButton size="small" variant="text" tone="neutral"
                      startIcon={isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      onClick={() => setExpandedId(isExpanded ? null : space.id)}>
                      {isApproved ? `Slots (${space.slots.length})` : 'Details'}
                    </DsButton>
                  </Stack>
                </Stack>

                {space.approvalStatus === 'PENDING_REVIEW' && (
                  <InfoBanner tone="warning">
                    Awaiting admin review. Slot management will be available once approved.
                  </InfoBanner>
                )}
                {isRejected && space.approvalNote && (
                  <InfoBanner tone="danger">
                    <strong>Rejected: </strong>{space.approvalNote}
                    <strong style={{ marginLeft: 4 }}>Edit the details below and resubmit.</strong>
                  </InfoBanner>
                )}
                {hasRejectedEdits && isApproved && (
                  <RejectedEditsBanner
                    note={space.lastEditRejectionNote!}
                    rejectedAt={space.lastEditRejectedAt}
                    onDismiss={() => dismissEditRejection.mutate(space.id)}
                    dismissing={dismissEditRejection.isPending && dismissEditRejection.variables === space.id}
                  />
                )}
                {hasPendingEdits && isApproved && (
                  <PendingEditsBanner space={space} requests={pendingRequests} />
                )}

                {isEditingSpace && (
                  <Box sx={{ borderTop: 1, borderColor: 'divider', p: 2 }}>
                    <Typography variant="body2" fontWeight={500} sx={{ mb: 1.5 }}>
                      {isApproved
                        ? 'Edit Space, changes will go to admin for approval before going live'
                        : isRejected
                        ? 'Edit & Resubmit for Review'
                        : 'Update Submission'}
                    </Typography>
                    <SpaceForm
                      defaultValues={editDefaultsFor(space)}
                      onSubmit={(v) => updateSpace.mutate({ id: space.id, input: v })}
                      submitting={updateSpace.isPending}
                      submitLabel={
                        isApproved ? 'Submit Changes for Review' : 'Resubmit for Review'
                      }
                      onCancel={() => setEditingSpaceId(null)}
                    />
                  </Box>
                )}

                {isExpanded && (
                  <Box sx={{ borderTop: 1, borderColor: 'divider', p: 2 }}>
                    <Stack spacing={3}>
                      <Box>
                        <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1.5 }}>
                          <Box sx={{ color: 'primary.main', display: 'flex' }}><MapPin size={16} /></Box>
                          <Typography variant="subtitle2" fontWeight={700}>Space Details</Typography>
                        </Stack>
                        <Grid container spacing={2}>
                          <SpaceDetail label="Address" value={space.addressLine} colSpan={3} />
                          {space.landmark && <SpaceDetail label="Landmark" value={space.landmark} colSpan={3} />}
                          {space.area && <SpaceDetail label="Area" value={space.area} />}
                          <SpaceDetail label="City" value={space.city} />
                          {space.district && <SpaceDetail label="District" value={space.district} />}
                          <SpaceDetail label="State" value={space.state} />
                          <SpaceDetail label="Pincode" value={space.pincode} mono />
                          {space.latitude != null && space.longitude != null && (
                            <SpaceDetail
                              label="Location"
                              colSpan={3}
                              value={
                                <Typography component="a"
                                  href={`https://www.google.com/maps/search/?api=1&query=${space.latitude},${space.longitude}`}
                                  target="_blank" rel="noreferrer"
                                  variant="body2"
                                  sx={{
                                    display: 'inline-flex', alignItems: 'center', gap: 0.5,
                                    color: 'primary.main', textDecoration: 'underline',
                                  }}
                                >
                                  <ExternalLink size={13} />
                                  View on Google Maps
                                  <Typography component="span" variant="caption"
                                    sx={{ ml: 0.5, fontFamily: 'monospace', color: 'text.disabled' }}>
                                    ({Number(space.latitude).toFixed(6)}, {Number(space.longitude).toFixed(6)})
                                  </Typography>
                                </Typography>
                              }
                            />
                          )}
                          {space.description && <SpaceDetail label="Description" value={space.description} colSpan={3} />}
                        </Grid>
                      </Box>

                      <LocationImages locationId={space.id} images={space.images ?? []} />

                      <Box>
                        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
                          <Stack direction="row" alignItems="center" spacing={0.75}>
                            <Box sx={{ color: 'primary.main', display: 'flex' }}><Sparkles size={16} /></Box>
                            <Typography variant="subtitle2" fontWeight={700}>Amenities</Typography>
                          </Stack>
                          <DsButton size="small" variant="text" tone="neutral"
                            onClick={() => {
                              if (editingAmenitiesId === space.id) {
                                setEditingAmenitiesId(null);
                              } else {
                                setEditingAmenitiesId(space.id);
                                setAmenityDraft(new Set(space.amenities?.map((a) => a.amenity.id) ?? []));
                              }
                            }}
                          >
                            {editingAmenitiesId === space.id ? 'Cancel' : 'Edit Amenities'}
                          </DsButton>
                        </Stack>

                        {editingAmenitiesId === space.id ? (
                          <Stack spacing={1.5}>
                            {allAmenities.length === 0 ? (
                              <Typography variant="caption" color="text.disabled">
                                No amenities added by admin yet.
                              </Typography>
                            ) : (
                              <Grid container spacing={1}>
                                {allAmenities.map((a) => {
                                  const selected = amenityDraft.has(a.id);
                                  return (
                                    <Grid item xs={6} sm={4} key={a.id}>
                                      <Box component="button" type="button"
                                        onClick={() => {
                                          setAmenityDraft((prev) => {
                                            const next = new Set(prev);
                                            next.has(a.id) ? next.delete(a.id) : next.add(a.id);
                                            return next;
                                          });
                                        }}
                                        sx={{
                                          width: '100%', textAlign: 'left',
                                          p: 1.25, borderRadius: 1.5,
                                          border: '2px solid',
                                          borderColor: selected ? 'primary.main' : 'divider',
                                          bgcolor: selected ? 'primary.lighter' : 'background.paper',
                                          cursor: 'pointer', fontSize: '0.75rem',
                                          '&:hover': { borderColor: selected ? 'primary.main' : 'text.disabled' },
                                        }}
                                      >
                                        <AmenityIcon icon={a.icon} />
                                        <Typography variant="caption"
                                          sx={{
                                            display: 'block', mt: 0.5,
                                            fontWeight: 600,
                                            color: selected ? 'primary.dark' : 'text.primary',
                                          }}>
                                          {a.name}
                                        </Typography>
                                      </Box>
                                    </Grid>
                                  );
                                })}
                              </Grid>
                            )}
                            <Stack direction="row" spacing={1}>
                              <DsButton size="small" variant="solid" tone="primary"
                                disabled={updateAmenities.isPending}
                                onClick={() =>
                                  updateAmenities.mutate({ id: space.id, amenityIds: [...amenityDraft] })
                                }>
                                {updateAmenities.isPending ? 'Saving…' : 'Save Amenities'}
                              </DsButton>
                              <DsButton size="small" variant="outline" tone="neutral"
                                onClick={() => setEditingAmenitiesId(null)}>
                                Cancel
                              </DsButton>
                            </Stack>
                          </Stack>
                        ) : (
                          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                            {(space.amenities ?? []).length === 0 ? (
                              <Typography variant="caption" color="text.disabled">
                                No amenities selected yet.
                              </Typography>
                            ) : (
                              space.amenities.map(({ amenity: a }) => (
                                <StatusChip key={a.id} tone="primary"
                                  label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><AmenityIcon icon={a.icon} /> {a.name}</Stack>} />
                              ))
                            )}
                          </Stack>
                        )}
                      </Box>

                      {isApproved ? (
                        <Box>
                          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>Parking Slots</Typography>

                          {space.slots.length === 0 && (
                            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 1.5 }}>
                              No slots added yet. Add your first slot below.
                            </Typography>
                          )}

                          <Stack spacing={1}>
                            {space.slots.map((slot) => {
                              const isEditingSlot = editingSlotId === slot.id;
                              return (
                                <Box key={slot.id} sx={{ borderRadius: 1.5, border: 1, borderColor: 'divider' }}>
                                  {isEditingSlot ? (
                                    <SlotEditForm
                                      slot={slot}
                                      onSubmit={(v) => updateSlot.mutate({ slotId: slot.id, input: v })}
                                      submitting={updateSlot.isPending}
                                      onCancel={() => setEditingSlotId(null)}
                                    />
                                  ) : (
                                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 1.5, py: 1.25 }}>
                                      <Stack direction="row" alignItems="center" spacing={1.5}>
                                        {(() => {
                                          const vt = VEHICLE_TYPE_MAP[slot.vehicleType];
                                          const Icon = vt?.Icon ?? Car;
                                          return (
                                            <Box sx={{
                                              width: 36, height: 36, borderRadius: 1.5,
                                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                                              bgcolor: 'action.hover', color: 'text.secondary',
                                            }} title={vt?.label ?? slot.vehicleType}>
                                              <Icon size={18} />
                                            </Box>
                                          );
                                        })()}
                                        <Box>
                                          <Stack direction="row" alignItems="center" spacing={1}>
                                            <Typography variant="body2" fontWeight={500}>Slot {slot.code}</Typography>
                                            <Typography variant="caption" color="text.disabled">
                                              {VEHICLE_TYPE_MAP[slot.vehicleType]?.label ?? slot.vehicleType}
                                            </Typography>
                                            <StatusChip tone={slot.status === 'ACTIVE' ? 'success' : 'neutral'}
                                              label={slot.status === 'ACTIVE' ? 'Active' : 'Inactive'} />
                                          </Stack>
                                          <Typography variant="caption" color="text.disabled">
                                            ₹{slot.hourlyPrice}/hr
                                            {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && <> · ₹{slot.dailyPrice}/day</>}
                                            {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && <> · ₹{slot.monthlyPrice}/mo</>}
                                          </Typography>
                                        </Box>
                                      </Stack>
                                      <Stack direction="row" alignItems="center" spacing={1}>
                                        <DsButton size="small" variant="text" tone="neutral"
                                          startIcon={<CalendarCheck size={13} />}
                                          onClick={() => navigate(`/slots/${slot.id}/bookings`)}>
                                          Bookings
                                        </DsButton>
                                        <DsButton size="small" variant="text" tone="neutral"
                                          onClick={() => setEditingSlotId(slot.id)}>
                                          Edit
                                        </DsButton>
                                        <DsButton size="small" variant="text" tone="neutral"
                                          disabled={toggleSlot.isPending}
                                          onClick={() =>
                                            toggleSlot.mutate({
                                              slotId: slot.id,
                                              status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                                            })
                                          }>
                                          {slot.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                                        </DsButton>
                                      </Stack>
                                    </Stack>
                                  )}
                                </Box>
                              );
                            })}
                          </Stack>

                          <Divider sx={{ my: 2 }} />
                          <Typography variant="caption" fontWeight={500} color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                            Add New Slot
                          </Typography>
                          <NewSlotForm
                            onSubmit={(v) => addSlot.mutate({ id: space.id, input: v })}
                            submitting={addSlot.isPending}
                          />
                        </Box>
                      ) : (
                        <Box sx={{
                          borderRadius: 1.5, border: 1, borderColor: 'divider',
                          bgcolor: 'action.hover', px: 2, py: 1.5,
                        }}>
                          <Typography variant="caption" color="text.secondary">
                            Slot management is available once your space is approved by admin.
                          </Typography>
                        </Box>
                      )}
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

export const ParkingSpacesPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <ParkingSpacesPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
