import { useState, useEffect, useRef } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { CheckCircle2, Loader2, MapPin } from 'lucide-react';
import {
  Button as DsButton, FormRow, TextField, Select,
  Stack, Box, Grid, Typography,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';

export interface SpaceFormValues {
  name: string;
  addressLine: string;
  landmark?: string;
  district?: string;
  city: string;
  state: string;
  pincode: string;
  area: string;
  latitude: number;
  longitude: number;
  description?: string;
}

const parseGoogleMapsUrl = (url: string): { lat: number; lng: number } | null => {
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
  const qMatch = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) return { lat: parseFloat(qMatch[1]), lng: parseFloat(qMatch[2]) };
  const llMatch = url.match(/[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (llMatch) return { lat: parseFloat(llMatch[1]), lng: parseFloat(llMatch[2]) };
  return null;
};

export const SpaceForm = ({
  defaultValues,
  onSubmit,
  submitting,
  submitLabel,
  onCancel,
}: {
  defaultValues?: Partial<SpaceFormValues>;
  onSubmit: (v: SpaceFormValues) => void;
  submitting: boolean;
  submitLabel: string;
  onCancel?: () => void;
}) => {
  const { register, handleSubmit, reset, setValue, watch, getValues, control } = useForm<SpaceFormValues>({
    defaultValues,
  });

  const pincode = watch('pincode');
  const lat = watch('latitude');
  const lng = watch('longitude');

  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [areas, setAreas] = useState<string[]>(defaultValues?.area ? [defaultValues.area] : []);
  const [mapsUrl, setMapsUrl] = useState('');
  const [mapsError, setMapsError] = useState('');
  const pincodeRef = useRef('');

  useEffect(() => {
    const p = (pincode ?? '').replace(/\D/g, '');
    if (p.length !== 6 || p === pincodeRef.current) return;
    const isInitial = pincodeRef.current === '';
    pincodeRef.current = p;
    setPincodeState('loading');
    if (!isInitial) {
      setAreas([]);
      setValue('area', '', { shouldDirty: true });
    }

    const withCurrent = (list: string[]) => {
      const current = (getValues('area') ?? '').trim();
      return current && !list.includes(current) ? [current, ...list] : list;
    };

    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (!data?.state) throw new Error('not found');
        if (!isInitial) {
          setValue('district', data.district ?? '', { shouldDirty: true });
          setValue('city',     data.city ?? '',     { shouldDirty: true });
          setValue('state',    data.state, { shouldDirty: true });
        }
        const places = Array.isArray(data.places) ? data.places : [];
        setAreas(withCurrent(places.length ? places.map((p: any) => p.name) : [data.area].filter(Boolean)));
        setPincodeState('found');
      })
      .catch(() => {
        fetch(`https://api.zippopotam.us/in/${p}`)
          .then((r) => { if (!r.ok) throw new Error('not found'); return r.json(); })
          .then((data) => {
            if (data.places?.length > 0) {
              const place = data.places[0];
              if (!isInitial) {
                setValue('city',  place['place name'], { shouldDirty: true });
                setValue('state', place['state'],      { shouldDirty: true });
              }
              setAreas(withCurrent([place['place name']]));
              setPincodeState('found');
            } else {
              setPincodeState('error');
            }
          })
          .catch(() => setPincodeState('error'));
      });
  }, [pincode, setValue, getValues]);

  const handleExtractCoords = () => {
    setMapsError('');
    const coords = parseGoogleMapsUrl(mapsUrl.trim());
    if (!coords) {
      setMapsError('Could not find coordinates. Paste the full URL from the address bar (not a short link).');
      return;
    }
    setValue('latitude',  coords.lat, { shouldDirty: true });
    setValue('longitude', coords.lng, { shouldDirty: true });
  };

  return (
    <Box component="form"
      onSubmit={handleSubmit((v) => {
        // Null → undefined for optional text fields so zod's .optional() accepts them.
        // Nullable DB columns (description, landmark, district, area) can come
        // through as null from the API and would otherwise fail "expected string".
        const nullToUndef = (x: unknown) => (x === null ? undefined : x);
        const clean: SpaceFormValues = {
          ...v,
          description: nullToUndef(v.description) as string | undefined,
          landmark:    nullToUndef(v.landmark)    as string | undefined,
          district:    nullToUndef(v.district)    as string | undefined,
          area:        (nullToUndef(v.area) as string | undefined) ?? '',
          latitude:  Number(v.latitude),
          longitude: Number(v.longitude),
        };
        onSubmit(clean);
        if (!defaultValues) { reset(); setPincodeState('idle'); setAreas([]); setMapsUrl(''); }
      })}
    >
      <Stack spacing={2.5}>
        <FormRow label="Space / Business Name" required>
          <TextField fullWidth size="small" placeholder="e.g. Green Park Parking" required {...register('name')} />
        </FormRow>

        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <FormRow label="Pincode" required
              hint={pincodeState === 'error'
                ? 'Pincode not found, please fill city & state below manually.'
                : undefined}
            >
              <TextField fullWidth size="small" placeholder="6-digit pincode"
                inputProps={{ maxLength: 6 }}
                required
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      {pincodeState === 'loading' && <Loader2 size={14} className="animate-spin" />}
                      {pincodeState === 'found' && <CheckCircle2 size={14} color="var(--mui-palette-success-main, #10b981)" />}
                    </InputAdornment>
                  ),
                }}
                {...register('pincode')}
              />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormRow label="District" hint="Auto from pincode">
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
            <Controller
              control={control}
              name="area"
              rules={{ required: true }}
              render={({ field }) => (
                <Select
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={(v) => field.onChange(v)}
                  placeholder="Select the area your space belongs to…"
                  options={areas.map((name) => ({ value: name, label: name }))}
                />
              )}
            />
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
                onChange={(e) => { setMapsUrl(e.target.value); setMapsError(''); }}
              />
              <DsButton variant="outline" tone="neutral"
                startIcon={<MapPin size={14} />}
                onClick={handleExtractCoords}
              >
                Extract
              </DsButton>
            </Stack>
          </FormRow>
          {mapsError && (
            <Typography variant="caption" color="error.main" sx={{ display: 'block', mt: 0.5 }}>{mapsError}</Typography>
          )}
          <Grid container spacing={1} sx={{ mt: 1 }}>
            <Grid item xs={6}>
              <FormRow label="Latitude" required>
                <TextField fullWidth size="small" type="number"
                  inputProps={{ step: 'any' }}
                  placeholder="e.g. 17.3850" required {...register('latitude')} />
              </FormRow>
            </Grid>
            <Grid item xs={6}>
              <FormRow label="Longitude" required>
                <TextField fullWidth size="small" type="number"
                  inputProps={{ step: 'any' }}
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
          <TextField fullWidth size="small" multiline minRows={2}
            placeholder="Parking type, amenities, instructions for drivers… (optional)"
            {...register('description')} />
        </FormRow>

        <Stack direction="row" spacing={1}>
          <DsButton fullWidth type="submit" variant="solid" tone="primary" disabled={submitting}>
            {submitting ? 'Saving…' : submitLabel}
          </DsButton>
          {onCancel && (
            <DsButton variant="outline" tone="neutral" onClick={onCancel}>
              Cancel
            </DsButton>
          )}
        </Stack>
      </Stack>
    </Box>
  );
};
