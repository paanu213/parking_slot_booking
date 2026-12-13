import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft, ArrowRight, CheckCircle2, XCircle, Loader2,
  MapPin, Plus, Trash2, X, Bike, Car, Truck, Building2,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton,
  TextField, Select, FormRow, StatusChip,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { Dropzone, AmenityIcon } from '@ps/ui';

interface SpaceFormValues {
  name:        string;
  addressLine: string;
  landmark?:   string;
  area?:       string;
  district?:   string;
  city:        string;
  state:       string;
  pincode:     string;
  latitude:    number;
  longitude:   number;
  description?: string;
}

interface SlotDraft {
  uid:           string;
  vehicleType:   'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';
  code:          string;
  hourlyPrice:   number;
  dailyPrice?:   number | null;
  monthlyPrice?: number | null;
}

interface Amenity {
  id: string;
  name: string;
  icon: string;
  description?: string;
}

const VEHICLE_TYPES = [
  { value: 'TWO_WHEELER'  as const, label: '2-Wheeler',     Icon: Bike,  desc: 'Bike / Scooter' },
  { value: 'FOUR_WHEELER' as const, label: '4-Wheeler',     Icon: Car,   desc: 'Car / SUV'       },
  { value: 'HEAVY'        as const, label: 'Heavy Vehicle', Icon: Truck, desc: 'Truck / Lorry'   },
];

const parseGoogleMapsUrl = (url: string): { lat: number; lng: number } | null => {
  const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at) return { lat: parseFloat(at[1]), lng: parseFloat(at[2]) };
  const q = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (q) return { lat: parseFloat(q[1]), lng: parseFloat(q[2]) };
  const ll = url.match(/[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (ll) return { lat: parseFloat(ll[1]), lng: parseFloat(ll[2]) };
  return null;
};

const STEP_LABELS = ['Space Details', 'Add Slots', 'Amenities', 'Review & Create'];

const StepperBar = ({ current }: { current: number }) => (
  <Stack direction="row" alignItems="flex-start" sx={{ mb: 4 }}>
    {STEP_LABELS.map((label, i) => {
      const n = i + 1;
      const done = n < current;
      const active = n === current;
      return (
        <Box key={n} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Stack direction="row" alignItems="center" sx={{ width: '100%' }}>
            <Box sx={{
              height: 2, flex: 1,
              visibility: i === 0 ? 'hidden' : 'visible',
              bgcolor: done ? 'success.main' : 'divider',
            }} />
            <Box sx={{
              width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: '0.875rem',
              bgcolor: done ? 'success.main' : active ? 'primary.main' : 'action.hover',
              color: done || active ? 'white' : 'text.disabled',
            }}>
              {done ? <CheckCircle2 size={16} /> : n}
            </Box>
            <Box sx={{
              height: 2, flex: 1,
              visibility: i === STEP_LABELS.length - 1 ? 'hidden' : 'visible',
              bgcolor: done ? 'success.main' : 'divider',
            }} />
          </Stack>
          <Typography variant="caption" fontWeight={500}
            sx={{
              mt: 1, display: { xs: 'none', sm: 'block' }, textAlign: 'center',
              color: active ? 'primary.main' : done ? 'success.main' : 'text.disabled',
            }}
          >
            {label}
          </Typography>
        </Box>
      );
    })}
  </Stack>
);

const Step1 = ({
  defaultValues, vendorId, vendorName, requireVendorPick, onVendorChange,
  imagePreviews, onAddImages, onRemoveImage, onNext,
}: {
  defaultValues?: Partial<SpaceFormValues>;
  vendorId: string;
  vendorName: string;
  requireVendorPick: boolean;
  onVendorChange: (id: string, name: string) => void;
  imagePreviews: string[];
  onAddImages: (files: File[]) => void;
  onRemoveImage: (idx: number) => void;
  onNext: (v: SpaceFormValues) => void;
}) => {
  const { register, handleSubmit, setValue, watch } = useForm<SpaceFormValues>({ defaultValues });
  const pincode = watch('pincode');
  const lat = watch('latitude');
  const lng = watch('longitude');

  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [mapsUrl, setMapsUrl] = useState('');
  const [mapsError, setMapsError] = useState('');
  const [vendorErr, setVendorErr] = useState('');
  const lastPin = useRef('');

  const { data: vendorData } = useQuery({
    queryKey: ['admin-vendors-approved'],
    queryFn: async () => (await api.get('/admin/vendors', { params: { status: 'APPROVED' } })).data,
    enabled: requireVendorPick,
  });
  const approvedVendors: any[] = vendorData?.items ?? [];

  useEffect(() => {
    const p = (pincode ?? '').replace(/\D/g, '');
    if (p.length !== 6 || p === lastPin.current) return;
    lastPin.current = p;
    setPincodeState('loading');
    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (data?.state) {
          setValue('district', data.district ?? '', { shouldDirty: true });
          setValue('city', data.city ?? '', { shouldDirty: true });
          setValue('state', data.state, { shouldDirty: true });
          setPincodeState('found');
        } else {
          setPincodeState('error');
        }
      })
      .catch(() => setPincodeState('error'));
  }, [pincode, setValue]);

  const extractCoords = () => {
    setMapsError('');
    const coords = parseGoogleMapsUrl(mapsUrl.trim());
    if (!coords) {
      setMapsError('Could not find coordinates. Paste the full URL from the address bar (not a short link).');
      return;
    }
    setValue('latitude', coords.lat, { shouldDirty: true });
    setValue('longitude', coords.lng, { shouldDirty: true });
  };

  const handleNext = handleSubmit((v) => {
    if (requireVendorPick && !vendorId) {
      setVendorErr('Please select a vendor');
      return;
    }
    onNext({ ...v, latitude: Number(v.latitude), longitude: Number(v.longitude) });
  });

  return (
    <Box component="form" onSubmit={handleNext}>
      <Stack spacing={2.5}>
        {requireVendorPick ? (
          <FormRow label="Vendor" required error={vendorErr || undefined}
            hint={approvedVendors.length === 0 ? 'No approved vendors found.' : undefined}
          >
            <Select fullWidth
              value={vendorId} error={!!vendorErr}
              onChange={(val) => {
                const id = String(val);
                const sel = approvedVendors.find((v: any) => v.id === id);
                onVendorChange(id, sel?.businessName ?? '');
                setVendorErr('');
              }}
              options={[
                { value: '', label: 'Select a vendor' },
                ...approvedVendors.map((v: any) => ({ value: v.id, label: v.businessName })),
              ]}
            />
          </FormRow>
        ) : (
          <Stack direction="row" alignItems="center" spacing={1}
            sx={{ bgcolor: 'action.hover', px: 2, py: 1.25, borderRadius: 1.5 }}
          >
            <Building2 size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Box>
              <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.625rem', fontWeight: 500 }}>Vendor</Typography>
              <Typography variant="body2" fontWeight={700}>{vendorName}</Typography>
            </Box>
          </Stack>
        )}

        <FormRow label="Space / Location Name" required>
          <TextField fullWidth placeholder="e.g. Green Park Parking" required {...register('name')} />
        </FormRow>

        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={4}>
            <FormRow label="Pincode" required
              error={pincodeState === 'error' ? 'Pincode not found. Fill manually.' : undefined}
            >
              <Box sx={{ position: 'relative' }}>
                <TextField fullWidth placeholder="6-digit pincode"
                  inputProps={{ maxLength: 6 }} required {...register('pincode')}
                />
                {pincodeState === 'loading' && (
                  <Loader2 className="animate-spin" size={16}
                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                  />
                )}
                {pincodeState === 'found' && (
                  <CheckCircle2 size={16}
                    style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: '#10b981' }}
                  />
                )}
              </Box>
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormRow label={<>District <Typography component="span" variant="caption" color="text.disabled">(auto)</Typography></>}>
              <TextField fullWidth placeholder="District" {...register('district')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormRow label="State" required>
              <TextField fullWidth placeholder="Auto-filled" required {...register('state')} />
            </FormRow>
          </Grid>
        </Grid>

        <FormRow label={<>City / Town <Typography component="span" variant="caption" color="text.disabled">(auto from pincode, edit if needed)</Typography></>}
          required
        >
          <TextField fullWidth placeholder="City / town" required {...register('city')} />
        </FormRow>

        <FormRow label="Street Address" required>
          <TextField fullWidth placeholder="Building, street..." required {...register('addressLine')} />
        </FormRow>

        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}>
            <FormRow label="Area / Locality">
              <TextField fullWidth placeholder="e.g. Gachibowli" {...register('area')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Landmark">
              <TextField fullWidth placeholder="e.g. Near City Mall, opposite metro station" {...register('landmark')} />
            </FormRow>
          </Grid>
        </Grid>

        <Box>
          <Typography variant="body2" fontWeight={500}>Google Maps Location</Typography>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 1 }}>
            Open the location in Google Maps, copy the URL from the address bar, paste below.
          </Typography>
          <Stack direction="row" spacing={1}>
            <TextField fullWidth size="small"
              placeholder="https://www.google.com/maps/place/.../@lat,lng,..."
              value={mapsUrl}
              onChange={(e) => { setMapsUrl(e.target.value); setMapsError(''); }}
            />
            <DsButton variant="outline" tone="neutral" size="small"
              startIcon={<MapPin size={14} />}
              onClick={extractCoords}
              sx={{ flexShrink: 0 }}
            >
              Extract
            </DsButton>
          </Stack>
          {mapsError && (
            <Typography variant="caption" color="error.main" sx={{ mt: 0.5, display: 'block' }}>{mapsError}</Typography>
          )}
          <Grid container spacing={1} sx={{ mt: 1 }}>
            <Grid item xs={6}>
              <FormRow label="Latitude" required>
                <TextField fullWidth size="small" type="number"
                  inputProps={{ step: 'any' }}
                  placeholder="e.g. 17.3850" required {...register('latitude')}
                />
              </FormRow>
            </Grid>
            <Grid item xs={6}>
              <FormRow label="Longitude" required>
                <TextField fullWidth size="small" type="number"
                  inputProps={{ step: 'any' }}
                  placeholder="e.g. 78.4867" required {...register('longitude')}
                />
              </FormRow>
            </Grid>
          </Grid>
          {lat && lng && (
            <Typography variant="caption" color="success.main" display="block" sx={{ mt: 0.5 }}>
              ✓ Coordinates set: {Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}
            </Typography>
          )}
        </Box>

        <FormRow label="Description">
          <TextField fullWidth multiline rows={3}
            placeholder="Parking type, amenities, access instructions... (optional)"
            {...register('description')}
          />
        </FormRow>

        <Box>
          <Typography variant="body2" fontWeight={700}>Parking Space Photos</Typography>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 1.5 }}>
            Upload photos to help customers identify the space. Up to 10 images. (optional)
          </Typography>
          {imagePreviews.length > 0 && (
            <Box sx={{
              mb: 1.5, display: 'grid', gap: 1,
              gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)' },
            }}>
              {imagePreviews.map((url, i) => (
                <Box key={i}
                  sx={{
                    position: 'relative', aspectRatio: '1', overflow: 'hidden',
                    borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                    '&:hover .img-remove': { opacity: 1 },
                  }}
                >
                  <Box component="img" src={url} alt=""
                    sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <Box component="button" type="button"
                    className="img-remove"
                    onClick={() => onRemoveImage(i)}
                    sx={{
                      position: 'absolute', top: 6, right: 6,
                      bgcolor: 'rgba(0,0,0,0.6)', color: 'white',
                      border: 'none', borderRadius: '50%', p: 0.75,
                      cursor: 'pointer', opacity: 0,
                      transition: 'opacity 150ms, background-color 150ms',
                      '&:hover': { bgcolor: 'error.main' },
                    }}
                  >
                    <X size={12} />
                  </Box>
                </Box>
              ))}
            </Box>
          )}
          <Dropzone
            onFiles={onAddImages}
            hint={`JPEG, PNG or WebP, up to 5 MB each${imagePreviews.length > 0 ? `, ${imagePreviews.length} selected` : ''}`}
          />
        </Box>

        <DsButton type="submit" fullWidth endIcon={<ArrowRight size={14} />}>
          Next: Add Slots
        </DsButton>
      </Stack>
    </Box>
  );
};

const Step2 = ({
  slots, onAddSlot, onRemoveSlot, onBack, onNext,
}: {
  slots: SlotDraft[];
  onAddSlot: (s: SlotDraft) => void;
  onRemoveSlot: (uid: string) => void;
  onBack: () => void;
  onNext: () => void;
}) => {
  const [vehicleType, setVehicleType] = useState<SlotDraft['vehicleType']>('FOUR_WHEELER');
  const [code, setCode] = useState('');
  const [price, setPrice] = useState('');
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [err, setErr] = useState('');

  const addSlot = () => {
    const trimmedCode = code.trim().toUpperCase();
    if (!trimmedCode) { setErr('Slot code is required'); return; }
    if (!price || Number(price) <= 0) { setErr('Enter a valid hourly price (must be > 0)'); return; }
    if (daily   && Number(daily)   < 0) { setErr('Daily price cannot be negative'); return; }
    if (monthly && Number(monthly) < 0) { setErr('Monthly price cannot be negative'); return; }
    if (slots.some((s) => s.code === trimmedCode)) { setErr(`Slot "${trimmedCode}" already exists`); return; }
    onAddSlot({
      uid: Math.random().toString(36).slice(2),
      vehicleType,
      code: trimmedCode,
      hourlyPrice:  Number(price),
      dailyPrice:   daily   ? Number(daily)   : null,
      monthlyPrice: monthly ? Number(monthly) : null,
    });
    setCode(''); setPrice(''); setDaily(''); setMonthly(''); setErr('');
  };

  return (
    <Stack spacing={2.5}>
      <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', p: 2.5 }}>
        <Typography variant="body2" fontWeight={700} sx={{ mb: 2 }}>Add a Parking Slot</Typography>

        <FormRow label="Vehicle Type" required>
          <Grid container spacing={1}>
            {VEHICLE_TYPES.map((vt) => {
              const active = vehicleType === vt.value;
              return (
                <Grid item xs={4} key={vt.value}>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => setVehicleType(vt.value)}
                    sx={{
                      width: '100%', cursor: 'pointer', textAlign: 'center',
                      borderRadius: 1.5, p: 1.5,
                      border: '2px solid',
                      borderColor: active ? 'primary.main' : 'divider',
                      bgcolor: active ? 'primary.lighter' : 'background.paper',
                      transition: 'all 120ms',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                      <vt.Icon size={28} color={active ? 'var(--mui-palette-primary-main, #6366f1)' : '#94a3b8'} />
                    </Box>
                    <Typography variant="caption" fontWeight={700} display="block" sx={{ mt: 0.75, color: active ? 'primary.dark' : 'text.primary' }}>
                      {vt.label}
                    </Typography>
                    <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.625rem' }}>
                      {vt.desc}
                    </Typography>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </FormRow>

        <Grid container spacing={1.5} sx={{ mt: 1.5 }}>
          <Grid item xs={12} sm={3}>
            <FormRow label="Slot Code" required>
              <TextField fullWidth placeholder="e.g. A1, B2" value={code}
                onChange={(e) => { setCode(e.target.value); setErr(''); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSlot())}
              />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Hourly Rate (₹)" required>
              <TextField fullWidth type="number"
                inputProps={{ step: 'any', min: 1 }}
                placeholder="e.g. 30" value={price}
                onChange={(e) => { setPrice(e.target.value); setErr(''); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSlot())}
              />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Daily Rate (₹)">
              <TextField fullWidth type="number"
                inputProps={{ step: 'any', min: 0 }}
                placeholder="Optional" value={daily}
                onChange={(e) => { setDaily(e.target.value); setErr(''); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSlot())}
              />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Monthly Pass (₹)">
              <TextField fullWidth type="number"
                inputProps={{ step: 'any', min: 0 }}
                placeholder="Optional" value={monthly}
                onChange={(e) => { setMonthly(e.target.value); setErr(''); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSlot())}
              />
            </FormRow>
          </Grid>
        </Grid>
        <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
          Monthly Pass enables a 30-day subscription option for this slot. Leave blank for hourly-only.
        </Typography>

        {err && <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>{err}</Typography>}

        <DsButton fullWidth startIcon={<Plus size={14} />} onClick={addSlot} sx={{ mt: 1.5 }}>
          Add Slot
        </DsButton>
      </Box>

      {slots.length > 0 ? (
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.disabled" display="block"
            sx={{ mb: 1, textTransform: 'uppercase', letterSpacing: '0.04em' }}
          >
            {slots.length} slot{slots.length !== 1 ? 's' : ''} added
          </Typography>
          <Stack spacing={1}>
            {slots.map((s) => {
              const vt = VEHICLE_TYPES.find((v) => v.value === s.vehicleType)!;
              return (
                <Stack key={s.uid} direction="row" alignItems="center" spacing={1.5}
                  sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', px: 2, py: 1.25 }}
                >
                  <Box sx={{
                    width: 36, height: 36, borderRadius: 1, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: 'action.hover',
                  }}>
                    <vt.Icon size={20} />
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" fontWeight={700}>{s.code}</Typography>
                    <Typography variant="caption" color="text.disabled">
                      {vt.label} · ₹{s.hourlyPrice}/hr
                      {s.dailyPrice   != null && s.dailyPrice   > 0 && <> · ₹{s.dailyPrice}/day</>}
                      {s.monthlyPrice != null && s.monthlyPrice > 0 && <> · ₹{s.monthlyPrice}/mo</>}
                    </Typography>
                  </Box>
                  <DsButton variant="text" tone="neutral" size="small"
                    onClick={() => onRemoveSlot(s.uid)}
                    sx={{ minWidth: 0, p: 0.75, color: 'text.disabled', '&:hover': { color: 'error.main' } }}
                  >
                    <Trash2 size={14} />
                  </DsButton>
                </Stack>
              );
            })}
          </Stack>
        </Box>
      ) : (
        <Box sx={{
          borderRadius: 1.5, border: '2px dashed', borderColor: 'divider',
          px: 2, py: 5, textAlign: 'center',
        }}>
          <Typography variant="body2" fontWeight={500} color="text.disabled">No slots added yet</Typography>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
            Add at least one slot to proceed.
          </Typography>
        </Box>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />} onClick={onBack}>
          Back
        </DsButton>
        <DsButton
          sx={{ flex: 1 }}
          disabled={slots.length === 0}
          endIcon={<ArrowRight size={14} />}
          onClick={() => { if (slots.length === 0) { setErr('Add at least one slot to continue.'); return; } onNext(); }}
        >
          Next: Amenities
        </DsButton>
      </Stack>
    </Stack>
  );
};

const Step3 = ({
  selectedIds, onToggle, onBack, onNext,
}: {
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onBack: () => void;
  onNext: () => void;
}) => {
  const { data, isLoading, isError, refetch } = useQuery<{ items: Amenity[] }>({
    queryKey: ['admin-amenities'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
    staleTime: 60_000,
  });
  const amenities = data?.items ?? [];

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="body2" fontWeight={700}>What amenities does this space offer?</Typography>
        <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.25 }}>
          Select all that apply. Can be changed later.
        </Typography>
      </Box>

      {isLoading ? (
        <Grid container spacing={1}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Grid item xs={6} sm={4} key={i}>
              <Box sx={{ height: 80, borderRadius: 1.5, bgcolor: 'action.hover' }} />
            </Grid>
          ))}
        </Grid>
      ) : isError ? (
        <Box sx={{
          borderRadius: 1.5, border: '2px dashed', borderColor: 'error.light',
          px: 3, py: 5, textAlign: 'center',
        }}>
          <Typography variant="body2" fontWeight={500} color="error.main">Could not load amenities.</Typography>
          <DsButton variant="text" tone="primary" size="small" sx={{ mt: 1.5 }} onClick={() => refetch()}>
            Retry
          </DsButton>
        </Box>
      ) : amenities.length === 0 ? (
        <Box sx={{
          borderRadius: 1.5, border: '2px dashed', borderColor: 'divider',
          px: 3, py: 5, textAlign: 'center',
        }}>
          <Typography variant="body2" color="text.disabled">No amenities configured yet.</Typography>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
            You can add amenities from the Amenities page, then edit this space.
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={1}>
          {amenities.map((a) => {
            const selected = selectedIds.has(a.id);
            return (
              <Grid item xs={6} sm={4} key={a.id}>
                <Box
                  component="button"
                  type="button"
                  onClick={() => onToggle(a.id)}
                  sx={{
                    position: 'relative', width: '100%', textAlign: 'left',
                    cursor: 'pointer', borderRadius: 1.5, p: 1.5,
                    border: '2px solid',
                    borderColor: selected ? 'primary.main' : 'divider',
                    bgcolor: selected ? 'primary.lighter' : 'background.paper',
                    transition: 'all 120ms',
                  }}
                >
                  {selected && (
                    <Box sx={{
                      position: 'absolute', top: 8, right: 8,
                      width: 16, height: 16, borderRadius: '50%',
                      bgcolor: 'primary.main', color: 'white',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <CheckCircle2 size={12} />
                    </Box>
                  )}
                  <AmenityIcon icon={a.icon} className="h-6 w-6" />
                  <Typography variant="caption" fontWeight={700} display="block"
                    sx={{ mt: 1, color: selected ? 'primary.dark' : 'text.primary' }}
                  >
                    {a.name}
                  </Typography>
                  {a.description && (
                    <Typography variant="caption" color="text.disabled" display="block"
                      sx={{ fontSize: '0.625rem', lineHeight: 1.3, mt: 0.25 }}
                    >
                      {a.description}
                    </Typography>
                  )}
                </Box>
              </Grid>
            );
          })}
        </Grid>
      )}

      {selectedIds.size > 0 && (
        <Typography variant="caption" color="primary.main">
          ✓ {selectedIds.size} amenit{selectedIds.size === 1 ? 'y' : 'ies'} selected
        </Typography>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />} onClick={onBack}>
          Back
        </DsButton>
        <DsButton sx={{ flex: 1 }} endIcon={<ArrowRight size={14} />} onClick={onNext}>
          Preview & Create
        </DsButton>
      </Stack>
    </Stack>
  );
};

const DL = ({ label, value, span = 1 }: { label: string; value: React.ReactNode; span?: 1 | 2 }) => (
  <Grid item xs={span === 2 ? 12 : 6}>
    <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 0.25 }}>{label}</Typography>
    <Box>{value}</Box>
  </Grid>
);

const Step4 = ({
  spaceData, vendorName, imagePreviews, slots, selectedAmenityIds,
  submitting, error, onBack, onSubmit,
}: {
  spaceData: SpaceFormValues;
  vendorName: string;
  imagePreviews: string[];
  slots: SlotDraft[];
  selectedAmenityIds: Set<string>;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
}) => {
  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    queryKey: ['admin-amenities'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
    staleTime: 60_000,
  });
  const chosenAmenities = (amenityData?.items ?? []).filter((a) => selectedAmenityIds.has(a.id));

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" color="text.secondary">
        Review everything below. The space will be <strong>created and immediately published</strong>, no approval needed.
      </Typography>

      <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', p: 2 }}>
        <Typography variant="body2" fontWeight={700} sx={{ mb: 1.5 }}>Space Details</Typography>
        <Grid container spacing={2}>
          <DL label="Vendor" value={<Typography variant="body2" fontWeight={700}>{vendorName}</Typography>} />
          <DL label="Space Name" value={<Typography variant="body2" fontWeight={700}>{spaceData.name}</Typography>} />
          <DL label="Pincode" value={<Typography variant="body2">{spaceData.pincode}</Typography>} />
          <DL label="City, State" value={<Typography variant="body2">{spaceData.city}, {spaceData.state}</Typography>} />
          {spaceData.district && (
            <DL label="District" value={<Typography variant="body2">{spaceData.district}</Typography>} />
          )}
          <DL span={2} label="Street Address" value={<Typography variant="body2">{spaceData.addressLine}</Typography>} />
          {spaceData.area && <DL label="Area / Locality" value={<Typography variant="body2">{spaceData.area}</Typography>} />}
          {spaceData.landmark && (
            <DL span={2} label="Landmark" value={<Typography variant="body2">{spaceData.landmark}</Typography>} />
          )}
          <DL label="Latitude"
            value={<Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{Number(spaceData.latitude).toFixed(6)}</Typography>}
          />
          <DL label="Longitude"
            value={<Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{Number(spaceData.longitude).toFixed(6)}</Typography>}
          />
          {spaceData.description && (
            <DL span={2} label="Description"
              value={<Typography variant="body2" color="text.secondary">{spaceData.description}</Typography>}
            />
          )}
        </Grid>
      </Box>

      {imagePreviews.length > 0 && (
        <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', p: 2 }}>
          <Typography variant="body2" fontWeight={700} sx={{ mb: 1.5 }}>Photos ({imagePreviews.length})</Typography>
          <Box sx={{
            display: 'grid', gap: 1,
            gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)' },
          }}>
            {imagePreviews.map((url, i) => (
              <Box key={i}
                sx={{
                  aspectRatio: '1', overflow: 'hidden', borderRadius: 1,
                  border: '1px solid', borderColor: 'divider',
                }}
              >
                <Box component="img" src={url} alt=""
                  sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </Box>
            ))}
          </Box>
        </Box>
      )}

      <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', p: 2 }}>
        <Typography variant="body2" fontWeight={700} sx={{ mb: 1.5 }}>Slots ({slots.length})</Typography>
        <Box>
          {slots.map((s, i) => {
            const vt = VEHICLE_TYPES.find((v) => v.value === s.vehicleType)!;
            return (
              <Stack key={s.uid} direction="row" alignItems="center" spacing={1.5}
                sx={{
                  py: 1.25,
                  borderTop: i === 0 ? undefined : '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{
                  width: 32, height: 32, borderRadius: 1, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  bgcolor: 'action.hover',
                }}>
                  <vt.Icon size={16} />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body2" fontWeight={700}>{s.code}</Typography>
                  <Typography variant="caption" color="text.disabled">
                    {vt.label} · ₹{s.hourlyPrice}/hr
                    {s.dailyPrice   != null && s.dailyPrice   > 0 && <> · ₹{s.dailyPrice}/day</>}
                    {s.monthlyPrice != null && s.monthlyPrice > 0 && <> · ₹{s.monthlyPrice}/mo</>}
                  </Typography>
                </Box>
              </Stack>
            );
          })}
        </Box>
      </Box>

      {chosenAmenities.length > 0 && (
        <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'divider', p: 2 }}>
          <Typography variant="body2" fontWeight={700} sx={{ mb: 1.5 }}>Amenities ({chosenAmenities.length})</Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap">
            {chosenAmenities.map((a) => (
              <StatusChip key={a.id} tone="primary"
                label={
                  <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                    <AmenityIcon icon={a.icon} className="h-3 w-3" />
                    <span>{a.name}</span>
                  </Stack>
                }
              />
            ))}
          </Stack>
        </Box>
      )}

      {error && (
        <Stack direction="row" alignItems="center" spacing={1}
          sx={{
            borderRadius: 1, border: '1px solid', borderColor: 'error.light',
            bgcolor: 'error.lighter', color: 'error.dark', px: 2, py: 1.5,
          }}
        >
          <XCircle size={16} />
          <Typography variant="body2">{error}</Typography>
        </Stack>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral"
          startIcon={<ArrowLeft size={14} />} disabled={submitting} onClick={onBack}
        >
          Back
        </DsButton>
        <DsButton sx={{ flex: 1 }}
          disabled={submitting}
          startIcon={submitting
            ? <Loader2 size={14} className="animate-spin" />
            : <CheckCircle2 size={14} />}
          onClick={onSubmit}
        >
          {submitting ? 'Creating Space...' : 'Create Space'}
        </DsButton>
      </Stack>
    </Stack>
  );
};

const AddSpacePageBody = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();

  const [vendorId, setVendorId] = useState(searchParams.get('vendorId') ?? '');
  const [vendorName, setVendorName] = useState(searchParams.get('vendorName') ?? '');
  const requireVendorPick = !searchParams.get('vendorId');

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [spaceData, setSpaceData] = useState<SpaceFormValues | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [slots, setSlots] = useState<SlotDraft[]>([]);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewsRef = useRef<string[]>([]);
  previewsRef.current = imagePreviews;
  useEffect(() => () => { previewsRef.current.forEach((u) => URL.revokeObjectURL(u)); }, []);

  const addImages = (files: File[]) => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setImageFiles((prev) => [...prev, ...files]);
    setImagePreviews((prev) => [...prev, ...urls]);
  };

  const removeImage = (idx: number) => {
    URL.revokeObjectURL(imagePreviews[idx]);
    setImageFiles((prev) => prev.filter((_, i) => i !== idx));
    setImagePreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleAmenity = (id: string) => {
    setSelectedAmenityIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!spaceData || !vendorId) return;
    setSubmitting(true);
    setError(null);

    try {
      const { data: loc } = await api.post('/admin/locations', { ...spaceData, vendorId });
      const locationId: string = loc.id;

      if (imageFiles.length > 0) {
        const form = new FormData();
        imageFiles.forEach((f) => form.append('files', f));
        await api.post(`/admin/locations/${locationId}/images`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      for (const slot of slots) {
        await api.post(`/admin/locations/${locationId}/slots`, {
          code: slot.code,
          vehicleType: slot.vehicleType,
          hourlyPrice: slot.hourlyPrice,
          ...(slot.dailyPrice   && slot.dailyPrice   > 0 ? { dailyPrice:   slot.dailyPrice }   : {}),
          ...(slot.monthlyPrice && slot.monthlyPrice > 0 ? { monthlyPrice: slot.monthlyPrice } : {}),
        });
      }

      if (selectedAmenityIds.size > 0) {
        await api.put(`/admin/locations/${locationId}/amenities`, {
          amenityIds: [...selectedAmenityIds],
        });
      }

      qc.invalidateQueries({ queryKey: ['admin-spaces'] });
      navigate('/spaces', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Creation failed. Please check your details and try again.');
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (step > 1) setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
    else navigate(-1);
  };

  return (
    <Box sx={{ mx: 'auto', maxWidth: 672, p: 3 }}>
      <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ mb: 3 }}>
        <DsButton variant="text" tone="neutral" size="small"
          startIcon={<ArrowLeft size={14} />}
          onClick={goBack} sx={{ mt: 0.5, ml: -1 }}
        >
          {step > 1 ? 'Back' : 'Cancel'}
        </DsButton>
        <Box>
          <Typography variant="h3" fontWeight={700}>Add Parking Space</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Complete all 4 steps. The space will be published immediately.
          </Typography>
        </Box>
      </Stack>

      <StepperBar current={step} />

      <DsCard>
        {step === 1 && (
          <Step1
            defaultValues={spaceData ?? undefined}
            vendorId={vendorId}
            vendorName={vendorName}
            requireVendorPick={requireVendorPick}
            onVendorChange={(id, name) => { setVendorId(id); setVendorName(name); }}
            imagePreviews={imagePreviews}
            onAddImages={addImages}
            onRemoveImage={removeImage}
            onNext={(v) => { setSpaceData(v); setStep(2); }}
          />
        )}

        {step === 2 && (
          <Step2
            slots={slots}
            onAddSlot={(s) => setSlots((prev) => [...prev, s])}
            onRemoveSlot={(uid) => setSlots((prev) => prev.filter((s) => s.uid !== uid))}
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <Step3
            selectedIds={selectedAmenityIds}
            onToggle={toggleAmenity}
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
          />
        )}

        {step === 4 && spaceData && (
          <Step4
            spaceData={spaceData}
            vendorName={vendorName}
            imagePreviews={imagePreviews}
            slots={slots}
            selectedAmenityIds={selectedAmenityIds}
            submitting={submitting}
            error={error}
            onBack={() => setStep(3)}
            onSubmit={handleSubmit}
          />
        )}
      </DsCard>
    </Box>
  );
};

export const AddSpacePage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AddSpacePageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
