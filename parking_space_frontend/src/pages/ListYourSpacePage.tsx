import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm, useFieldArray, type UseFormRegister, type UseFormSetValue, type UseFormWatch, type UseFormTrigger, type FieldErrors } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Building2,
  CalendarDays,
  Car,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  IndianRupee,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { Footer } from '@/components/Footer';
import { BRAND_NAME, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_DISPLAY, VENDOR_URL } from '@/lib/config';
import { cn } from '@/lib/cn';
import { useAuth } from '@/store/auth';
import { SignInGate } from '@/components/SignInGate';
import { FormStepper } from '@/components/FormStepper';

const LIST_STEPS = [
  { key: 'signin',  label: 'Sign in' },
  { key: 'details', label: 'You & your business' },
  { key: 'space',   label: 'Your space' },
] as const;
type ListStep = typeof LIST_STEPS[number]['key'];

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

interface LeadForm {
  // Step 2 — owner + business
  fullName: string;
  email: string;
  phone: string;            // personal
  businessName: string;
  businessPhone: string;    // business contact for customers
  businessAddress: string;
  aadharNumber: string;
  // Space (step 3)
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
  // Dynamic lists (managed via useFieldArray / local state)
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

const BENEFITS = [
  { icon: TrendingUp, title: 'Steady, predictable revenue', desc: 'Hourly, daily, and monthly bookings keep your bays earning around the clock.' },
  { icon: Sparkles, title: 'Zero setup cost', desc: 'Listing is free. You set the price and accept the bookings you want.' },
  { icon: Shield, title: 'Verified drivers only', desc: 'KYC-checked customers, vehicle records, and entry/exit photos for every booking.' },
  { icon: IndianRupee, title: 'Fast payouts', desc: 'Settled directly to your bank or UPI, weekly cycle, no minimum threshold.' },
];

const STEPS = [
  { n: '1', title: 'Share your details', desc: 'Contact plus your property address, space type, slots and pricing.' },
  { n: '2', title: 'Admin review',     desc: 'Our team verifies the details, photos and documents you submitted.' },
  { n: '3', title: 'Go live',          desc: "Your spot is live on AutoSahay. Log into the vendor panel with your same account." },
];

/** Parse "17.3850,78.4867" out of a Google Maps URL. Returns null if not found. */
const parseMapsLatLng = (raw: string): { lat: number; lng: number } | null => {
  if (!raw) return null;
  // Common pattern: `@LAT,LNG,ZOOM`.
  const m = raw.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/);
  if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  // Fallback: a lone "lat,lng" pair somewhere in the URL (q=…&ll=… style).
  const q = raw.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (q) return { lat: Number(q[1]), lng: Number(q[2]) };
  const pair = raw.match(/(-?\d{1,3}\.\d{3,}),(-?\d{1,3}\.\d{3,})/);
  if (pair) return { lat: Number(pair[1]), lng: Number(pair[2]) };
  return null;
};

export const ListYourSpacePage = () => {
  const { user, hydrated } = useAuth();
  const form = useForm<LeadForm>({
    // Validate on blur and re-validate on every keystroke so the "Required" error
    // disappears as soon as the field is filled.
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldUnregister: false,
    defaultValues: {
      state: '', city: '', district: '', area: '',
      slotGroups: [{ vehicleType: 'FOUR_WHEELER', count: '', hourly: '', daily: '', monthly: '' }],
    },
  });
  const { register, handleSubmit, setValue, watch, reset, trigger, setError, getValues, control, formState: { errors, isSubmitting } } = form;
  const slotGroups = useFieldArray({ control, name: 'slotGroups' });

  const [step, setStep] = useState<Step>(1);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<null | { businessName: string }>(null);
  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [areaOptions, setAreaOptions] = useState<string[]>([]);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<Set<string>>(new Set());
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [aadharDoc, setAadharDoc] = useState<{ url: string } | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Existing KYC (UserKyc) — a user who already submitted a lead doesn't need
  // to upload Aadhaar again. `/vendor/me/kyc` requires a prior lead or Vendor
  // row, so first-time submitters simply get null and see the inputs.
  const { data: existingKyc } = useQuery<{ aadharNumber: string | null; aadharDocUrl: string | null; verifiedAt: string | null } | null>({
    queryKey: ['my-kyc'],
    queryFn:  async () => {
      try { return (await api.get('/vendor/me/kyc')).data ?? null; }
      catch { return null; }
    },
    enabled:  !!user,
    retry:    false,
  });
  const hasKycOnFile = !!(existingKyc?.aadharDocUrl || existingKyc?.aadharNumber);

  // Prefill from the signed-in account on step 2.
  useEffect(() => {
    if (!user) return;
    setValue('fullName', user.fullName ?? '');
    setValue('email', user.email ?? '');
    if (user.phone) setValue('phone', user.phone.replace(/\D/g, '').slice(-10));
  }, [user, setValue]);

  // Pincode → auto-fetch: fires every time pincode reaches 6 digits again.
  const pincode = watch('pincode');
  const lastLookedUp = useRef('');
  useEffect(() => {
    const p = (pincode ?? '').replace(/\D/g, '');
    if (p.length !== 6) { if (p.length === 0) lastLookedUp.current = ''; return; }
    if (p === lastLookedUp.current) return;
    lastLookedUp.current = p;
    setPincodeState('loading');
    setAreaOptions([]);
    setValue('state', '',  { shouldValidate: false });
    setValue('city', '',   { shouldValidate: false });
    setValue('district', '',{ shouldValidate: false });
    setValue('area', '',   { shouldValidate: false });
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

  // Google Maps URL → lat/lng. Full URLs have coords inline (synchronous),
  // short links (maps.app.goo.gl/XYZ) need a server-side redirect follow.
  const mapsUrl = watch('mapsUrl');
  const [mapsResolveState, setMapsResolveState] = useState<'idle' | 'loading' | 'error'>('idle');
  useEffect(() => {
    const raw = (mapsUrl ?? '').trim();
    if (!raw) { setCoords(null); setMapsResolveState('idle'); return; }
    const inline = parseMapsLatLng(raw);
    if (inline) { setCoords(inline); setMapsResolveState('idle'); return; }
    // Only short links need the server round-trip; skip random strings.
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

  // Amenities list (public).
  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    queryKey: ['public-amenities'],
    queryFn: async () => (await api.get('/util/amenities')).data,
  });
  const amenities = amenityData?.items ?? [];

  // Scroll on step change.
  const wizardTop = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    wizardTop.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [step]);

  const submit = useMutation({
    mutationFn: (data: LeadForm) => {
      // Prefer the already-resolved coords (works for short share links too); fall
      // back to inline parsing for a long URL pasted at the very moment of submit.
      const latLng = coords ?? parseMapsLatLng(data.mapsUrl ?? '');
      return api.post<{ ok: true; id?: string }>('/util/vendor-leads', {
        leadType:        'PARKING',
        // Owner + business
        businessName:    data.businessName.trim(),
        fullName:        data.fullName.trim(),
        email:           data.email.trim(),
        phone:           data.phone.trim(),
        businessPhone:   data.businessPhone.trim(),
        businessAddress: data.businessAddress.trim(),
        aadharNumber:    data.aadharNumber?.trim() || undefined,
        aadharDocUrl:    aadharDoc?.url,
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
      });
    },
    onSuccess: (_res, data) => {
      setSubmitted({ businessName: data.businessName.trim() });
      reset({
        state: '', city: '', district: '', area: '',
        slotGroups: [{ vehicleType: 'FOUR_WHEELER', count: '', hourly: '', daily: '', monthly: '' }],
      });
      setPhotos([]);
      setAadharDoc(null);
      setSelectedAmenityIds(new Set());
      setStep(1);
    },
    onError: (e) => {
      const resp = (e as { response?: { data?: { error?: { details?: { fieldErrors?: Record<string, string[] | undefined> } } } } }).response;
      const fieldErrors = resp?.data?.error?.details?.fieldErrors;
      if (fieldErrors) {
        let moved = false;
        for (const [path, messages] of Object.entries(fieldErrors)) {
          const message = messages?.[0];
          if (!message) continue;
          const field = path.split('.').pop() as keyof LeadForm;
          if (field && field in getValues()) setError(field, { message });
          if (['businessName', 'fullName', 'phone', 'email', 'businessPhone', 'businessAddress'].includes(field as string)) {
            setStep(1); moved = true;
          }
        }
        setSubmitError(moved
          ? 'Please complete the highlighted fields on step 1.'
          : 'Please fix the highlighted fields and submit again.');
        return;
      }
      setSubmitError(errorMessage(e));
    },
  });

  const step1Fields: (keyof LeadForm)[] = ['businessName', 'fullName', 'phone', 'email', 'businessPhone', 'businessAddress'];

  const goToStep2 = async () => {
    setSubmitError(null);
    const ok = await trigger(step1Fields);
    if (ok) setStep(2);
  };

  const onSubmit = (data: LeadForm) => {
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

  // ── Upload helpers ──
  const uploadPhoto = async (file: File) => {
    setUploadErr(null);
    if (photos.length >= 10) { setUploadErr('Up to 10 photos only.'); return; }
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string; width: number; height: number; size: number }>('/util/lead-uploads/image', body);
      setPhotos((p) => [...p, { url: data.url, width: data.width, height: data.height }]);
    } catch (e) {
      setUploadErr(errorMessage(e) || 'Could not upload the photo. Please try again.');
    }
  };
  const uploadAadhar = async (file: File) => {
    setUploadErr(null);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string }>('/util/lead-uploads/document', body);
      setAadharDoc({ url: data.url });
    } catch (e) {
      setUploadErr(errorMessage(e) || 'Could not upload the document. Please try again.');
    }
  };

  return (
    <>
      <div className="theme-amber">
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-slate-200/60 bg-gradient-to-br from-accent-50 via-white to-brand-50/70 dark:border-slate-800/60 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(rgb(var(--accent-800)/0.14)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent,black_55%)] dark:opacity-30" />
        <div aria-hidden className="pointer-events-none absolute bottom-12 right-0 top-12 hidden w-[34%] rounded-l-[3rem] bg-gradient-to-b from-accent-100/70 to-accent-200/40 lg:block dark:from-accent-500/10 dark:to-accent-500/5" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:py-16 lg:grid-cols-[1.15fr,1fr] lg:gap-14 lg:py-20">
          <div>
            <h1 className="font-display text-[2.1rem] font-extrabold leading-[1.15] tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12] lg:text-[2.6rem] xl:text-[2.85rem] dark:text-white">
              Turn Your Empty Space
              <br />
              into a <span className="text-highlight mt-1">Parking Space</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-slate-600 sm:text-xl dark:text-slate-300">
              List your vacant land or space, rent it out, and earn a steady income.
            </p>
            <ul className="mt-9 grid max-w-md grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700">
              {[
                { icon: IndianRupee, l1: 'Earn', l2: 'Extra Income' },
                { icon: CalendarDays, l1: 'Manage', l2: 'Bookings' },
                { icon: ShieldCheck, l1: 'Verified', l2: '& Secure' },
              ].map(({ icon: Icon, l1, l2 }) => (
                <li key={l1} className="flex flex-col items-center px-2 text-center">
                  <span className="icon-tile h-14 w-14 bg-accent-100 text-accent-700 dark:bg-accent-500/15 dark:text-accent-300">
                    <Icon className="h-7 w-7" />
                  </span>
                  <span className="mt-3 text-sm font-semibold leading-snug text-slate-800 sm:text-[15px] dark:text-slate-100">
                    {l1}
                    <br />
                    {l2}
                  </span>
                </li>
              ))}
            </ul>
            <a href="#lead-form" className="btn-accent mt-10">List Your Space Today <ArrowRight className="h-5 w-5" /></a>
          </div>
          <figure className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="rounded-[1.75rem] bg-white p-2.5 shadow-[0_30px_60px_-20px_rgba(15,23,42,0.35)] ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700">
              <picture>
                <source srcSet="/images/list-space-hero.webp" type="image/webp" />
                <img src="/images/list-space-hero.jpg" alt="Covered parking lot with cars parked in marked bays and an AutoSahay parking sign" width={1254} height={1254} className="block h-auto w-full rounded-[1.25rem]" loading="eager" {...{ fetchpriority: 'high' }} />
              </picture>
            </div>
            <div className="absolute -left-5 top-8 hidden items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/80 sm:flex dark:bg-slate-900 dark:ring-slate-700">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><Sparkles className="h-5 w-5" /></span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">Free to list</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">No setup cost</span>
              </span>
            </div>
            <div className="absolute -right-5 bottom-10 hidden items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/80 sm:flex dark:bg-slate-900 dark:ring-slate-700">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-500/15 dark:text-accent-300"><IndianRupee className="h-5 w-5" /></span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-white">Weekly payouts</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">To your bank or UPI</span>
              </span>
            </div>
          </figure>
        </div>
      </section>

      {/* LEAD FORM (WIZARD) */}
      <section id="lead-form" className="mx-auto max-w-3xl scroll-mt-20 px-4 py-16 sm:py-24">
        <div ref={wizardTop} aria-hidden className="scroll-mt-24" />
        {submitted ? (
          <SuccessCard businessName={submitted.businessName} onReset={() => setSubmitted(null)} />
        ) : (
          <div className="card">
            <div className="rounded-t-2xl border-b border-slate-100 bg-brand-50/40 px-6 py-7 sm:px-8 dark:border-slate-800 dark:bg-brand-500/5">
              <div className="text-center">
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  {!user ? 'Sign in to continue' : step === 1 ? 'You & your business' : 'Your parking space'}
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {!user
                    ? 'A sign-in links your request to an account. The same login opens the vendor panel once your space is live.'
                    : step === 1
                    ? "Owner and business details. Aadhaar is optional and helps us verify faster."
                    : 'The property, slots, pricing and photos. One approval from admin and your listing is live.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 p-6 sm:p-8" noValidate>
              <FormStepper
                steps={LIST_STEPS}
                current={(!user ? 'signin' : step === 1 ? 'details' : 'space') as ListStep}
              />
              {!hydrated ? null : user ? (
                <p className="flex w-fit items-center gap-2 rounded-full bg-accent-50 px-3 py-1.5 text-xs font-semibold text-accent-700 dark:bg-accent-500/10 dark:text-accent-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Signed in as {user.fullName} · {user.email}
                </p>
              ) : (
                <SignInGate returnTo="/list-your-space#lead-form" />
              )}

              <fieldset
                disabled={!user}
                aria-disabled={!user}
                className={cn('space-y-6', !user && 'pointer-events-none select-none opacity-40 grayscale')}
              >
                <div className={cn(step !== 1 && 'hidden')}>
                  <Step1Fields
                    register={register}
                    errors={errors}
                    accountEmail={user?.email}
                    aadharDoc={aadharDoc}
                    onAadharUpload={uploadAadhar}
                    onAadharRemove={() => setAadharDoc(null)}
                    kycOnFile={hasKycOnFile ? {
                      verified:   !!existingKyc?.verifiedAt,
                      hasDoc:     !!existingKyc?.aadharDocUrl,
                      hasNumber:  !!existingKyc?.aadharNumber,
                    } : null}
                  />
                </div>
                <div className={cn(step !== 2 && 'hidden')}>
                  <Step2Fields
                    register={register}
                    errors={errors}
                    watch={watch}
                    setValue={setValue}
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
                    slotGroupsField={slotGroups}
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
                      <ArrowLeft className="h-4 w-4" /> Back to your details
                    </button>
                  ) : <span />}

                  {step === 1 ? (
                    <button type="button" onClick={goToStep2} className="btn-primary justify-center gap-2 py-3 sm:flex-1">
                      Continue to space details <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button type="submit" className="btn-primary justify-center gap-2 py-3 sm:flex-1" disabled={isSubmitting || submit.isPending}>
                      {submit.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : <>Submit request <ArrowRight className="h-4 w-4" /></>}
                    </button>
                  )}
                </div>
              </fieldset>

              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Prefer to talk?{' '}
                <a href={`tel:+91${SUPPORT_PHONE}`} className="font-semibold text-brand-600 hover:underline">Call +91 {SUPPORT_PHONE_DISPLAY}</a>{' '}
                or{' '}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-brand-600 hover:underline">email {SUPPORT_EMAIL}</a>.
              </p>
            </form>
          </div>
        )}
      </section>

      {/* BENEFITS */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <SectionHeader eyebrow="Why partner with us" title="The easiest way to put your bays to work" desc="No setup fee, no long contracts. You stay in control of pricing and bookings, we bring the drivers." />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card group p-6 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand-500/10">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500/15 to-brand-500/5 text-brand-600 ring-1 ring-brand-500/20 transition group-hover:scale-105"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-6 text-base font-semibold leading-snug">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-t border-slate-200/60 bg-slate-50 py-16 sm:py-24 dark:border-slate-800/60 dark:bg-slate-900/40">
        <div className="mx-auto max-w-6xl px-4">
          <SectionHeader eyebrow="Three steps" title="How it works" desc="From first message to your first booking, usually within a day." />
          <ol className="relative mt-12 grid gap-5 sm:grid-cols-3">
            <span aria-hidden className="absolute left-[16%] right-[16%] top-11 hidden h-px bg-gradient-to-r from-brand-200 via-brand-300 to-brand-200 sm:block dark:from-brand-500/20 dark:via-brand-500/40 dark:to-brand-500/20" />
            {STEPS.map((s) => (
              <li key={s.n} className="card relative p-6">
                <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-400 font-display text-lg font-bold text-slate-900 shadow-md shadow-brand-500/30">{s.n}</span>
                <h3 className="mt-6 text-base font-semibold leading-snug">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{s.desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Footer />
      </div>
    </>
  );
};

// ── Shared types for step components ────────────────────────────────────────
type RegisterFn = UseFormRegister<LeadForm>;
type SetValueFn = UseFormSetValue<LeadForm>;
type WatchFn = UseFormWatch<LeadForm>;
type TriggerFn = UseFormTrigger<LeadForm>;
type ErrorsMap = FieldErrors<LeadForm>;

// ── Step 1: Owner + business + KYC ──────────────────────────────────────────
const Step1Fields = ({
  register, errors, accountEmail, aadharDoc, onAadharUpload, onAadharRemove, kycOnFile,
}: {
  register: RegisterFn; errors: ErrorsMap;
  accountEmail: string | undefined;
  aadharDoc: { url: string } | null;
  onAadharUpload: (f: File) => void;
  onAadharRemove: () => void;
  kycOnFile: { verified: boolean; hasDoc: boolean; hasNumber: boolean } | null;
}) => (
  <div className="space-y-6">
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Owner</p>
      <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <Field label="Your full name" error={errors.fullName?.message}>
          <input type="text" className={cn('input mt-1', errors.fullName && 'border-rose-500')} placeholder="Owner / point of contact"
            {...register('fullName', { required: 'Required', minLength: { value: 2, message: 'Too short' } })} />
        </Field>
        {accountEmail ? (
          // Keep the value registered so the submit payload carries it, but hide
          // the input — the account's email is already known.
          <input type="hidden" {...register('email')} />
        ) : (
          <Field label="Email" error={errors.email?.message}>
            <input type="email" className={cn('input mt-1', errors.email && 'border-rose-500')} placeholder="you@example.com"
              {...register('email', { required: 'Required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' } })} />
          </Field>
        )}
        <Field label="Personal phone" error={errors.phone?.message} hint="For our team to reach you">
          <input type="tel" inputMode="numeric" maxLength={10} className={cn('input mt-1', errors.phone && 'border-rose-500')} placeholder="10-digit mobile"
            {...register('phone', {
              required: 'Required', minLength: { value: 10, message: 'Enter a 10-digit number' },
              onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); },
            })} />
        </Field>
      </div>
    </div>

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

    {kycOnFile ? (
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">KYC</p>
        <div className={cn(
          'mt-2 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm',
          kycOnFile.verified
            ? 'border-accent-300 bg-accent-50/60 text-accent-800 dark:border-accent-500/30 dark:bg-accent-500/10 dark:text-accent-200'
            : 'border-amber-300 bg-amber-50/60 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
        )}>
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">
              {kycOnFile.verified ? 'Aadhaar verified · on file' : 'Aadhaar already submitted'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed">
              {kycOnFile.verified
                ? "Your KYC is approved, so this request will reuse it. No need to re-upload."
                : "We already have your Aadhaar from an earlier request. We'll reuse it here."}
            </p>
          </div>
        </div>
        {/* Keep the fields registered but empty so the backend reads KYC from UserKyc. */}
        <input type="hidden" {...register('aadharNumber')} />
      </div>
    ) : (
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">KYC <span className="ml-1 font-normal text-slate-400 normal-case">Optional, helps us verify faster</span></p>
        <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <Field label="Aadhaar number" error={errors.aadharNumber?.message}>
            <input type="tel" inputMode="numeric" maxLength={12} className={cn('input mt-1', errors.aadharNumber && 'border-rose-500')} placeholder="12 digits"
              {...register('aadharNumber', {
                pattern: { value: /^\d{12}$/, message: 'Aadhaar must be 12 digits' },
                onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 12); },
              })} />
          </Field>
          <Field label="Aadhaar document" hint="JPEG, PNG, WebP or PDF · ≤10 MB">
            {aadharDoc ? (
              <div className="mt-1 flex items-center gap-3 rounded-xl border border-accent-300 bg-accent-50/60 px-3 py-2 dark:border-accent-500/30 dark:bg-accent-500/10">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-600" />
                <a href={aadharDoc.url} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-xs font-medium text-accent-700 underline dark:text-accent-300">Uploaded</a>
                <button type="button" onClick={onAadharRemove} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-3.5 w-3.5" /></button>
              </div>
            ) : (
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-500 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900">
                <Upload className="h-4 w-4" />
                Choose file
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onAadharUpload(f); e.target.value = ''; }} />
              </label>
            )}
          </Field>
        </div>
      </div>
    )}
  </div>
);

// ── Step 2: Space + address + photos + slot groups + amenities ──────────────
const Step2Fields = ({
  register, errors, watch, setValue, pincodeState, areaOptions, amenities,
  selectedAmenityIds, toggleAmenity, photos, onPhotoUpload, onPhotoRemove, coords,
  mapsResolveState, slotGroupsField,
}: {
  register: RegisterFn; errors: ErrorsMap; watch: WatchFn; setValue: SetValueFn;
  pincodeState: 'idle' | 'loading' | 'found' | 'error'; areaOptions: string[];
  amenities: Amenity[];
  selectedAmenityIds: Set<string>;
  toggleAmenity: (id: string) => void;
  photos: Photo[]; onPhotoUpload: (f: File) => void; onPhotoRemove: (url: string) => void;
  coords: { lat: number; lng: number } | null;
  mapsResolveState: 'idle' | 'loading' | 'error';
  slotGroupsField: ReturnType<typeof useFieldArray<LeadForm, 'slotGroups'>>;
}) => {
  const slotGroups = watch('slotGroups');
  const addableVehicles = (['TWO_WHEELER', 'FOUR_WHEELER', 'HEAVY'] as VehicleType[]).filter(
    (vt) => !slotGroups.some((g) => g.vehicleType === vt),
  );

  return (
    <div className="space-y-6">
      {/* ── Space identity ── */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">About your space</p>
        <div className="mt-2 grid gap-x-5 gap-y-5 sm:grid-cols-2">
          <Field label="Space name" error={errors.spaceName?.message} hint="Shown on the listing" className="sm:col-span-2">
            <input type="text" className={cn('input mt-1', errors.spaceName && 'border-rose-500')} placeholder="e.g. Cyber Towers Parking"
              {...register('spaceName', { required: 'Required', minLength: { value: 2, message: 'Too short' } })} />
          </Field>
        </div>
      </div>

      {/* ── Location ── */}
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
                <li>Tap <b>Share</b> → <b>Copy link</b> (app) or copy the URL from the browser address bar.</li>
                <li>Paste it above. Both the short share link and the full URL work &mdash; coordinates fill in automatically.</li>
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

      {/* ── Slot groups ── */}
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
                      {...register(`slotGroups.${i}.count`, { required: 'Required', min: { value: 1, message: '≥ 1' } })} />
                  </Field>
                  <Field label="Hourly ₹" hint="Optional">
                    <input type="number" min={0} className="input mt-1" placeholder="e.g. 30" {...register(`slotGroups.${i}.hourly`)} />
                  </Field>
                  <Field label="Daily ₹" hint="Optional">
                    <input type="number" min={0} className="input mt-1" placeholder="e.g. 150" {...register(`slotGroups.${i}.daily`)} />
                  </Field>
                  <Field label="Monthly ₹" hint="Optional">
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

      {/* ── Amenities ── */}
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

      {/* ── Photos ── */}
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

      {/* ── Description + notes ── */}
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

// ── Shared helpers ──────────────────────────────────────────────────────────
const SectionHeader = ({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) => (
  <div className="max-w-2xl">
    <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">{eyebrow}</p>
    <h2 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight sm:text-[2rem]">{title}</h2>
    {desc && <p className="mt-4 text-base leading-relaxed text-slate-500 dark:text-slate-400">{desc}</p>}
  </div>
);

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

/** Read-only field whose value comes from the pincode lookup. */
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

const SuccessCard = ({ businessName, onReset }: { businessName: string; onReset: () => void }) => (
  <div className="card p-8 text-center sm:p-10">
    <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-100 text-accent-600 dark:bg-accent-500/15 dark:text-accent-300">
      <CheckCircle2 className="h-9 w-9" />
    </span>
    <h2 className="mt-5 font-display text-2xl font-bold sm:text-3xl">Request submitted</h2>
    <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-500 sm:text-base dark:text-slate-400">
      Thanks for sharing <b className="text-slate-700 dark:text-slate-200">{businessName}</b>. Our team will review the
      details and reach out by call or email with next steps, usually within 24 hours.
    </p>

    <div className="mx-auto mt-7 max-w-md rounded-2xl border border-brand-200 bg-brand-50/60 p-5 text-left dark:border-brand-500/30 dark:bg-brand-500/10">
      <div className="flex items-start gap-3">
        <span className="icon-tile h-10 w-10 shrink-0 bg-white text-brand-600 ring-1 ring-brand-200 dark:bg-slate-900 dark:ring-slate-700">
          <Building2 className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Track this request from the vendor panel</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Sign in with your same email at the vendor panel to see your request's status. Once admin approves, your listing goes live automatically.
          </p>
        </div>
      </div>
      <a href={VENDOR_URL} target="_blank" rel="noopener noreferrer" className="btn-primary mt-4 w-full justify-center gap-2">
        Open vendor panel <ExternalLink className="h-4 w-4" />
      </a>
    </div>

    <div className="mx-auto mt-6 grid max-w-md gap-2 sm:grid-cols-2">
      <a href={`tel:+91${SUPPORT_PHONE}`} className="inline-flex items-center justify-center gap-2 rounded-xl border border-accent-500/30 bg-accent-50 px-4 py-2.5 text-sm font-semibold text-accent-700 transition hover:bg-accent-100 dark:border-accent-500/20 dark:bg-accent-500/10 dark:text-accent-300">
        <Phone className="h-4 w-4" /> Call us anytime
      </a>
      <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-500/30 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-100 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-300">
        <Mail className="h-4 w-4" /> Email us
      </a>
    </div>

    <div className="mt-6 flex items-center justify-center gap-3 text-xs">
      <button type="button" onClick={onReset} className="text-brand-600 hover:underline">Submit another property</button>
      <span className="text-slate-300">·</span>
      <Link to="/" className="text-slate-500 hover:text-brand-600">Back to home</Link>
    </div>

    <p className="mt-3 text-[11px] text-slate-400">Powered by {BRAND_NAME}</p>
  </div>
);

// Suppress unused-import warnings for icons used only in JSX destructures above.
void MapPin;
