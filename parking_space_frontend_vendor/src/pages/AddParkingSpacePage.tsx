import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import {
  ArrowLeft, ArrowRight, CheckCircle2, XCircle, Loader2, MapPin,
  Plus, Trash2, X, Bike, Car, Truck,
} from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, FormRow, TextField, Select,
  Stack, Box, Typography, Grid, Skeleton,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { Dropzone, AmenityIcon } from '@ps/ui';
import { type SpaceFormValues } from '@/features/SpaceForm';

const VEHICLE_TYPES = [
  { value: 'TWO_WHEELER',  label: '2-Wheeler',      Icon: Bike,  desc: 'Bike / Scooter' },
  { value: 'FOUR_WHEELER', label: '4-Wheeler',      Icon: Car,   desc: 'Car / SUV' },
  { value: 'HEAVY',        label: 'Heavy Vehicle',  Icon: Truck, desc: 'Truck / Lorry' },
] as const;
type VehicleType = (typeof VEHICLE_TYPES)[number]['value'];

interface SlotDraft {
  uid: string;
  vehicleType: VehicleType;
  code: string;
  hourlyPrice: number;
  dailyPrice?: number | null;
  monthlyPrice?: number | null;
}

interface Amenity {
  id: string;
  name: string;
  icon: string;
  description?: string;
}

const STEP_LABELS = ['Space Details', 'Add Slots', 'Amenities', 'Review & Submit'];

const StepperBar = ({ current }: { current: number }) => (
  <Stack direction="row" alignItems="flex-start" sx={{ mb: 4 }}>
    {STEP_LABELS.map((label, i) => {
      const n = i + 1;
      const done = n < current;
      const active = n === current;
      return (
        <Stack key={n} alignItems="center" sx={{ flex: 1 }}>
          <Stack direction="row" alignItems="center" sx={{ width: '100%' }}>
            <Box sx={{
              height: 2, flex: 1,
              bgcolor: done ? 'success.main' : 'divider',
              visibility: i === 0 ? 'hidden' : 'visible',
            }} />
            <Box sx={{
              flexShrink: 0, width: 36, height: 36,
              borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, fontWeight: 700,
              bgcolor: done ? 'success.main' : active ? 'primary.main' : 'action.hover',
              color: done || active ? 'white' : 'text.disabled',
              boxShadow: active ? 4 : 0,
            }}>
              {done ? <CheckCircle2 size={16} /> : n}
            </Box>
            <Box sx={{
              height: 2, flex: 1,
              bgcolor: done ? 'success.main' : 'divider',
              visibility: i === STEP_LABELS.length - 1 ? 'hidden' : 'visible',
            }} />
          </Stack>
          <Typography variant="caption" fontWeight={500}
            sx={{
              mt: 1, display: { xs: 'none', sm: 'block' },
              color: active ? 'primary.main' : done ? 'success.main' : 'text.disabled',
            }}>
            {label}
          </Typography>
        </Stack>
      );
    })}
  </Stack>
);

const parseGoogleMapsUrl = (url: string): { lat: number; lng: number } | null => {
  const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at) return { lat: parseFloat(at[1]), lng: parseFloat(at[2]) };
  const q = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (q) return { lat: parseFloat(q[1]), lng: parseFloat(q[2]) };
  const ll = url.match(/[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (ll) return { lat: parseFloat(ll[1]), lng: parseFloat(ll[2]) };
  return null;
};

const Step1 = ({
  defaultValues, imagePreviews, onAddImages, onRemoveImage, onNext,
}: {
  defaultValues?: Partial<SpaceFormValues>;
  imagePreviews: string[];
  onAddImages: (files: File[]) => void;
  onRemoveImage: (idx: number) => void;
  onNext: (v: SpaceFormValues) => void;
}) => {
  const { register, handleSubmit, setValue, watch, control } = useForm<SpaceFormValues>({ defaultValues });
  const pincode = watch('pincode');
  const lat = watch('latitude');
  const lng = watch('longitude');

  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [areas, setAreas] = useState<string[]>([]);
  const [mapsUrl, setMapsUrl] = useState('');
  const [mapsError, setMapsError] = useState('');
  const lastPin = useRef('');

  useEffect(() => {
    const p = (pincode ?? '').replace(/\D/g, '');
    if (p.length !== 6 || p === lastPin.current) return;
    lastPin.current = p;
    setPincodeState('loading');
    setAreas([]);
    setValue('area', '', { shouldDirty: true });

    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (!data?.state) throw new Error('not found');
        setValue('district', data.district ?? '', { shouldDirty: true });
        setValue('city',     data.city ?? '',     { shouldDirty: true });
        setValue('state',    data.state, { shouldDirty: true });
        const places = Array.isArray(data.places) ? data.places : [];
        setAreas(places.length ? places.map((p: any) => p.name) : [data.area].filter(Boolean));
        setPincodeState('found');
      })
      .catch(() => {
        fetch(`https://api.zippopotam.us/in/${p}`)
          .then((r) => { if (!r.ok) throw new Error('not found'); return r.json(); })
          .then((data) => {
            if (data.places?.length > 0) {
              const place = data.places[0];
              setValue('city',  place['place name'], { shouldDirty: true });
              setValue('state', place['state'],      { shouldDirty: true });
              setAreas([place['place name']]);
              setPincodeState('found');
            } else setPincodeState('error');
          })
          .catch(() => setPincodeState('error'));
      });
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

  return (
    <Box component="form"
      onSubmit={handleSubmit((v) => onNext({ ...v, latitude: Number(v.latitude), longitude: Number(v.longitude) }))}>
      <Stack spacing={2.5}>
        <FormRow label="Space / Business Name" required>
          <TextField fullWidth size="small" placeholder="e.g. Green Park Parking" required {...register('name')} />
        </FormRow>

        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <FormRow label="Pincode" required
              hint={pincodeState === 'error' ? 'Pincode not found, please fill city & state below manually.' : undefined}
            >
              <TextField fullWidth size="small" placeholder="6-digit pincode" required
                inputProps={{ maxLength: 6 }}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      {pincodeState === 'loading' && <Loader2 size={14} className="animate-spin" />}
                      {pincodeState === 'found' && <CheckCircle2 size={14} color="var(--mui-palette-success-main, #10b981)" />}
                    </InputAdornment>
                  ),
                }}
                {...register('pincode')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormRow label="District" hint="Auto">
              <TextField fullWidth size="small" placeholder="Enter district" {...register('district')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormRow label="State" required={pincodeState !== 'found'}>
              <TextField fullWidth size="small" placeholder="Enter state" required {...register('state')} />
            </FormRow>
          </Grid>
        </Grid>

        <FormRow label="City / Town" required hint="Auto from pincode, edit if needed">
          <TextField fullWidth size="small" placeholder="City / town" required {...register('city')} />
        </FormRow>

        {areas.length > 0 && (
          <FormRow label="Area" required
            hint={`${areas.length} area${areas.length !== 1 ? 's' : ''} found for this pincode`}
          >
            <Controller control={control} name="area" rules={{ required: true }}
              render={({ field }) => (
                <Select fullWidth size="small"
                  value={field.value ?? ''}
                  onChange={(v) => field.onChange(v)}
                  placeholder="Select the area your space belongs to…"
                  options={areas.map((name) => ({ value: name, label: name }))}
                />
              )} />
          </FormRow>
        )}

        <FormRow label="Street Address" required>
          <TextField fullWidth size="small" placeholder="Building, street…" required {...register('addressLine')} />
        </FormRow>

        <FormRow label="Landmark">
          <TextField fullWidth size="small" placeholder="e.g. Near City Mall, opposite metro station" {...register('landmark')} />
        </FormRow>

        <Box>
          <FormRow label="Google Maps Location"
            hint="Open your location on Google Maps, copy the URL from the address bar and paste it below."
          >
            <Stack direction="row" spacing={1}>
              <TextField fullWidth size="small"
                placeholder="https://www.google.com/maps/place/.../@lat,lng,..."
                value={mapsUrl}
                onChange={(e) => { setMapsUrl(e.target.value); setMapsError(''); }} />
              <DsButton variant="outline" tone="neutral" startIcon={<MapPin size={14} />} onClick={extractCoords}>
                Extract
              </DsButton>
            </Stack>
          </FormRow>
          {mapsError && <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 0.5 }}>{mapsError}</Typography>}
          <Grid container spacing={1} sx={{ mt: 1 }}>
            <Grid item xs={6}>
              <FormRow label="Latitude" required>
                <TextField fullWidth size="small" type="number" inputProps={{ step: 'any' }}
                  placeholder="e.g. 17.3850" required {...register('latitude')} />
              </FormRow>
            </Grid>
            <Grid item xs={6}>
              <FormRow label="Longitude" required>
                <TextField fullWidth size="small" type="number" inputProps={{ step: 'any' }}
                  placeholder="e.g. 78.4867" required {...register('longitude')} />
              </FormRow>
            </Grid>
          </Grid>
          {lat && lng && (
            <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5 }}>
              Coordinates set: {Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}
            </Typography>
          )}
        </Box>

        <FormRow label="Description">
          <TextField fullWidth size="small" multiline minRows={3}
            placeholder="Parking type, amenities, access instructions for drivers… (optional)"
            {...register('description')} />
        </FormRow>

        <Box>
          <Typography variant="subtitle2" fontWeight={700}>Parking Space Photos</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 1.5 }}>
            Help customers identify your space with photos. Up to 10 images. (optional)
          </Typography>
          {imagePreviews.length > 0 && (
            <Box sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)' },
              gap: 1, mb: 1.5,
            }}>
              {imagePreviews.map((url, i) => (
                <Box key={i} sx={{
                  position: 'relative', aspectRatio: '1 / 1',
                  overflow: 'hidden', borderRadius: 1.5,
                  border: 1, borderColor: 'divider',
                  '&:hover .remove-btn': { opacity: 1 },
                }}>
                  <Box component="img" src={url} alt=""
                    sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <Box component="button" type="button"
                    className="remove-btn"
                    onClick={() => onRemoveImage(i)}
                    aria-label="Remove photo"
                    sx={{
                      position: 'absolute', top: 6, right: 6,
                      width: 24, height: 24, borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      bgcolor: 'rgba(0,0,0,0.6)', color: 'white', border: 'none',
                      cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s',
                      '&:hover': { bgcolor: 'error.main' },
                    }}
                  >
                    <X size={12} />
                  </Box>
                </Box>
              ))}
            </Box>
          )}
          <Dropzone onFiles={onAddImages}
            hint={`JPEG, PNG or WebP, up to 5 MB each${imagePreviews.length > 0 ? ` · ${imagePreviews.length} selected` : ''}`} />
        </Box>

        <DsButton fullWidth type="submit" variant="solid" tone="primary"
          endIcon={<ArrowRight size={14} />}>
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
  const [vehicleType, setVehicleType] = useState<VehicleType>('FOUR_WHEELER');
  const [code, setCode] = useState('');
  const [price, setPrice] = useState('');
  const [daily, setDaily] = useState('');
  const [monthly, setMonthly] = useState('');
  const [err, setErr] = useState('');

  const addSlot = () => {
    const trimmedCode = code.trim().toUpperCase();
    if (!trimmedCode) return setErr('Slot code is required');
    if (!price || Number(price) <= 0) return setErr('Enter a valid hourly price (must be > 0)');
    if (daily   && Number(daily)   < 0) return setErr('Daily price cannot be negative');
    if (monthly && Number(monthly) < 0) return setErr('Monthly price cannot be negative');
    if (slots.some((s) => s.code === trimmedCode)) return setErr(`Slot "${trimmedCode}" already exists`);
    onAddSlot({
      uid: Math.random().toString(36).slice(2),
      vehicleType, code: trimmedCode,
      hourlyPrice:  Number(price),
      dailyPrice:   daily   ? Number(daily)   : null,
      monthlyPrice: monthly ? Number(monthly) : null,
    });
    setCode(''); setPrice(''); setDaily(''); setMonthly(''); setErr('');
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); addSlot(); }
  };

  return (
    <Stack spacing={2.5}>
      <Box sx={{ p: 2.5, borderRadius: 2, border: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>Add a Parking Slot</Typography>

        <FormRow label="Vehicle Type" required>
          <Grid container spacing={1}>
            {VEHICLE_TYPES.map((vt) => {
              const active = vehicleType === vt.value;
              return (
                <Grid item xs={4} key={vt.value}>
                  <Box component="button" type="button" onClick={() => setVehicleType(vt.value)}
                    sx={{
                      width: '100%', textAlign: 'center',
                      p: 1.5, borderRadius: 1.5,
                      border: '2px solid',
                      borderColor: active ? 'primary.main' : 'divider',
                      bgcolor: active ? 'primary.lighter' : 'background.paper',
                      cursor: 'pointer',
                      '&:hover': { borderColor: active ? 'primary.main' : 'text.disabled' },
                    }}>
                    <Box sx={{ display: 'flex', justifyContent: 'center', color: active ? 'primary.main' : 'text.disabled' }}>
                      <vt.Icon size={26} />
                    </Box>
                    <Typography variant="caption" fontWeight={700}
                      sx={{ mt: 0.75, display: 'block', color: active ? 'primary.dark' : 'text.primary' }}>
                      {vt.label}
                    </Typography>
                    <Typography sx={{ fontSize: 10, color: 'text.disabled' }}>{vt.desc}</Typography>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </FormRow>

        <Grid container spacing={1.5} sx={{ mt: 1 }}>
          <Grid item xs={12} sm={3}>
            <FormRow label="Slot Code" required>
              <TextField fullWidth size="small" placeholder="e.g. A1, B2"
                value={code}
                onChange={(e) => { setCode(e.target.value); setErr(''); }}
                onKeyDown={handleKey} />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Hourly Rate (₹)" required>
              <TextField fullWidth size="small" type="number"
                inputProps={{ step: 'any', min: 1 }} placeholder="e.g. 30"
                value={price}
                onChange={(e) => { setPrice(e.target.value); setErr(''); }}
                onKeyDown={handleKey} />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Daily Rate (₹)">
              <TextField fullWidth size="small" type="number"
                inputProps={{ step: 'any', min: 0 }} placeholder="Optional"
                value={daily}
                onChange={(e) => { setDaily(e.target.value); setErr(''); }}
                onKeyDown={handleKey} />
            </FormRow>
          </Grid>
          <Grid item xs={4} sm={3}>
            <FormRow label="Monthly Pass (₹)">
              <TextField fullWidth size="small" type="number"
                inputProps={{ step: 'any', min: 0 }} placeholder="Optional"
                value={monthly}
                onChange={(e) => { setMonthly(e.target.value); setErr(''); }}
                onKeyDown={handleKey} />
            </FormRow>
          </Grid>
        </Grid>

        <Typography sx={{ fontSize: 10, color: 'text.disabled', mt: 1.5 }}>
          Hourly is required. Add Daily for full-day tariffs and Monthly for 30-day subscription passes. Both are optional.
        </Typography>

        {err && <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 1 }}>{err}</Typography>}

        <DsButton fullWidth variant="solid" tone="primary" startIcon={<Plus size={14} />}
          onClick={addSlot} sx={{ mt: 2 }}>
          Add Slot
        </DsButton>
      </Box>

      {slots.length > 0 ? (
        <Box>
          <Typography variant="caption" fontWeight={700}
            sx={{ display: 'block', mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'text.disabled' }}>
            {slots.length} slot{slots.length !== 1 ? 's' : ''} added
          </Typography>
          <Stack spacing={1}>
            {slots.map((s) => {
              const vt = VEHICLE_TYPES.find((v) => v.value === s.vehicleType)!;
              return (
                <Stack key={s.uid} direction="row" alignItems="center" spacing={1.5}
                  sx={{ px: 2, py: 1.5, borderRadius: 2, border: 1, borderColor: 'divider' }}>
                  <Box sx={{
                    width: 36, height: 36, flexShrink: 0, borderRadius: 1.5,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: 'action.hover', color: 'text.secondary',
                  }}>
                    <vt.Icon size={18} />
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" fontWeight={700}>{s.code}</Typography>
                    <Typography variant="caption" color="text.disabled">
                      {vt.label} · ₹{s.hourlyPrice}/hr
                      {s.dailyPrice   != null && s.dailyPrice   > 0 && <> · ₹{s.dailyPrice}/day</>}
                      {s.monthlyPrice != null && s.monthlyPrice > 0 && <> · ₹{s.monthlyPrice}/mo</>}
                    </Typography>
                  </Box>
                  <Box component="button" type="button" onClick={() => onRemoveSlot(s.uid)}
                    aria-label={`Remove slot ${s.code}`}
                    sx={{
                      flexShrink: 0, bgcolor: 'transparent', border: 'none',
                      color: 'text.disabled', cursor: 'pointer',
                      '&:hover': { color: 'error.main' },
                    }}>
                    <Trash2 size={16} />
                  </Box>
                </Stack>
              );
            })}
          </Stack>
        </Box>
      ) : (
        <Box sx={{
          px: 2, py: 5, textAlign: 'center',
          borderRadius: 2, border: '2px dashed', borderColor: 'divider',
        }}>
          <Typography variant="body2" fontWeight={500} color="text.disabled">No slots added yet</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
            Add at least one slot to proceed.
          </Typography>
        </Box>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />} onClick={onBack}>
          Back
        </DsButton>
        <DsButton fullWidth variant="solid" tone="primary"
          endIcon={<ArrowRight size={14} />}
          disabled={slots.length === 0}
          onClick={() => {
            if (slots.length === 0) { setErr('Add at least one slot to continue.'); return; }
            onNext();
          }}>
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
    queryKey: ['amenities'],
    queryFn: async () => (await api.get('/vendor/amenities')).data,
    staleTime: 60_000, retry: 2,
  });
  const amenities = data?.items ?? [];

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="subtitle2" fontWeight={700}>What amenities does your space offer?</Typography>
        <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.25 }}>
          Select all that apply. You can change these later.
        </Typography>
      </Box>

      {isLoading ? (
        <Grid container spacing={1}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Grid item xs={6} sm={4} key={i}>
              <Skeleton variant="rectangular" height={80} sx={{ borderRadius: 1.5 }} />
            </Grid>
          ))}
        </Grid>
      ) : isError ? (
        <Box sx={{
          px: 3, py: 5, textAlign: 'center',
          borderRadius: 2, border: '2px dashed', borderColor: 'error.light',
        }}>
          <Typography variant="body2" fontWeight={500} color="error.main">Could not load amenities.</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
            Check that the server is running, then try again.
          </Typography>
          <DsButton variant="text" tone="primary" size="small" onClick={() => refetch()} sx={{ mt: 1.5 }}>
            Retry
          </DsButton>
        </Box>
      ) : amenities.length === 0 ? (
        <Box sx={{
          px: 3, py: 5, textAlign: 'center',
          borderRadius: 2, border: '2px dashed', borderColor: 'divider',
        }}>
          <Typography variant="body2" color="text.disabled">No amenities have been added by the admin yet.</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
            You can skip this step and add amenities later.
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={1}>
          {amenities.map((a) => {
            const selected = selectedIds.has(a.id);
            return (
              <Grid item xs={6} sm={4} key={a.id}>
                <Box component="button" type="button" onClick={() => onToggle(a.id)}
                  sx={{
                    position: 'relative', width: '100%', textAlign: 'left',
                    p: 1.5, borderRadius: 1.5,
                    border: '2px solid',
                    borderColor: selected ? 'primary.main' : 'divider',
                    bgcolor: selected ? 'primary.lighter' : 'background.paper',
                    cursor: 'pointer',
                    '&:hover': { borderColor: selected ? 'primary.main' : 'text.disabled' },
                  }}
                >
                  {selected && (
                    <Box sx={{
                      position: 'absolute', top: 8, right: 8,
                      width: 16, height: 16, borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      bgcolor: 'primary.main', color: 'white',
                    }}>
                      <CheckCircle2 size={12} />
                    </Box>
                  )}
                  <AmenityIcon icon={a.icon} className="h-6 w-6" />
                  <Typography variant="caption" fontWeight={700}
                    sx={{ display: 'block', mt: 1, color: selected ? 'primary.dark' : 'text.primary' }}>
                    {a.name}
                  </Typography>
                  {a.description && (
                    <Typography sx={{ fontSize: 10, lineHeight: 1.3, color: 'text.disabled', mt: 0.25 }}>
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
          {selectedIds.size} amenit{selectedIds.size === 1 ? 'y' : 'ies'} selected
        </Typography>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />} onClick={onBack}>Back</DsButton>
        <DsButton fullWidth variant="solid" tone="primary" endIcon={<ArrowRight size={14} />} onClick={onNext}>
          Preview & Submit
        </DsButton>
      </Stack>
    </Stack>
  );
};

const PreviewField = ({ label, value, colSpan = 1 }: { label: string; value?: React.ReactNode; colSpan?: 1 | 2 }) => (
  <Grid item xs={colSpan === 2 ? 12 : 6}>
    <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.25 }}>{label}</Typography>
    <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{value}</Typography>
  </Grid>
);

const Step4 = ({
  spaceData, imagePreviews, slots, selectedAmenityIds, submitting, error, onBack, onSubmit,
}: {
  spaceData: SpaceFormValues;
  imagePreviews: string[];
  slots: SlotDraft[];
  selectedAmenityIds: Set<string>;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
}) => {
  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    queryKey: ['amenities'],
    queryFn: async () => (await api.get('/vendor/amenities')).data,
    staleTime: 60_000,
  });
  const allAmenities = amenityData?.items ?? [];
  const chosenAmenities = allAmenities.filter((a) => selectedAmenityIds.has(a.id));

  return (
    <Stack spacing={2.5}>
      <Typography variant="body2" color="text.secondary">
        Review your submission before sending it to admin for approval.
      </Typography>

      <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>Space Details</Typography>
        <Grid container spacing={2}>
          <PreviewField colSpan={2} label="Name" value={<Typography variant="body2" fontWeight={700}>{spaceData.name}</Typography>} />
          <PreviewField label="Pincode" value={spaceData.pincode} />
          <PreviewField label="City, State" value={`${spaceData.city}, ${spaceData.state}`} />
          {spaceData.district && <PreviewField label="District" value={spaceData.district} />}
          {spaceData.area && <PreviewField label="Area" value={spaceData.area} />}
          <PreviewField colSpan={2} label="Street Address" value={spaceData.addressLine} />
          {spaceData.landmark && <PreviewField colSpan={2} label="Landmark" value={spaceData.landmark} />}
          <PreviewField label="Latitude" value={<Typography sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{Number(spaceData.latitude).toFixed(6)}</Typography>} />
          <PreviewField label="Longitude" value={<Typography sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{Number(spaceData.longitude).toFixed(6)}</Typography>} />
          {spaceData.description && (
            <PreviewField colSpan={2} label="Description"
              value={<Typography variant="body2" color="text.secondary">{spaceData.description}</Typography>} />
          )}
        </Grid>
      </Box>

      {imagePreviews.length > 0 && (
        <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
            Photos ({imagePreviews.length})
          </Typography>
          <Box sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)' },
            gap: 1,
          }}>
            {imagePreviews.map((url, i) => (
              <Box key={i} sx={{
                aspectRatio: '1 / 1', overflow: 'hidden', borderRadius: 1.5,
                border: 1, borderColor: 'divider',
              }}>
                <Box component="img" src={url} alt=""
                  sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </Box>
            ))}
          </Box>
        </Box>
      )}

      <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>Slots ({slots.length})</Typography>
        <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />}>
          {slots.map((s) => {
            const vt = VEHICLE_TYPES.find((v) => v.value === s.vehicleType)!;
            return (
              <Stack key={s.uid} direction="row" alignItems="center" spacing={1.5} sx={{ py: 1.25, '&:first-of-type': { pt: 0 }, '&:last-of-type': { pb: 0 } }}>
                <Box sx={{
                  width: 32, height: 32, flexShrink: 0, borderRadius: 1.5,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  bgcolor: 'action.hover', color: 'text.secondary',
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
        </Stack>
      </Box>

      {chosenAmenities.length > 0 && (
        <Box sx={{ p: 2, borderRadius: 2, border: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
            Amenities ({chosenAmenities.length})
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {chosenAmenities.map((a) => (
              <StatusChip key={a.id} tone="primary"
                label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><AmenityIcon icon={a.icon} className="h-3 w-3" /> {a.name}</Stack>} />
            ))}
          </Stack>
        </Box>
      )}

      {error && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{
          px: 2, py: 1.5, borderRadius: 1.5,
          border: 1, borderColor: 'error.light', bgcolor: 'error.lighter',
        }}>
          <XCircle size={16} color="var(--mui-palette-error-main, #ef4444)" />
          <Typography variant="body2" color="error.dark">{error}</Typography>
        </Stack>
      )}

      <Stack direction="row" spacing={1.5}>
        <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />}
          onClick={onBack} disabled={submitting}>
          Back
        </DsButton>
        <DsButton fullWidth variant="solid" tone="primary"
          startIcon={submitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
          onClick={onSubmit} disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit for Review'}
        </DsButton>
      </Stack>
    </Stack>
  );
};

const AddParkingSpacePageBody = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();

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
  useEffect(() => () => {
    previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
  }, []);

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
    if (!spaceData) return;
    setSubmitting(true);
    setError(null);

    try {
      const { data: loc } = await api.post('/vendor/locations', spaceData);
      const locationId: string = loc.id;

      if (imageFiles.length > 0) {
        const form = new FormData();
        imageFiles.forEach((f) => form.append('files', f));
        await api.post(`/vendor/locations/${locationId}/images`, form, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      for (const slot of slots) {
        await api.post(`/vendor/locations/${locationId}/slots`, {
          code: slot.code,
          vehicleType: slot.vehicleType,
          hourlyPrice: slot.hourlyPrice,
          dailyPrice:  slot.dailyPrice   && slot.dailyPrice   > 0 ? slot.dailyPrice   : 0,
          ...(slot.monthlyPrice && slot.monthlyPrice > 0 ? { monthlyPrice: slot.monthlyPrice } : {}),
        });
      }

      if (selectedAmenityIds.size > 0) {
        await api.put(`/vendor/locations/${locationId}/amenities`, {
          amenityIds: [...selectedAmenityIds],
        });
      }

      qc.invalidateQueries({ queryKey: ['vendor-spaces'] });
      navigate('/spaces', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Submission failed. Please check your details and try again.');
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (step > 1) setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
    else navigate('/spaces');
  };

  return (
    <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
      <PageHeader
        title="Add Parking Space"
        subtitle="Complete all 4 steps to submit your space for admin approval."
        actions={
          <DsButton variant="text" tone="neutral" startIcon={<ArrowLeft size={14} />} onClick={goBack}>
            {step > 1 ? 'Back' : 'Cancel'}
          </DsButton>
        }
      />

      <StepperBar current={step} />

      <DsCard>
        {step === 1 && (
          <Step1
            defaultValues={spaceData ?? undefined}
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

export const AddParkingSpacePage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AddParkingSpacePageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
