import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, Bike, Car, CheckCircle2, Gift, IndianRupee, Loader2, Pencil,
  Truck, UserCheck, UserPlus, UserRound,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton,
  TextField, Select, FormRow,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { errMsg } from '@/lib/qrCallingFormat';
import { digits10, isPhone10, phoneInputProps } from '@/lib/phone';
import { useAdminQrPrice } from '@/pages/QrSettingsPage';

const STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'review', label: 'Review' },
  { key: 'payment', label: 'Payment' },
] as const;
type Step = (typeof STEPS)[number]['key'];

const PAID_SOURCES = [
  { value: 'OFFLINE_SALE', label: 'Offline sale' },
  { value: 'SUPPORT', label: 'Customer support' },
  { value: 'CAMPAIGN', label: 'Promotion / campaign' },
  { value: 'INFLUENCER', label: 'Influencer' },
  { value: 'OTHER', label: 'Other' },
] as const;

const FREE_REASONS = [
  { value: 'CAMPAIGN', label: 'Promotion / campaign' },
  { value: 'INFLUENCER', label: 'Influencer' },
  { value: 'SUPPORT', label: 'Customer support' },
  { value: 'OTHER', label: 'Other' },
] as const;

type Channel = 'INFLUENCER' | 'CAMPAIGN' | 'SUPPORT' | 'OFFLINE_SALE' | 'OTHER';
type Method = 'UPI' | 'CASH' | 'BANK_TRANSFER' | 'OTHER';

const METHOD_LABEL: Record<Method, string> = { UPI: 'UPI', CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', OTHER: 'Other' };

interface LookupResult {
  customer: { id: string; fullName: string; email: string; phone: string | null; orderCount: number } | null;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

const Stepper = ({ current }: { current: Step }) => {
  const idx = STEPS.findIndex((s) => s.key === current);
  return (
    <Stack direction="row" alignItems="center" sx={{ mx: 'auto', mb: 4, maxWidth: 400 }}>
      {STEPS.map((s, i) => {
        const past = i < idx;
        const active = i === idx;
        return (
          <Box key={s.key} sx={{ display: 'flex', alignItems: 'center', flex: i === STEPS.length - 1 ? 0 : 1 }}>
            <Stack alignItems="center" spacing={0.5}>
              <Box sx={{
                width: 32, height: 32, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: '0.75rem',
                bgcolor: past ? 'success.main' : active ? 'primary.main' : 'background.paper',
                color: past || active ? 'white' : 'text.disabled',
                border: '2px solid',
                borderColor: past ? 'success.main' : active ? 'primary.main' : 'divider',
              }}>
                {past ? <CheckCircle2 size={16} /> : i + 1}
              </Box>
              <Typography variant="caption" fontWeight={700}
                sx={{
                  whiteSpace: 'nowrap',
                  color: active ? 'primary.dark' : past ? 'success.main' : 'text.disabled',
                }}
              >
                {s.label}
              </Typography>
            </Stack>
            {i < STEPS.length - 1 && (
              <Box sx={{
                flex: 1, height: 2, borderRadius: 1, mx: 1, mb: 2.5,
                bgcolor: past ? 'success.main' : 'divider',
              }} />
            )}
          </Box>
        );
      })}
    </Stack>
  );
};

const Line = ({ label, value }: { label: string; value: string }) => (
  <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.75 }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography variant="body2" fontWeight={500} textAlign="right">{value}</Typography>
  </Stack>
);

const Option = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <Box
    component="button"
    type="button"
    onClick={onClick}
    aria-pressed={active}
    sx={{
      width: '100%',
      textAlign: 'left',
      p: 2,
      borderRadius: 2,
      border: '2px solid',
      borderColor: active ? 'primary.main' : 'divider',
      bgcolor: active ? 'primary.lighter' : 'background.paper',
      cursor: 'pointer',
      transition: 'all 120ms',
      '&:hover': { borderColor: active ? 'primary.main' : 'text.disabled' },
    }}
  >
    {children}
  </Box>
);

const NewStickerOrderPageBody = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('details');
  const [tried, setTried] = useState(false);

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [vehicleType, setVehicleType] = useState<'CAR' | 'BIKE'>('CAR');
  const [plateNumber, setPlateNumber] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [ownerName, setOwnerName] = useState('');

  const [pincode, setPincode] = useState('');
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [areaOptions, setAreaOptions] = useState<string[]>([]);
  const [area, setArea] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [note, setNote] = useState('');

  const [paid, setPaid] = useState<boolean | null>(null);
  const [paidSource, setPaidSource] = useState<Channel>('OFFLINE_SALE');
  const { data: currentPrice } = useAdminQrPrice();
  const [amount, setAmount] = useState('');
  useEffect(() => { if (currentPrice !== undefined) setAmount((a) => a || String(currentPrice)); }, [currentPrice]);
  const [method, setMethod] = useState<Method>('UPI');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(todayISO());
  const [freeReason, setFreeReason] = useState<Channel>('CAMPAIGN');
  const [freeNote, setFreeNote] = useState('');

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const lookup = useQuery<LookupResult>({
    queryKey: ['admin-qr-customer-lookup', email.trim().toLowerCase()],
    queryFn: async () => (await api.get('/admin/qr/customers/lookup', { params: { email: email.trim() } })).data,
    enabled: emailOk,
    staleTime: 30_000,
  });
  const existing = emailOk ? lookup.data?.customer ?? null : null;
  useEffect(() => {
    if (!existing) return;
    setFullName((v) => v || existing.fullName);
    setCustomerPhone((v) => v || digits10(existing.phone ?? ''));
  }, [existing]);

  const lastPin = useRef('');
  const [pinState, setPinState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  useEffect(() => {
    const p = pincode.replace(/\D/g, '');
    if (p.length !== 6) {
      lastPin.current = '';
      setState(''); setDistrict(''); setCity('');
      setAreaOptions([]); setArea('');
      setPinState('idle');
      return;
    }
    if (p === lastPin.current) return;
    lastPin.current = p;
    setPinState('loading');
    setState(''); setDistrict(''); setCity('');
    setAreaOptions([]);
    setArea('');
    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (!data?.state) throw new Error('not found');
        setCity(data.city ?? '');
        setState(data.state ?? '');
        setDistrict(data.district ?? '');
        const places = Array.isArray(data.places) ? data.places : [];
        const names: string[] = places.length ? places.map((pl: { name: string }) => pl.name) : [data.area].filter(Boolean);
        setAreaOptions(names);
        if (names.length === 1) setArea(names[0]);
        setPinState('found');
      })
      .catch(() => { setState(''); setDistrict(''); setCity(''); setPinState('error'); });
  }, [pincode]);

  const detailErrors = {
    email: !emailOk ? 'Enter a valid email' : undefined,
    fullName: fullName.trim().length < 2 ? 'Enter the customer name' : undefined,
    customerPhone: customerPhone && !isPhone10(customerPhone) ? 'Enter a 10-digit mobile number' : undefined,
    plateNumber: plateNumber.trim().length < 4 ? 'Enter the vehicle number' : undefined,
    contactPhone: !isPhone10(contactPhone) ? 'Enter the number to ring' : undefined,
    ownerName: ownerName.trim().length < 2 ? 'Enter the name' : undefined,
    pincode: !/^\d{6}$/.test(pincode) ? 'Enter a valid 6-digit pincode' : undefined,
    state: state.trim().length < 2 ? 'Enter a valid pincode' : undefined,
    city: city.trim().length < 2 ? 'Enter a valid pincode' : undefined,
    area: areaOptions.length > 0 && !area ? 'Select the locality' : undefined,
    addressLine: addressLine.trim().length < 3 ? 'Required' : undefined,
  };
  const detailsValid = Object.values(detailErrors).every((e) => !e);
  const e = (k: keyof typeof detailErrors) => (tried ? detailErrors[k] : undefined);

  const paymentValid = paid === false || (paid === true && Number(amount) > 0 && !!paidOn);

  const fullAddress = [addressLine, area, city, state].filter((x) => x.trim()).join(', ') + (pincode ? `, ${pincode}` : '');

  const create = useMutation({
    mutationFn: async () =>
      (await api.post<{ orderId: string; status: string }>('/admin/qr/orders', {
        channel: paid ? paidSource : freeReason,
        customer: { email: email.trim(), fullName: fullName.trim(), phone: customerPhone || undefined },
        vehicle: { vehicleType, plateNumber: plateNumber.trim(), contactPhone, ownerName: ownerName.trim() },
        addressLine: [addressLine.trim(), area.trim()].filter(Boolean).join(', '),
        city: city.trim(),
        state: state.trim(),
        pincode,
        note: note.trim() || undefined,
        payment: paid
          ? { mode: 'OFFLINE', amount: Number(amount), method, reference: reference.trim() || undefined, paidOn }
          : { mode: 'COMPLIMENTARY', reason: freeNote.trim() || undefined },
      })).data,
    onSuccess: (data) => navigate('/sticker-orders', { state: { createdOrderId: data.orderId } }),
  });

  const goReview = () => {
    setTried(true);
    if (detailsValid) { setStep('review'); window.scrollTo({ top: 0 }); }
  };

  return (
    <Box sx={{ p: 3 }}>
      <DsButton
        component={Link} to="/sticker-orders"
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        sx={{ ml: -1 }}
      >
        Back to Sticker Orders
      </DsButton>

      <Box sx={{ mx: 'auto', mt: 2, maxWidth: 768 }}>
        <Box sx={{ mb: 3, textAlign: 'center' }}>
          <Typography variant="h3" fontWeight={700}>New sticker order</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Same details as the website order form. The customer gets 2 identical stickers.
          </Typography>
        </Box>

        <Stepper current={step} />

        {step === 'details' && (
          <DsCard>
            <Stack spacing={3}>
              <Box>
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1.5 }}>
                  <UserRound size={16} />
                  <Typography variant="subtitle2" fontWeight={700}>Customer account</Typography>
                </Stack>
                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={4}>
                    <FormRow label="Email" error={e('email')}>
                      <TextField fullWidth type="email" value={email}
                        onChange={(ev) => setEmail(ev.target.value)}
                        placeholder="name@example.com" error={!!e('email')}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <FormRow label="Full name" error={e('fullName')}>
                      <TextField fullWidth value={fullName}
                        onChange={(ev) => setFullName(ev.target.value)} error={!!e('fullName')}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <FormRow label={<>Mobile <Typography component="span" variant="caption" color="text.disabled">(optional)</Typography></>}
                      error={e('customerPhone')}
                    >
                      <TextField fullWidth {...phoneInputProps} value={customerPhone}
                        onChange={(ev) => setCustomerPhone(digits10(ev.target.value))}
                        placeholder="10-digit mobile" error={!!e('customerPhone')}
                      />
                    </FormRow>
                  </Grid>
                </Grid>
                {emailOk && (
                  <Box sx={{
                    mt: 1.5, px: 1.5, py: 1, borderRadius: 1,
                    bgcolor: existing ? 'success.lighter' : 'action.hover',
                  }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      {lookup.isFetching ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <Typography variant="caption">Checking for an existing account...</Typography>
                        </>
                      ) : existing ? (
                        <>
                          <UserCheck size={14} color="var(--mui-palette-success-dark, #047857)" />
                          <Typography variant="caption" color="success.dark">
                            Existing customer: <b>{existing.fullName}</b>, {existing.orderCount} previous order{existing.orderCount === 1 ? '' : 's'}. The order is added to their account.
                          </Typography>
                        </>
                      ) : (
                        <>
                          <UserPlus size={14} />
                          <Typography variant="caption">
                            New customer. An account is created, and they can sign in with Google on this email to see the order.
                          </Typography>
                        </>
                      )}
                    </Stack>
                  </Box>
                )}
              </Box>

              <Box sx={{ pt: 2.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1.5 }}>
                  <Car size={16} />
                  <Typography variant="subtitle2" fontWeight={700}>Your vehicle</Typography>
                </Stack>
                <Stack spacing={1.5}>
                  <FormRow label="This sticker is for a">
                    <Grid container spacing={1}>
                      {([['CAR', 'Car', Car], ['BIKE', 'Bike', Bike]] as const).map(([v, label, Icon]) => {
                        const active = vehicleType === v;
                        return (
                          <Grid item xs={6} key={v}>
                            <Box
                              component="button" type="button"
                              onClick={() => setVehicleType(v)}
                              sx={{
                                width: '100%', py: 1, px: 1.5, cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1,
                                borderRadius: 1.5, border: '2px solid',
                                borderColor: active ? 'primary.main' : 'divider',
                                bgcolor: active ? 'primary.lighter' : 'background.paper',
                                color: active ? 'primary.dark' : 'text.secondary',
                                fontWeight: 600, fontSize: '0.875rem',
                              }}
                            >
                              <Icon size={16} /> {label}
                            </Box>
                          </Grid>
                        );
                      })}
                    </Grid>
                  </FormRow>
                  <FormRow label="Number plate" error={e('plateNumber')}>
                    <TextField fullWidth placeholder="AP16HJ7956"
                      InputProps={{ sx: { fontFamily: 'monospace', letterSpacing: '0.04em', textTransform: 'uppercase' } }}
                      value={plateNumber} error={!!e('plateNumber')}
                      onChange={(ev) => setPlateNumber(ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                    />
                  </FormRow>
                  <FormRow label="Contact number" error={e('contactPhone')}>
                    <TextField fullWidth {...phoneInputProps}
                      placeholder="10-digit number that rings when someone scans the QR"
                      value={contactPhone} error={!!e('contactPhone')}
                      onChange={(ev) => setContactPhone(digits10(ev.target.value))}
                    />
                  </FormRow>
                  <FormRow label="Name" error={e('ownerName')}
                    hint={!e('ownerName') ? 'The name and contact number are also used for delivery.' : undefined}
                  >
                    <TextField fullWidth value={ownerName}
                      onChange={(ev) => setOwnerName(ev.target.value)} error={!!e('ownerName')}
                    />
                  </FormRow>
                </Stack>
              </Box>

              <Box sx={{ pt: 2.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1.5 }}>
                  <Truck size={16} />
                  <Typography variant="subtitle2" fontWeight={700}>Shipping address</Typography>
                </Stack>
                <Stack spacing={1.5}>
                  <FormRow label="Pincode" error={e('pincode')}
                    hint={pinState === 'error' ? 'Pincode not found. Check it and try again.'
                      : pinState === 'idle' ? 'Enter the pincode first, state, district and city fill in automatically.' : undefined}
                  >
                    <Box sx={{ position: 'relative', width: 144 }}>
                      <TextField fullWidth placeholder="6-digit pincode"
                        inputProps={{ inputMode: 'numeric', maxLength: 6 }}
                        value={pincode} error={!!e('pincode')}
                        onChange={(ev) => setPincode(ev.target.value.replace(/\D/g, ''))}
                      />
                      {pinState === 'loading' && (
                        <Loader2 className="animate-spin" size={16} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      )}
                      {pinState === 'found' && (
                        <CheckCircle2 size={16} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#10b981' }} />
                      )}
                    </Box>
                  </FormRow>
                  <Grid container spacing={1.5}>
                    <Grid item xs={4}>
                      <FormRow label="Country">
                        <TextField fullWidth disabled value="India" />
                      </FormRow>
                    </Grid>
                    <Grid item xs={4}>
                      <FormRow label={<>State <Typography component="span" variant="caption" color="text.disabled">(auto)</Typography></>}
                        error={e('state')}
                      >
                        <TextField fullWidth disabled value={state} />
                      </FormRow>
                    </Grid>
                    <Grid item xs={4}>
                      <FormRow label={<>District <Typography component="span" variant="caption" color="text.disabled">(auto)</Typography></>}>
                        <TextField fullWidth disabled value={district} />
                      </FormRow>
                    </Grid>
                  </Grid>
                  <FormRow label={<>City / Town <Typography component="span" variant="caption" color="text.disabled">(auto)</Typography></>}
                    error={e('city')}
                  >
                    <TextField fullWidth disabled value={city} />
                  </FormRow>
                  {areaOptions.length > 0 && (
                    <FormRow label={<>Locality <Typography component="span" variant="caption" color="text.disabled">({areaOptions.length} found for this pincode)</Typography></>}
                      error={e('area')}
                    >
                      <Select
                        fullWidth value={area}
                        onChange={(v) => setArea(String(v))}
                        options={[
                          { value: '', label: 'Select the locality...' },
                          ...areaOptions.map((n) => ({ value: n, label: n })),
                        ]}
                      />
                    </FormRow>
                  )}
                  <FormRow label="House / Flat no., Street" error={e('addressLine')}>
                    <TextField fullWidth
                      placeholder="e.g. Flat 302, Sai Residency, 4th Cross"
                      value={addressLine} error={!!e('addressLine')}
                      onChange={(ev) => setAddressLine(ev.target.value)}
                    />
                  </FormRow>
                  <FormRow label={<>Note <Typography component="span" variant="caption" color="text.disabled">(optional)</Typography></>}>
                    <TextField fullWidth
                      placeholder="Landmark, delivery instructions, etc."
                      value={note} onChange={(ev) => setNote(ev.target.value)}
                    />
                  </FormRow>
                </Stack>
              </Box>

              {tried && !detailsValid && (
                <Typography variant="body2" color="error.main">Fix the highlighted fields to continue.</Typography>
              )}
              <DsButton fullWidth onClick={goReview}>Review order</DsButton>
            </Stack>
          </DsCard>
        )}

        {step === 'review' && (
          <DsCard>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>Review the order</Typography>
              <DsButton variant="text" tone="primary" size="small"
                startIcon={<Pencil size={13} />}
                onClick={() => setStep('details')}
              >
                Edit
              </DsButton>
            </Stack>
            <Box sx={{ '& > * + *': { borderTop: '1px solid', borderColor: 'divider' } }}>
              <Line label="Customer" value={`${fullName} · ${email.trim()}`} />
              <Line label="Vehicle" value={vehicleType === 'BIKE' ? 'Bike' : 'Car'} />
              <Line label="Number plate" value={plateNumber} />
              <Line label="Contact number" value={contactPhone} />
              <Line label="Name" value={ownerName} />
              <Line label="Deliver to" value={`${ownerName} · ${contactPhone}`} />
              <Line label="Address" value={fullAddress} />
              {note.trim() && <Line label="Note" value={note} />}
              <Line label="In the pack" value="2 identical QR stickers" />
            </Box>
            <DsButton fullWidth onClick={() => setStep('payment')} sx={{ mt: 2.5 }}>
              Continue to payment
            </DsButton>
          </DsCard>
        )}

        {step === 'payment' && (
          <DsCard>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>Payment</Typography>
              <DsButton variant="text" tone="primary" size="small" onClick={() => setStep('review')}>
                Back to review
              </DsButton>
            </Stack>

            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={6}>
                <Option active={paid === true} onClick={() => setPaid(true)}>
                  <IndianRupee size={20} color="var(--mui-palette-success-dark, #047857)" />
                  <Typography variant="body2" fontWeight={700} sx={{ mt: 1 }}>Mark as paid</Typography>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
                    Money received offline. Counts in revenue like a website payment.
                  </Typography>
                </Option>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Option active={paid === false} onClick={() => setPaid(false)}>
                  <Gift size={20} color="#7c3aed" />
                  <Typography variant="body2" fontWeight={700} sx={{ mt: 1 }}>Not paid</Typography>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
                    Given free, for a promotion, influencer or support case. Counts as ₹0.
                  </Typography>
                </Option>
              </Grid>
            </Grid>

            {paid === true && (
              <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1.5, mb: 2 }}>
                <Grid container spacing={1.5}>
                  <Grid item xs={12} sm={6}>
                    <FormRow label="Amount received (₹)">
                      <TextField fullWidth type="number" inputProps={{ min: 1 }}
                        value={amount} onChange={(ev) => setAmount(ev.target.value)}
                        error={!(Number(amount) > 0)}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormRow label="Paid on">
                      <TextField fullWidth type="date" inputProps={{ max: todayISO() }}
                        value={paidOn} onChange={(ev) => setPaidOn(ev.target.value)}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormRow label="Payment method">
                      <Select fullWidth value={method}
                        onChange={(v) => setMethod(v as Method)}
                        options={(Object.keys(METHOD_LABEL) as Method[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormRow label={<>Reference <Typography component="span" variant="caption" color="text.disabled">(optional)</Typography></>}>
                      <TextField fullWidth
                        placeholder="UPI transaction ID or receipt no."
                        value={reference} onChange={(ev) => setReference(ev.target.value)}
                      />
                    </FormRow>
                  </Grid>
                  <Grid item xs={12}>
                    <FormRow label="Order source">
                      <Stack direction="row" spacing={0.75} flexWrap="wrap">
                        {PAID_SOURCES.map((s) => {
                          const active = paidSource === s.value;
                          return (
                            <DsButton key={s.value}
                              size="small"
                              variant={active ? 'solid' : 'outline'}
                              tone={active ? 'primary' : 'neutral'}
                              onClick={() => setPaidSource(s.value)}
                            >
                              {s.label}
                            </DsButton>
                          );
                        })}
                      </Stack>
                    </FormRow>
                  </Grid>
                </Grid>
              </Box>
            )}

            {paid === false && (
              <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1.5, mb: 2 }}>
                <Stack spacing={1.5}>
                  <FormRow label="Reason">
                    <Stack direction="row" spacing={0.75} flexWrap="wrap">
                      {FREE_REASONS.map((r) => {
                        const active = freeReason === r.value;
                        return (
                          <DsButton key={r.value}
                            size="small"
                            variant={active ? 'solid' : 'outline'}
                            tone={active ? 'primary' : 'neutral'}
                            onClick={() => setFreeReason(r.value)}
                          >
                            {r.label}
                          </DsButton>
                        );
                      })}
                    </Stack>
                  </FormRow>
                  <FormRow label={<>Details <Typography component="span" variant="caption" color="text.disabled">(optional)</Typography></>}>
                    <TextField fullWidth
                      placeholder="e.g. Diwali campaign, creator name, ticket number"
                      value={freeNote} onChange={(ev) => setFreeNote(ev.target.value)}
                    />
                  </FormRow>
                </Stack>
              </Box>
            )}

            {create.isError && (
              <Typography variant="body2" color="error.main" sx={{ mb: 1 }}>
                {errMsg(create.error, 'Could not create the order')}
              </Typography>
            )}
            <DsButton fullWidth
              disabled={!paymentValid || create.isPending}
              startIcon={create.isPending
                ? <Loader2 size={14} className="animate-spin" />
                : <CheckCircle2 size={14} />}
              onClick={() => create.mutate()}
            >
              {create.isPending ? 'Creating order...'
                : paid === true ? `Create order · ₹${Number(amount) || 0} paid`
                : paid === false ? 'Create order · not paid'
                : 'Choose paid or not paid'}
            </DsButton>
            <Typography variant="caption" color="text.disabled" display="block" textAlign="center" sx={{ mt: 1 }}>
              The order is confirmed and appears in Sticker Orders and in the customer's account.
            </Typography>
          </DsCard>
        )}
      </Box>
    </Box>
  );
};

export default function NewStickerOrderPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <NewStickerOrderPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
