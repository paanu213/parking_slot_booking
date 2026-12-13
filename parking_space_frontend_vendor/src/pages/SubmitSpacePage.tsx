import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useForm, useFieldArray,
  type UseFormRegister, type UseFormSetValue, type UseFormWatch,
  type FieldErrors,
} from 'react-hook-form';
import {
  ArrowLeft, ArrowRight,
  Bike, Building2, Car, CheckCircle2, Image as ImageIcon, Loader2,
  Lock, MapPin, Plus, Trash2, Truck, X,
} from 'lucide-react';
import {
  ToastProvider,
  PageHeader,
  Box,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { cn } from '@/lib/cn';
import { FormStepper } from '@/components/FormStepper';

/* ─────────────────────────────── types ─────────────────────────────── */

const STEPS = [
  { key: 'business', label: 'Business' },
  { key: 'space',    label: 'Your space' },
] as const;

type Step = 1 | 2;
type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';

interface SlotGroup {
  vehicleType: VehicleType;
  count: string;
  hourly: string;
  daily: string;
  monthly: string;
}

interface Photo {
  url: string;
  width?: number;
  height?: number;
}

interface SubmitForm {
  // Business block (step 1)
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  // Space block (step 2)
  spaceName: string;
  pincode: string;
  state: string;
  city: string;
  district: string;
  area: string;
  addressLine: string;
  landmark: string;
  mapsUrl: string;
  description: string;
  notes: string;
  slotGroups: SlotGroup[];
}

interface Amenity {
  id: string; name: string; icon: string | null; description?: string | null;
}

const VEHICLE_META: Record<VehicleType, { label: string; icon: typeof Car; hint: string }> = {
  TWO_WHEELER:  { label: '2-wheeler',     icon: Bike,  hint: 'Bike / scooter' },
  FOUR_WHEELER: { label: '4-wheeler',     icon: Car,   hint: 'Car / SUV' },
  HEAVY:        { label: 'Heavy vehicle', icon: Truck, hint: 'Truck / lorry' },
};

/** Parse "17.3850,78.4867" out of a Google Maps URL. Returns null if not found. */
const parseMapsLatLng = (raw: string): { lat: number; lng: number } | null => {
  if (!raw) return null;
  const m = raw.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/);
  if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  const q = raw.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (q) return { lat: Number(q[1]), lng: Number(q[2]) };
  const pair = raw.match(/(-?\d{1,3}\.\d{3,}),(-?\d{1,3}\.\d{3,})/);
  if (pair) return { lat: Number(pair[1]), lng: Number(pair[2]) };
  return null;
};

const errorMessage = (e: unknown): string => {
  const r = e as { response?: { data?: { error?: { message?: string }; message?: string } }; message?: string };
  return r?.response?.data?.error?.message
    ?? r?.response?.data?.message
    ?? r?.message
    ?? 'Something went wrong. Please try again.';
};

/* ─────────────────────────────── page ─────────────────────────────── */

const SubmitSpaceBody = () => {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  // Edit mode: ?editLeadId=<id> opens the form prefilled with a rejected lead.
  // On submit it PUTs back to the same lead (resubmit) instead of POSTing a new one.
  const [searchParams] = useSearchParams();
  const editLeadId = searchParams.get('editLeadId');
  const isEditMode = Boolean(editLeadId);

  const form = useForm<SubmitForm>({
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldUnregister: false,
    defaultValues: {
      state: '', city: '', district: '', area: '',
      slotGroups: [{ vehicleType: 'FOUR_WHEELER', count: '', hourly: '', daily: '', monthly: '' }],
    },
  });
  const {
    register, handleSubmit, setValue, watch, reset, trigger,
    control, formState: { errors, isSubmitting },
  } = form;
  const slotGroupsField = useFieldArray({ control, name: 'slotGroups' });

  const [step, setStep] = useState<Step>(1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<null | { businessName: string }>(null);
  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [areaOptions, setAreaOptions] = useState<string[]>([]);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<Set<string>>(new Set());
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Pincode lookup — same as the customer wizard.
  const pincode = watch('pincode');
  const lastLookedUp = useRef('');
  useEffect(() => {
    const p = (pincode ?? '').replace(/\D/g, '');
    if (p.length !== 6) { if (p.length === 0) lastLookedUp.current = ''; return; }
    if (p === lastLookedUp.current) return;
    lastLookedUp.current = p;
    setPincodeState('loading');
    setAreaOptions([]);
    setValue('state', '',    { shouldValidate: false });
    setValue('city', '',     { shouldValidate: false });
    setValue('district', '', { shouldValidate: false });
    setValue('area', '',     { shouldValidate: false });
    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (!data?.state) throw new Error('not found');
        setValue('city',     data.city     ?? '', { shouldDirty: true, shouldValidate: true });
        setValue('state',    data.state    ?? '', { shouldDirty: true, shouldValidate: true });
        setValue('district', data.district ?? '', { shouldDirty: true });
        const places = Array.isArray(data.places) ? data.places : [];
        const names: string[] = places.length ? places.map((pl: { name: string }) => pl.name) : [data.area].filter(Boolean);
        setAreaOptions(names);
        if (names.length === 1) setValue('area', names[0], { shouldDirty: true, shouldValidate: true });
        setPincodeState('found');
      })
      .catch(() => setPincodeState('error'));
  }, [pincode, setValue]);

  // Maps URL â†’ lat/lng.
  const mapsUrl = watch('mapsUrl');
  const [mapsResolveState, setMapsResolveState] = useState<'idle' | 'loading' | 'error'>('idle');
  useEffect(() => {
    const raw = (mapsUrl ?? '').trim();
    if (!raw) { setCoords(null); setMapsResolveState('idle'); return; }
    const inline = parseMapsLatLng(raw);
    if (inline) { setCoords(inline); setMapsResolveState('idle'); return; }
    if (!/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl|maps\.google\.com|(?:www\.)?google\.com)\b/i.test(raw)) {
      setCoords(null); setMapsResolveState('idle'); return;
    }
    const controller = new AbortController();
    setMapsResolveState('loading');
    const t = setTimeout(() => {
      api.get<{ lat: number; lng: number }>('/util/resolve-maps', { params: { url: raw }, signal: controller.signal })
        .then(({ data }) => { setCoords({ lat: data.lat, lng: data.lng }); setMapsResolveState('idle'); })
        .catch((e) => { if ((e as { name?: string }).name !== 'CanceledError') { setCoords(null); setMapsResolveState('error'); } });
    }, 400);
    return () => { controller.abort(); clearTimeout(t); };
  }, [mapsUrl]);

  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    queryKey: ['public-amenities'],
    queryFn: async () => (await api.get('/util/amenities')).data,
  });
  const amenities = amenityData?.items ?? [];

  // Prefill when the user clicks "Edit & resubmit" on a rejected request.
  const { data: editLead } = useQuery<any>({
    enabled: isEditMode,
    queryKey: ['my-lead', editLeadId],
    queryFn: async () => (await api.get(`/vendor/my-leads/${editLeadId}`)).data,
  });
  const prefilledRef = useRef(false);
  useEffect(() => {
    if (!editLead || prefilledRef.current) return;
    prefilledRef.current = true;
    reset({
      businessName:    editLead.businessName    ?? '',
      businessPhone:   editLead.businessPhone   ?? '',
      businessAddress: editLead.businessAddress ?? '',
      spaceName:       editLead.spaceName       ?? '',
      pincode:         editLead.pincode         ?? '',
      state:           editLead.state           ?? '',
      city:            editLead.city            ?? '',
      district:        editLead.district        ?? '',
      area:            editLead.area            ?? '',
      addressLine:     editLead.addressLine     ?? '',
      landmark:        editLead.landmark        ?? '',
      mapsUrl:         editLead.mapsUrl         ?? '',
      description:     editLead.description     ?? '',
      notes:           editLead.notes           ?? '',
      slotGroups: (Array.isArray(editLead.slotGroups) && editLead.slotGroups.length)
        ? editLead.slotGroups.map((g: any) => ({
            vehicleType: g.vehicleType,
            count:   String(g.count   ?? ''),
            hourly:  g.hourly  == null ? '' : String(g.hourly),
            daily:   g.daily   == null ? '' : String(g.daily),
            monthly: g.monthly == null ? '' : String(g.monthly),
          }))
        : [{ vehicleType: 'FOUR_WHEELER' as VehicleType, count: '', hourly: '', daily: '', monthly: '' }],
    });
    if (Array.isArray(editLead.photos)) setPhotos(editLead.photos);
    if (Array.isArray(editLead.amenityIds)) setSelectedAmenityIds(new Set(editLead.amenityIds));
    if (editLead.latitude != null && editLead.longitude != null) {
      setCoords({ lat: Number(editLead.latitude), lng: Number(editLead.longitude) });
    }
  }, [editLead, reset]);

  const wizardTop = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    wizardTop.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [step]);

  const submit = useMutation({
    mutationFn: (data: SubmitForm) => {
      const latLng = coords ?? parseMapsLatLng(data.mapsUrl ?? '');
      // Owner identity (fullName / email / phone) and KYC are resolved by
      // the backend from the signed-in User + UserKyc rows — we no longer
      // re-send them on each submission. The server snapshots them onto the
      // lead row for admin audit.
      const payload = {
        leadType:        'PARKING' as const,
        businessName:    data.businessName.trim(),
        businessPhone:   data.businessPhone.trim(),
        businessAddress: data.businessAddress.trim(),
        // Address
        city:            data.city.trim(),
        pincode:         data.pincode.trim(),
        state:           data.state.trim(),
        district:        data.district?.trim() || undefined,
        area:            data.area?.trim() || undefined,
        addressLine:     data.addressLine.trim(),
        // Space
        spaceName:       data.spaceName.trim(),
        landmark:        data.landmark?.trim() || undefined,
        description:     data.description?.trim() || undefined,
        mapsUrl:         data.mapsUrl?.trim() || undefined,
        latitude:        latLng?.lat,
        longitude:       latLng?.lng,
        photos:          photos.length ? photos : undefined,
        amenityIds:      selectedAmenityIds.size ? [...selectedAmenityIds] : undefined,
        slotGroups:      data.slotGroups
          .filter((g) => g.count && Number(g.count) > 0)
          .map((g) => ({
            vehicleType: g.vehicleType,
            count:       Number(g.count),
            hourly:      g.hourly  ? Number(g.hourly)  : undefined,
            daily:       g.daily   ? Number(g.daily)   : undefined,
            monthly:     g.monthly ? Number(g.monthly) : undefined,
          })),
        notes: data.notes?.trim() || undefined,
      };
      // Edit flow (rejected lead) hits the vendor PUT endpoint, which flips
      // the lead back to PENDING with the new payload instead of creating a
      // new lead row.
      return isEditMode && editLeadId
        ? api.put<{ ok: true; id?: string }>(`/vendor/my-leads/${editLeadId}`, payload)
        : api.post<{ ok: true; id?: string }>('/util/vendor-leads', payload);
    },
    onSuccess: (_res, data) => {
      if (isEditMode) {
        // Resubmission flow: invalidate caches so My Requests reflects the
        // new PENDING status immediately, then jump back to the list.
        qc.invalidateQueries({ queryKey: ['vendor-my-leads'] });
        qc.invalidateQueries({ queryKey: ['my-lead', editLeadId] });
        nav('/my-requests');
        return;
      }
      setSubmitted({ businessName: data.businessName.trim() });
      reset({
        state: '', city: '', district: '', area: '',
        slotGroups: [{ vehicleType: 'FOUR_WHEELER', count: '', hourly: '', daily: '', monthly: '' }],
      });
      setPhotos([]);
      setSelectedAmenityIds(new Set());
      setStep(1);
    },
    onError: (e) => {
      // Zod errors come back as { error: { details: { fieldErrors: { field: [msg] } } } }.
      // Surface the first concrete field error instead of the catch-all
      // "Invalid input" so vendors can see what actually failed.
      const resp = (e as { response?: { data?: { error?: { details?: { fieldErrors?: Record<string, string[] | undefined> } }; message?: string }; status?: number } }).response;
      const fieldErrors = resp?.data?.error?.details?.fieldErrors;
      if (fieldErrors) {
        const first = Object.entries(fieldErrors).find(([, msgs]) => msgs?.[0]);
        if (first) {
          const [field, msgs] = first;
          setSubmitError(`${field}: ${msgs?.[0] ?? 'invalid'}`);
          return;
        }
      }
      setSubmitError(errorMessage(e));
    },
  });

  const step1Fields: (keyof SubmitForm)[] = ['businessName', 'businessPhone', 'businessAddress'];

  const goToStep2 = async () => {
    setSubmitError(null);
    const ok = await trigger(step1Fields);
    if (ok) setStep(2);
  };

  const onSubmit = (data: SubmitForm) => {
    setSubmitError(null);
    const groups = data.slotGroups.filter((g) => g.count && Number(g.count) > 0);
    if (groups.length === 0) {
      setSubmitError('Add at least one vehicle type with a slot count.');
      return;
    }
    for (const g of groups) {
      if (!g.hourly && !g.daily && !g.monthly) {
        setSubmitError(`Enter at least one price for ${VEHICLE_META[g.vehicleType].label}.`);
        return;
      }
    }
    submit.mutate(data);
  };

  const uploadPhoto = async (file: File) => {
    setUploadErr(null);
    if (photos.length >= 10) { setUploadErr('Up to 10 photos only.'); return; }
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string; width: number; height: number }>('/util/lead-uploads/image', body);
      setPhotos((p) => [...p, { url: data.url, width: data.width, height: data.height }]);
    } catch (e) {
      setUploadErr(errorMessage(e) || 'Could not upload the photo. Please try again.');
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title={isEditMode ? 'Edit & resubmit your request' : 'Submit a new space'}
        subtitle={isEditMode
          ? "Make the changes the admin asked for · you'll resubmit to the same request, not start over."
          : 'Property details only · your name, email and phone are taken from your account.'}
      />

      <div className="mx-auto max-w-3xl">
        <div ref={wizardTop} aria-hidden className="scroll-mt-24" />
        {submitted ? (
          <SuccessCard
            businessName={submitted.businessName}
            onReset={() => setSubmitted(null)}
            onBack={() => nav('/my-requests')}
          />
        ) : (
          <div className="card">
            <div className="rounded-t-2xl border-b border-slate-100 bg-brand-50/40 px-6 py-6 sm:px-8 dark:border-slate-800 dark:bg-brand-500/5">
              <div className="text-center">
                <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
                  {step === 1 ? 'Business details' : 'Your parking space'}
                </h2>
                <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {step === 1
                    ? 'Tell us which business this listing belongs to and the contact number drivers should see.'
                    : 'The property, slots, pricing and photos. One approval from admin and your listing is live.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 p-6 sm:p-8" noValidate>
              <FormStepper
                steps={STEPS}
                current={step === 1 ? 'business' : 'space'}
              />

              <p className="flex w-fit items-center gap-2 rounded-full bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 dark:bg-accent-500/10 dark:text-accent-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Signed in as {user?.fullName ?? user?.email ?? 'vendor'}
                {user?.email ? ` · ${user.email}` : ''}
              </p>

              <div className="space-y-6">
                <div className={cn(step !== 1 && 'hidden')}>
                  <Step1Business register={register} errors={errors} />
                </div>
                <div className={cn(step !== 2 && 'hidden')}>
                  <Step2Space
                    register={register}
                    errors={errors}
                    watch={watch}
                    pincodeState={pincodeState}
                    areaOptions={areaOptions}
                    amenities={amenities}
                    selectedAmenityIds={selectedAmenityIds}
                    toggleAmenity={(id) => setSelectedAmenityIds((s) => {
                      const next = new Set(s);
                      if (next.has(id)) next.delete(id); else next.add(id);
                      return next;
                    })}
                    photos={photos}
                    onPhotoUpload={uploadPhoto}
                    onPhotoRemove={(url) => setPhotos((p) => p.filter((x) => x.url !== url))}
                    coords={coords}
                    mapsResolveState={mapsResolveState}
                    slotGroupsField={slotGroupsField}
                  />
                </div>

                {(submitError || uploadErr) && (
                  <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    {submitError ?? uploadErr}
                  </p>
                )}

                <div className="!mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                  {step === 2 ? (
                    <button type="button" onClick={() => setStep(1)} className="btn-ghost justify-center gap-2 border border-slate-200 dark:border-slate-700">
                      <ArrowLeft className="h-4 w-4" /> Back to business details
                    </button>
                  ) : <span />}

                  {step === 1 ? (
                    <button type="button" onClick={goToStep2} className="btn-primary justify-center gap-2 py-3 sm:flex-1">
                      Continue to space details <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button type="submit" className="btn-primary justify-center gap-2 py-3 sm:flex-1" disabled={isSubmitting || submit.isPending}>
                      {submit.isPending
                        ? <><Loader2 className="h-4 w-4 animate-spin" /> {isEditMode ? 'Resubmitting…' : 'Submitting…'}</>
                        : <>{isEditMode ? 'Resubmit request' : 'Submit request'} <ArrowRight className="h-4 w-4" /></>}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </Box>
  );
};

/* ─────────────────────── Step 1 — business only ─────────────────────── */

type RegisterFn = UseFormRegister<SubmitForm>;
type ErrorsMap = FieldErrors<SubmitForm>;
type WatchFn = UseFormWatch<SubmitForm>;
type SetValueFn = UseFormSetValue<SubmitForm>;

const Step1Business = ({
  register, errors,
}: { register: RegisterFn; errors: ErrorsMap }) => (
  <div className="space-y-6">
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Business</p>
      <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <Field label="Business / property name" error={errors.businessName?.message}>
          <input type="text" className={cn('input mt-1', errors.businessName && 'border-rose-500')} placeholder="e.g. Cyber Towers Parking"
            {...register('businessName', { required: 'Required', minLength: { value: 2, message: 'Too short' } })} />
        </Field>
        <Field label="Business contact phone" error={errors.businessPhone?.message} hint="Shown to customers who book">
          <input type="tel" inputMode="numeric" maxLength={10} className={cn('input mt-1', errors.businessPhone && 'border-rose-500')} placeholder="10-digit mobile"
            {...register('businessPhone', {
              required: 'Required', minLength: { value: 10, message: 'Enter a 10-digit number' },
              onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); },
            })} />
        </Field>
        <Field label="Business address" error={errors.businessAddress?.message} className="sm:col-span-2">
          <textarea rows={2} className={cn('input mt-1', errors.businessAddress && 'border-rose-500')} placeholder="Where the business is registered"
            {...register('businessAddress', { required: 'Required', minLength: { value: 3, message: 'Too short' } })} />
        </Field>
      </div>
    </div>
  </div>
);

/* ───────────────────── Step 2 — space (unchanged) ───────────────────── */

const Step2Space = ({
  register, errors, watch, pincodeState, areaOptions, amenities,
  selectedAmenityIds, toggleAmenity, photos, onPhotoUpload, onPhotoRemove, coords,
  mapsResolveState, slotGroupsField,
}: {
  register: RegisterFn; errors: ErrorsMap; watch: WatchFn;
  pincodeState: 'idle' | 'loading' | 'found' | 'error'; areaOptions: string[];
  amenities: Amenity[];
  selectedAmenityIds: Set<string>;
  toggleAmenity: (id: string) => void;
  photos: Photo[]; onPhotoUpload: (f: File) => void; onPhotoRemove: (url: string) => void;
  coords: { lat: number; lng: number } | null;
  mapsResolveState: 'idle' | 'loading' | 'error';
  slotGroupsField: ReturnType<typeof useFieldArray<SubmitForm, 'slotGroups'>>;
}) => {
  const slotGroups = watch('slotGroups');
  const addableVehicles = (['TWO_WHEELER', 'FOUR_WHEELER', 'HEAVY'] as VehicleType[]).filter(
    (vt) => !slotGroups.some((g) => g.vehicleType === vt),
  );

  return (
    <div className="space-y-6">
      {/* Space identity */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">About your space</p>
        <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <Field label="Space name" error={errors.spaceName?.message} hint="Shown on the listing" className="sm:col-span-2">
            <input type="text" className={cn('input mt-1', errors.spaceName && 'border-rose-500')} placeholder="e.g. Cyber Towers Parking"
              {...register('spaceName', { required: 'Required', minLength: { value: 2, message: 'Too short' } })} />
          </Field>
        </div>
      </div>

      {/* Location */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Where is it?</p>
        <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <Field
            label="Pincode"
            hint={pincodeState === 'loading' ? 'Looking up…' : pincodeState === 'error' ? "Couldn't auto-fill, enter a valid 6-digit pincode" : pincodeState === 'found' ? 'Auto-filled below' : undefined}
            error={errors.pincode?.message}
          >
            <input
              type="tel" inputMode="numeric" maxLength={6} autoComplete="postal-code"
              className={cn('input mt-1', errors.pincode && 'border-rose-500')} placeholder="6-digit pincode"
              {...register('pincode', {
                required: 'Required',
                pattern: { value: /^[0-9]{6}$/, message: 'Enter a valid 6-digit pincode' },
                onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); },
              })}
            />
          </Field>
          <LockedField label="State" value={watch('state')} />
          <LockedField label="City / Town" value={watch('city')} />
          <LockedField label="District" value={watch('district')} />
          {areaOptions.length > 1 ? (
            <Field label="Area / locality" hint={`${areaOptions.length} found for this pincode`} error={errors.area?.message} className="sm:col-span-2">
              <select className={cn('input mt-1 w-full', errors.area && 'border-rose-500')}
                {...register('area', { required: 'Select your locality' })}>
                <option value="">Select your locality…</option>
                {areaOptions.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </Field>
          ) : (
            <LockedField label="Area / locality" value={watch('area')} className="sm:col-span-2" />
          )}
          <Field label="Full address" error={errors.addressLine?.message} className="sm:col-span-2">
            <input type="text" className={cn('input mt-1', errors.addressLine && 'border-rose-500')} placeholder="Building, floor, street"
              {...register('addressLine', { required: 'Required', minLength: { value: 3, message: 'Too short' } })} />
          </Field>
          <Field label="Landmark" hint="Optional" className="sm:col-span-2">
            <input type="text" className="input mt-1" placeholder="Near City Mall, opposite metro station, etc."
              {...register('landmark', { maxLength: { value: 200, message: 'Too long' } })} />
          </Field>
          <Field
            label="Google Maps link"
            hint="Optional, helps us find you"
            className="sm:col-span-2"
          >
            <input type="url" className="input mt-1" placeholder="https://maps.app.goo.gl/…"
              {...register('mapsUrl', { maxLength: { value: 500, message: 'Too long' } })} />
            <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300">
              <p className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                <MapPin className="h-3 w-3" /> How to get the link
              </p>
              <ol className="mt-1 list-decimal pl-4 marker:text-slate-400">
                <li>
                  Open <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-600 underline hover:no-underline">Google Maps</a> and search your space (or long-press the exact spot on the map).
                </li>
                <li>Tap <b>Share</b> â†’ <b>Copy link</b> (app) or copy the URL from the browser address bar.</li>
                <li>Paste it above. Both the short share link and the full URL work. Coordinates fill in automatically.</li>
              </ol>
            </div>
            {mapsResolveState === 'loading' && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" /> Resolving the share link…
              </p>
            )}
            {mapsResolveState === 'error' && !coords && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400">
                <X className="h-3 w-3" /> Couldn't read that link. Try copying the full URL from the browser address bar instead.
              </p>
            )}
            {coords && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-accent-700 dark:text-accent-300">
                <CheckCircle2 className="h-3 w-3" /> Location found: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </p>
            )}
          </Field>
        </div>
      </div>

      {/* Slot groups */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Slots and pricing</p>
        <div className="mt-2 space-y-3">
          {slotGroupsField.fields.map((f, i) => {
            const vt = watch(`slotGroups.${i}.vehicleType`);
            const meta = VEHICLE_META[vt];
            const Icon = meta.icon;
            return (
              <div key={f.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold">
                    <Icon className="h-4 w-4 text-brand-600" /> {meta.label}
                    <span className="font-normal text-slate-400">· {meta.hint}</span>
                  </span>
                  {slotGroupsField.fields.length > 1 && (
                    <button type="button" onClick={() => slotGroupsField.remove(i)} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Field label="Count" error={errors.slotGroups?.[i]?.count?.message}>
                    <input type="number" min={1} max={10000} className={cn('input mt-1', errors.slotGroups?.[i]?.count && 'border-rose-500')} placeholder="e.g. 25"
                      {...register(`slotGroups.${i}.count`, { required: 'Required', min: { value: 1, message: '>= 1' } })} />
                  </Field>
                  <Field label="Hourly INR" hint="Optional">
                    <input type="number" min={0} className="input mt-1" placeholder="e.g. 30" {...register(`slotGroups.${i}.hourly`)} />
                  </Field>
                  <Field label="Daily INR" hint="Optional">
                    <input type="number" min={0} className="input mt-1" placeholder="e.g. 150" {...register(`slotGroups.${i}.daily`)} />
                  </Field>
                  <Field label="Monthly INR" hint="Optional">
                    <input type="number" min={0} className="input mt-1" placeholder="e.g. 2500" {...register(`slotGroups.${i}.monthly`)} />
                  </Field>
                </div>
              </div>
            );
          })}
          {addableVehicles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {addableVehicles.map((vt) => {
                const meta = VEHICLE_META[vt];
                const Icon = meta.icon;
                return (
                  <button key={vt} type="button"
                    onClick={() => slotGroupsField.append({ vehicleType: vt, count: '', hourly: '', daily: '', monthly: '' })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 hover:border-brand-500 dark:border-brand-500/40 dark:bg-slate-900 dark:text-brand-300">
                    <Plus className="h-3.5 w-3.5" /> Add {meta.label.toLowerCase()}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Amenities */}
      {amenities.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Amenities <span className="ml-1 font-normal text-slate-400 normal-case">Optional, what the space offers</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {amenities.map((a) => {
              const selected = selectedAmenityIds.has(a.id);
              return (
                <button key={a.id} type="button" onClick={() => toggleAmenity(a.id)}
                  aria-pressed={selected}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                    selected
                      ? 'border-brand-500 bg-brand-100 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300',
                  )}
                >
                  {selected ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {a.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Photos */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Photos <span className="ml-1 font-normal text-slate-400 normal-case">Optional, up to 10 · helps customers pick</span>
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <div key={p.url} className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <img src={p.url} alt="Space" className="h-28 w-full object-cover" />
              <button type="button" onClick={() => onPhotoRemove(p.url)} className="absolute right-1 top-1 rounded-full bg-slate-900/70 p-1 text-white hover:bg-slate-900">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {photos.length < 10 && (
            <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-500 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900">
              <ImageIcon className="h-5 w-5" />
              <span>Add photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPhotoUpload(f); e.target.value = ''; }} />
            </label>
          )}
        </div>
      </div>

      {/* Description + notes */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">More details <span className="ml-1 font-normal text-slate-400 normal-case">Optional</span></p>
        <div className="mt-2 grid gap-x-5 gap-y-5">
          <Field label="Short description">
            <textarea rows={2} className="input mt-1" placeholder="Access gate, 2-wheeler only, EV charging, etc."
              {...register('description', { maxLength: { value: 1000, message: 'Too long' } })} />
          </Field>
          <Field label="Anything else we should know?">
            <input type="text" className="input mt-1" placeholder="Special access arrangements, timings, etc."
              {...register('notes', { maxLength: { value: 1000, message: 'Too long' } })} />
          </Field>
        </div>
      </div>
    </div>
  );
};

/* ───────────────────────── small presenters ───────────────────────── */

const Field = ({
  label, hint, error, children, className,
}: { label: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) => (
  <div className={className}>
    <div className="mb-1 flex items-baseline justify-between">
      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </div>
    {children}
    {error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
  </div>
);

const LockedField = ({ label, value, className }: { label: string; value: string | undefined; className?: string }) => (
  <div className={className}>
    <div className="mb-1 flex items-baseline justify-between">
      <label className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
        <Lock className="h-3 w-3" /> From pincode
      </span>
    </div>
    <div className="mt-1 flex h-10 items-center rounded-xl border border-slate-200 bg-slate-100/60 px-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
      {value || <span className="text-slate-400">·</span>}
    </div>
  </div>
);

const SuccessCard = ({ businessName, onReset, onBack }: { businessName: string; onReset: () => void; onBack: () => void }) => (
  <div className="card p-8 text-center sm:p-10">
    <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-300">
      <CheckCircle2 className="h-9 w-9" />
    </span>
    <h2 className="mt-5 font-display text-2xl font-bold sm:text-3xl">Request submitted</h2>
    <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-500 sm:text-base dark:text-slate-400">
      Thanks for sharing <b className="text-slate-700 dark:text-slate-200">{businessName}</b>. Our team will review the
      details and reach out with next steps, usually within 24 hours. You can track the status under
      <b className="mx-1 text-slate-700 dark:text-slate-200">My Requests</b>.
    </p>

    <div className="mx-auto mt-7 grid max-w-md gap-2 sm:grid-cols-2">
      <button type="button" onClick={onBack} className="btn-primary justify-center gap-2">
        <Building2 className="h-4 w-4" /> Go to My Requests
      </button>
      <button type="button" onClick={onReset} className="btn-ghost justify-center gap-2 border border-slate-200 dark:border-slate-700">
        Submit another space
      </button>
    </div>
  </div>
);

/* ─────────────────────────── exported page ─────────────────────────── */

export const SubmitSpacePage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <SubmitSpaceBody />
    </ToastProvider>
  </DesignSystemProvider>
);
