import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Building2, MapPin, Layers, CalendarCheck, IndianRupee,
  Percent, CheckCircle2, XCircle, Clock, Pencil, Hash, Navigation, Sparkles,
  User, Phone, Mail, Store, Image as ImageIcon, ExternalLink,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton, StatCard, StatusChip,
  TextField, Select, FormRow,
  Stack, Box, Typography, Grid, Skeleton,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { PendingChanges } from '@/components/PendingChanges';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : '-';

const fmtINR = (n?: number | null) => `₹${Number(n ?? 0).toLocaleString('en-IN')}`;

const approvalTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'APPROVED') return 'success';
  if (s === 'PENDING_REVIEW') return 'warning';
  if (s === 'REJECTED') return 'danger';
  return 'neutral';
};

const bookingTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED' || s === 'FAILED') return 'danger';
  return 'neutral';
};

const VT_LABELS: Record<string, string> = { TWO_WHEELER: '2-Wheeler', FOUR_WHEELER: '4-Wheeler', HEAVY: 'Heavy' };

const DetailRow = ({
  icon, label, value, mono, multi,
}: {
  icon: React.ReactNode;
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  multi?: boolean;
}) => {
  if (value == null || value === '') return null;
  return (
    <Stack direction="row" alignItems={multi ? 'flex-start' : 'center'} spacing={1}>
      <Stack direction="row" alignItems="center" spacing={0.75}
        sx={{ width: 128, flexShrink: 0, color: 'text.disabled' }}
      >
        {icon}
        <Typography variant="caption">{label}</Typography>
      </Stack>
      <Box sx={{ minWidth: 0, flex: 1, wordBreak: 'break-word' }}>
        {typeof value === 'string' ? (
          <Typography variant="body2" color="text.primary" sx={mono ? { fontFamily: 'monospace', fontSize: '0.75rem' } : undefined}>
            {value}
          </Typography>
        ) : value}
      </Box>
    </Stack>
  );
};

const SlotManageRow = ({ slot, spaceId }: { slot: any; spaceId: string }) => {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['space-details', spaceId] });
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState(slot.code);
  const [vehicleType, setVehicleType] = useState(slot.vehicleType === 'CAR' ? 'FOUR_WHEELER' : slot.vehicleType);
  const [hourly, setHourly] = useState(String(slot.hourlyPrice));
  const [monthly, setMonthly] = useState(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/slots/${slot.id}`, {
      code: code.trim(), vehicleType,
      hourlyPrice: Number(hourly),
      monthlyPrice: monthly.trim() === '' ? null : Number(monthly),
    }),
    onSuccess: () => { invalidate(); setEditing(false); },
  });
  const toggle = useMutation({
    mutationFn: () => api.patch(`/admin/slots/${slot.id}/status`, { status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: invalidate,
  });

  return (
    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between"
        spacing={1} flexWrap="wrap" sx={{ px: 1.5, py: 1 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="span" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{slot.code}</Typography>
          <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 1 }}>
            {VT_LABELS[slot.vehicleType] ?? slot.vehicleType} · {fmtINR(Number(slot.hourlyPrice))}/hr
            {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && <> · {fmtINR(Number(slot.monthlyPrice))}/mo</>}
          </Typography>
        </Box>
        <Stack direction="row" alignItems="center" spacing={1}>
          <StatusChip tone={slot.status === 'ACTIVE' ? 'success' : 'neutral'} label={slot.status} />
          <DsButton variant="text" tone="neutral" size="small"
            onClick={() => toggle.mutate()} disabled={toggle.isPending}
          >
            {slot.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          </DsButton>
          <DsButton variant="text" tone="neutral" size="small"
            startIcon={<Pencil size={12} />}
            onClick={() => setEditing((e) => !e)}
          >
            Edit
          </DsButton>
        </Stack>
      </Stack>
      {editing && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', p: 1.5 }}>
          <Grid container spacing={1}>
            <Grid item xs={12} sm={3}>
              <TextField size="small" fullWidth label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <Select
                size="small" fullWidth label="Vehicle Type" value={vehicleType}
                onChange={(v) => setVehicleType(String(v))}
                options={[
                  { value: 'TWO_WHEELER', label: '2-Wheeler' },
                  { value: 'FOUR_WHEELER', label: '4-Wheeler' },
                  { value: 'HEAVY', label: 'Heavy' },
                ]}
              />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField size="small" fullWidth type="number" label="Hourly ₹" value={hourly} onChange={(e) => setHourly(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField size="small" fullWidth type="number" label="Monthly ₹ (optional)" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
            </Grid>
          </Grid>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <DsButton size="small"
              disabled={save.isPending || !code.trim() || hourly.trim() === ''}
              onClick={() => save.mutate()}
            >
              {save.isPending ? 'Saving...' : 'Save'}
            </DsButton>
            <DsButton variant="text" tone="neutral" size="small" onClick={() => setEditing(false)}>
              Cancel
            </DsButton>
          </Stack>
        </Box>
      )}
    </Box>
  );
};

const SpaceDetailsPageBody = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['space-details', id],
    queryFn: async () => (await api.get(`/admin/spaces/${id}/details`)).data,
    enabled: Boolean(id),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['space-details', id] });
    qc.invalidateQueries({ queryKey: ['admin-spaces'] });
  };
  const approve = useMutation({
    mutationFn: () => api.post(`/admin/spaces/${id}/approve`),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: () => api.post(`/admin/spaces/${id}/reject`, { note: rejectNote || undefined }),
    onSuccess: () => { invalidate(); setRejecting(false); setRejectNote(''); },
  });

  const [rejectingEdits, setRejectingEdits] = useState(false);
  const [editNote, setEditNote] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const approveChanges = useMutation({
    mutationFn: () => api.post(`/admin/spaces/${id}/approve`),
    onSuccess: () => { invalidate(); setFlash('Vendor changes approved and applied to the live space.'); },
  });
  const rejectEdits = useMutation({
    mutationFn: () => api.post(`/admin/spaces/${id}/reject-edits`, { note: editNote || undefined }),
    onSuccess: () => { invalidate(); setRejectingEdits(false); setEditNote(''); setFlash('Vendor changes rejected, the space keeps its current values.'); },
  });

  const [newSlot, setNewSlot] = useState({ code: '', vehicleType: 'FOUR_WHEELER', hourlyPrice: '', monthlyPrice: '' });
  const addSlot = useMutation({
    mutationFn: () => {
      const mp = newSlot.monthlyPrice.trim();
      return api.post(`/admin/locations/${id}/slots`, {
        code: newSlot.code.trim(),
        vehicleType: newSlot.vehicleType,
        hourlyPrice: Number(newSlot.hourlyPrice),
        ...(mp !== '' && Number(mp) > 0 ? { monthlyPrice: Number(mp) } : {}),
      });
    },
    onSuccess: () => {
      invalidate();
      setNewSlot({ code: '', vehicleType: 'FOUR_WHEELER', hourlyPrice: '', monthlyPrice: '' });
    },
  });

  if (isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rectangular" width={192} height={32} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={160} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={240} />
      </Box>
    );
  }

  if (error || !data?.space) {
    return (
      <Box sx={{ p: 3 }}>
        <DsButton
          variant="text" tone="neutral" size="small"
          startIcon={<ArrowLeft size={14} />}
          onClick={() => navigate('/spaces')}
          sx={{ mb: 2, ml: -1 }}
        >
          Back to Spaces
        </DsButton>
        <DsCard sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="error.main">Space not found.</Typography>
        </DsCard>
      </Box>
    );
  }

  const s: any = data.space;
  const stats = data.stats ?? {};
  const bookings: any[] = data.bookings ?? [];
  const vendor: any = s.vendor ?? {};
  const slots: any[] = s.slots ?? [];
  const amenities: any[] = s.amenities ?? [];
  const images: any[] = s.images ?? [];

  return (
    <Box sx={{ p: 3 }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/spaces')}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back to Spaces
      </DsButton>

      <Stack
        direction="row" alignItems="flex-start" justifyContent="space-between"
        spacing={2} flexWrap="wrap" sx={{ mb: 2.5 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
            <Typography variant="h3" fontWeight={700}>{s.name}</Typography>
            <StatusChip tone={approvalTone(s.approvalStatus)}
              label={s.approvalStatus === 'PENDING_REVIEW' ? 'Under Review' : s.approvalStatus} />
            <StatusChip tone={s.isActive ? 'success' : 'neutral'} label={s.isActive ? 'Active' : 'Inactive'} />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Added {fmtDate(s.createdAt)} · Space ID <Box component="span" sx={{ fontFamily: 'monospace' }}>{s.id}</Box>
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap">
          {s.approvalStatus === 'PENDING_REVIEW' && (
            <>
              <DsButton tone="primary" size="small"
                startIcon={<CheckCircle2 size={14} />}
                onClick={() => approve.mutate()} disabled={approve.isPending}
              >
                {approve.isPending ? 'Approving...' : 'Approve'}
              </DsButton>
              <DsButton variant="outline" tone="danger" size="small"
                startIcon={<XCircle size={14} />}
                onClick={() => setRejecting((v) => !v)}
              >
                Reject
              </DsButton>
            </>
          )}
          <DsButton variant="text" tone="neutral" size="small"
            startIcon={<Pencil size={14} />}
            onClick={() => navigate(`/spaces/${s.id}/edit`)}
          >
            Edit Space
          </DsButton>
        </Stack>
      </Stack>

      {rejecting && (
        <DsCard sx={{ mb: 2.5, borderColor: 'error.light', bgcolor: 'error.lighter' }}>
          <FormRow label="Reason for rejection (shown to the vendor)">
            <TextField
              fullWidth multiline rows={2}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="e.g. Images unclear, address mismatch..."
            />
          </FormRow>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
            <DsButton tone="danger" size="small"
              onClick={() => reject.mutate()} disabled={reject.isPending}
            >
              {reject.isPending ? 'Rejecting...' : 'Confirm Reject'}
            </DsButton>
            <DsButton variant="text" tone="neutral" size="small"
              onClick={() => { setRejecting(false); setRejectNote(''); }}
            >
              Cancel
            </DsButton>
          </Stack>
        </DsCard>
      )}

      {flash && (
        <DsCard sx={{ mb: 2.5, borderColor: 'success.light', bgcolor: 'success.lighter' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <CheckCircle2 size={16} />
              <Typography variant="body2" color="success.dark">{flash}</Typography>
            </Stack>
            <DsButton variant="text" tone="neutral" size="small" onClick={() => setFlash(null)}>
              Dismiss
            </DsButton>
          </Stack>
        </DsCard>
      )}

      {s.pendingData && (
        <DsCard sx={{ mb: 2.5 }} disableContentPadding>
          <PendingChanges space={s} requestedBy={s.vendor?.businessName ?? s.vendor?.user?.fullName} />
          <Box sx={{ borderTop: '1px solid', borderColor: 'divider', p: 2 }}>
            {rejectingEdits ? (
              <Stack spacing={1}>
                <FormRow label="Reason for rejecting these changes (optional, shown to the vendor)">
                  <TextField
                    fullWidth multiline rows={2}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="e.g. Area mismatch, name not permitted..."
                  />
                </FormRow>
                <Stack direction="row" spacing={1} flexWrap="wrap">
                  <DsButton tone="danger" size="small"
                    onClick={() => rejectEdits.mutate()} disabled={rejectEdits.isPending}
                  >
                    {rejectEdits.isPending ? 'Rejecting...' : 'Confirm Reject Changes'}
                  </DsButton>
                  <DsButton variant="text" tone="neutral" size="small"
                    onClick={() => { setRejectingEdits(false); setEditNote(''); }}
                  >
                    Cancel
                  </DsButton>
                </Stack>
              </Stack>
            ) : (
              <Stack direction="row" spacing={1} flexWrap="wrap">
                <DsButton size="small"
                  startIcon={<CheckCircle2 size={14} />}
                  onClick={() => approveChanges.mutate()} disabled={approveChanges.isPending}
                >
                  {approveChanges.isPending ? 'Approving...' : 'Approve Changes'}
                </DsButton>
                <DsButton variant="outline" tone="danger" size="small"
                  startIcon={<XCircle size={14} />}
                  onClick={() => setRejectingEdits(true)}
                >
                  Reject Changes
                </DsButton>
              </Stack>
            )}
          </Box>
        </DsCard>
      )}

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Slots" value={stats.slots ?? slots.length}
            icon={<Layers size={16} />} iconTone="primary" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Confirmed Bookings" value={stats.bookingsConfirmed ?? 0}
            caption={`${stats.bookingsTotal ?? 0} total`}
            icon={<CalendarCheck size={16} />} iconTone="secondary" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Revenue" value={fmtINR(stats.revenue)}
            icon={<IndianRupee size={16} />} iconTone="warning" />
        </Grid>
        <Grid item xs={6} lg={3} sx={{ display: 'flex' }}>
          <StatCard label="Commission Owed" value={fmtINR(stats.commissionTotal)}
            caption={`${fmtINR(stats.commissionPending)} pending`}
            icon={<Percent size={16} />} iconTone="warning" />
        </Grid>
      </Grid>

      <DsCard
        sx={{ mb: 2.5, bgcolor: 'warning.lighter', borderColor: 'warning.light' }}
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <Percent size={16} color="var(--mui-palette-warning-dark, #b45309)" />
            <Typography variant="subtitle2" fontWeight={700}>Commission on this Space</Typography>
          </Stack>
        }
      >
        <Grid container spacing={2} alignItems="stretch">
          <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
            <StatCard label="Total Commission" value={fmtINR(stats.commissionTotal)}
              icon={<Percent size={16} />} iconTone="warning" />
          </Grid>
          <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
            <StatCard label="Received" value={fmtINR(stats.commissionPaid)}
              icon={<CheckCircle2 size={16} />} iconTone="secondary" />
          </Grid>
          <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
            <StatCard label="Pending Collection" value={fmtINR(stats.commissionPending)}
              icon={<Clock size={16} />} iconTone="error" />
          </Grid>
        </Grid>
      </DsCard>

      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={12} lg={6} sx={{ display: 'flex' }}>
          <DsCard title="Space Details" sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
            <Stack spacing={1}>
              <DetailRow icon={<Building2 size={13} />} label="Name" value={s.name} />
              <DetailRow icon={<MapPin size={13} />} label="Address" value={s.addressLine} multi />
              <DetailRow icon={<Navigation size={13} />} label="Landmark" value={s.landmark} multi />
              <DetailRow icon={<MapPin size={13} />} label="Area" value={s.area} />
              <DetailRow icon={<MapPin size={13} />} label="City" value={s.city} />
              <DetailRow icon={<MapPin size={13} />} label="District" value={s.district} />
              <DetailRow icon={<MapPin size={13} />} label="State" value={s.state} />
              <DetailRow icon={<Hash size={13} />} label="Pincode" value={s.pincode} mono />
              <DetailRow icon={<Navigation size={13} />} label="Location"
                value={s.latitude != null && s.longitude != null ? (
                  <Box component="a"
                    href={`https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`}
                    target="_blank" rel="noreferrer"
                    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: 'primary.main', textDecoration: 'underline' }}
                  >
                    <ExternalLink size={13} />
                    View on Google Maps
                    <Typography component="span" variant="caption" color="text.disabled"
                      sx={{ ml: 0.5, fontFamily: 'monospace' }}
                    >
                      ({Number(s.latitude).toFixed(6)}, {Number(s.longitude).toFixed(6)})
                    </Typography>
                  </Box>
                ) : null}
              />
              <DetailRow icon={<Building2 size={13} />} label="Description" value={s.description} multi />
              {amenities.length > 0 && (
                <DetailRow icon={<Sparkles size={13} />} label="Amenities"
                  value={
                    <Stack direction="row" spacing={0.75} flexWrap="wrap">
                      {amenities.map((a) => (
                        <StatusChip key={a.amenity?.id ?? a.amenityId}
                          tone="neutral"
                          label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                            {a.amenity?.icon}
                            <span>{a.amenity?.name}</span>
                          </Stack>}
                        />
                      ))}
                    </Stack>
                  }
                />
              )}
            </Stack>
          </DsCard>
        </Grid>

        <Grid item xs={12} lg={6} sx={{ display: 'flex' }}>
          <DsCard
            title="Vendor"
            action={vendor.id ? (
              <DsButton variant="text" tone="primary" size="small"
                startIcon={<Store size={12} />}
                onClick={() => navigate(`/vendors/${vendor.id}`)}
              >
                View vendor
              </DsButton>
            ) : undefined}
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
          >
            <Stack spacing={1}>
              <DetailRow icon={<Building2 size={13} />} label="Business" value={vendor.businessName} />
              <DetailRow icon={<User size={13} />} label="Owner" value={vendor.user?.fullName} />
              <DetailRow icon={<Mail size={13} />} label="Email" value={vendor.user?.email} />
              <DetailRow icon={<Phone size={13} />} label="Phone" value={vendor.contactPhone ?? vendor.user?.phone} />
              <DetailRow icon={<MapPin size={13} />} label="Vendor address" value={vendor.address} multi />
              <DetailRow icon={<CheckCircle2 size={13} />} label="Vendor status" value={vendor.status} />
            </Stack>
          </DsCard>
        </Grid>
      </Grid>

      <DsCard
        sx={{ mb: 2.5 }}
        disableContentPadding
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <ImageIcon size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Typography variant="subtitle2" fontWeight={700}>
              Photos <Typography component="span" color="text.disabled">({images.length})</Typography>
            </Typography>
          </Stack>
        }
      >
        {images.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="caption" color="text.disabled">No photos uploaded for this space.</Typography>
          </Box>
        ) : (
          <Box sx={{ p: 2, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' } }}>
            {images.map((img) => (
              <Box key={img.id} component="a" href={img.url} target="_blank" rel="noreferrer"
                sx={{
                  position: 'relative', aspectRatio: '16/9', overflow: 'hidden',
                  borderRadius: 1, border: '1px solid', borderColor: 'divider',
                }}
              >
                <Box component="img" src={img.url} alt="" loading="lazy"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 200ms',
                    '&:hover': { transform: 'scale(1.05)' } }}
                />
              </Box>
            ))}
          </Box>
        )}
      </DsCard>

      <DsCard
        sx={{ mb: 2.5 }}
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            Slots <Typography component="span" color="text.disabled">({slots.length})</Typography>
          </Typography>
        }
      >
        {slots.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="caption" color="text.disabled">No slots on this space yet.</Typography>
          </Box>
        ) : (
          <Stack spacing={1} sx={{ p: 2 }}>
            {slots.map((sl) => (
              <SlotManageRow key={sl.id} slot={sl} spaceId={String(id)} />
            ))}
          </Stack>
        )}

        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', p: 2 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
            Add New Slot
          </Typography>
          <Grid container spacing={1}>
            <Grid item xs={12} sm={6} md={2.4}>
              <TextField size="small" fullWidth placeholder="Code (A1)" value={newSlot.code}
                onChange={(e) => setNewSlot((s) => ({ ...s, code: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <Select
                size="small" fullWidth value={newSlot.vehicleType}
                onChange={(v) => setNewSlot((s) => ({ ...s, vehicleType: String(v) }))}
                options={[
                  { value: 'TWO_WHEELER', label: '2-Wheeler' },
                  { value: 'FOUR_WHEELER', label: '4-Wheeler' },
                  { value: 'HEAVY', label: 'Heavy' },
                ]}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <TextField size="small" fullWidth type="number" placeholder="Hourly ₹"
                value={newSlot.hourlyPrice}
                onChange={(e) => setNewSlot((s) => ({ ...s, hourlyPrice: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <TextField size="small" fullWidth type="number" placeholder="Monthly ₹ (optional)"
                value={newSlot.monthlyPrice}
                onChange={(e) => setNewSlot((s) => ({ ...s, monthlyPrice: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} md={2.4}>
              <DsButton size="small" fullWidth
                disabled={addSlot.isPending || !newSlot.code.trim() || newSlot.hourlyPrice.trim() === ''}
                onClick={() => addSlot.mutate()}
              >
                {addSlot.isPending ? 'Adding...' : '+ Add Slot'}
              </DsButton>
            </Grid>
          </Grid>
          {addSlot.isError && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 0.5 }}>
              Could not add slot. Check the code isn't a duplicate.
            </Typography>
          )}
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
            Added directly, no separate approval. Monthly = 30-day pass; leave blank to disable monthly bookings.
          </Typography>
        </Box>
      </DsCard>

      <DsCard
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            Booking History <Typography component="span" color="text.disabled">({bookings.length} most recent)</Typography>
          </Typography>
        }
      >
        {bookings.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="caption" color="text.disabled">No bookings on this space yet.</Typography>
          </Box>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <Box component="thead" sx={{ bgcolor: 'action.hover' }}>
                <tr>
                  {['Reference', 'Booked On', 'Customer', 'Slot', 'Period', 'Amount', 'Commission', 'Status'].map((h) => (
                    <Box key={h} component="th" sx={{ p: 1.25, textAlign: 'left', fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary' }}>
                      {h}
                    </Box>
                  ))}
                </tr>
              </Box>
              <Box component="tbody">
                {bookings.map((b) => (
                  <Box component="tr" key={b.id} sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
                    <Box component="td" sx={{ p: 1.25, fontFamily: 'monospace', fontSize: '0.75rem' }}>{b.reference}</Box>
                    <Box component="td" sx={{ p: 1.25, whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'text.secondary' }}>
                      {fmtDateTime(b.createdAt)}
                    </Box>
                    <Box component="td" sx={{ p: 1.25 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {b.user?.fullName ?? b.guestName ?? 'Walk-in Guest'}
                      </Typography>
                      {(b.user?.phone ?? b.guestPhone) && (
                        <Typography variant="caption" color="text.disabled">{b.user?.phone ?? b.guestPhone}</Typography>
                      )}
                    </Box>
                    <Box component="td" sx={{ p: 1.25 }}>{b.slot?.code}</Box>
                    <Box component="td" sx={{ p: 1.25, fontSize: '0.75rem', color: 'text.secondary' }}>
                      {fmtDateTime(b.startAt)}<br />→ {fmtDateTime(b.endAt)}
                    </Box>
                    <Box component="td" sx={{ p: 1.25, fontWeight: 700 }}>{fmtINR(Number(b.totalAmount))}</Box>
                    <Box component="td" sx={{ p: 1.25 }}>{fmtINR(Number(b.commissionAmount))}</Box>
                    <Box component="td" sx={{ p: 1.25 }}>
                      <StatusChip tone={bookingTone(b.status)} label={b.status} />
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        )}
      </DsCard>
    </Box>
  );
};

export default function SpaceDetailsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <SpaceDetailsPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
