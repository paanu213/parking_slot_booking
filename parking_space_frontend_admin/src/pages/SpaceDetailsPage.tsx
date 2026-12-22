import { useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Building2, MapPin, Layers, CalendarCheck, IndianRupee,
  Percent, CheckCircle2, XCircle, Clock, Pencil, Hash, Navigation, Sparkles,
  User, Phone, Mail, Store, Image as ImageIcon, ExternalLink,
  LayoutGrid, Camera, ListChecks, Receipt, Bike, Car, Truck,
  ShieldCheck, FileText, Plus,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton, StatCard, StatusChip,
  TextField, Select, FormRow, DataTable, type ColumnDef,
  Modal,
  Stack, Box, Typography, Grid, Skeleton, Tabs, Tab, Avatar,
} from '@ps/ui/mui';
import { Dialog, DialogContent, DialogActions } from '@mui/material';
import { api } from '@/lib/api';
import { PendingChanges } from '@/components/PendingChanges';
import { KycSection } from '@/components/KycSection';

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

const VT_ICON: Record<string, typeof Bike> = {
  TWO_WHEELER: Bike,
  FOUR_WHEELER: Car,
  HEAVY: Truck,
};

type TabKey = 'overview' | 'slots' | 'bookings' | 'photos';
const TABS: { key: TabKey; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'slots',    label: 'Slots',    icon: ListChecks },
  { key: 'bookings', label: 'Bookings', icon: Receipt },
  { key: 'photos',   label: 'Photos',   icon: Camera },
];

const DetailRow = ({
  label, value, mono, multi,
}: {
  icon?: React.ReactNode;
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  multi?: boolean;
}) => {
  if (value == null || value === '') return null;
  return (
    <Box>
      <Typography variant="caption"
        sx={{ color: 'text.disabled', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem', fontWeight: 600 }}
      >
        {label}
      </Typography>
      <Box sx={{ minWidth: 0, wordBreak: 'break-word', mt: 0.25 }}>
        {typeof value === 'string' ? (
          <Typography variant="body2" color="text.primary"
            sx={{ fontWeight: 500, ...(mono ? { fontFamily: 'monospace', fontSize: '0.8rem' } : {}) }}
          >
            {value}
          </Typography>
        ) : value}
      </Box>
    </Box>
  );
};

const SlotManageRow = ({ slot, spaceId }: { slot: any; spaceId: string }) => {
  const qc = useQueryClient();
  // Prefix invalidate — spaceId here is the display ID from the URL, while
  // the cache may also hold a CUID-keyed entry if the user ever landed on
  // this page via the CUID. Prefix catches both.
  const invalidate = () => qc.invalidateQueries({ queryKey: ['space-details'] });
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState(slot.code);
  const [vehicleType, setVehicleType] = useState(slot.vehicleType === 'CAR' ? 'FOUR_WHEELER' : slot.vehicleType);
  const [hourly, setHourly] = useState(String(slot.hourlyPrice));
  const [daily,   setDaily]   = useState(slot.dailyPrice   != null ? String(slot.dailyPrice)   : '');
  const [monthly, setMonthly] = useState(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/slots/${slot.id}`, {
      code: code.trim(), vehicleType,
      hourlyPrice: Number(hourly),
      dailyPrice:   daily.trim()   === '' ? null : Number(daily),
      monthlyPrice: monthly.trim() === '' ? null : Number(monthly),
    }),
    onSuccess: () => { invalidate(); setEditing(false); },
  });
  const toggle = useMutation({
    mutationFn: () => api.patch(`/admin/slots/${slot.id}/status`, { status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: invalidate,
  });

  const Icon = VT_ICON[slot.vehicleType] ?? Car;

  return (
    <Box sx={{
      border: '1px solid', borderColor: 'divider', borderRadius: 1.5,
      transition: 'border-color 150ms, box-shadow 150ms',
      '&:hover': { borderColor: 'primary.light', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
    }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between"
        spacing={1} flexWrap="wrap" sx={{ px: 1.5, py: 1 }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
          <Box sx={{
            width: 32, height: 32, borderRadius: 1,
            bgcolor: slot.status === 'ACTIVE' ? 'primary.lighter' : 'action.hover',
            color: slot.status === 'ACTIVE' ? 'primary.dark' : 'text.disabled',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Icon size={16} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" alignItems="baseline" spacing={1}>
              <Typography component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.95rem' }}>
                {slot.code}
              </Typography>
              <Typography component="span" variant="caption" color="text.secondary">
                {VT_LABELS[slot.vehicleType] ?? slot.vehicleType}
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.disabled" display="block">
              {fmtINR(Number(slot.hourlyPrice))}/hr
              {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && <> · {fmtINR(Number(slot.dailyPrice))}/day</>}
              {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && <> · {fmtINR(Number(slot.monthlyPrice))}/mo</>}
            </Typography>
          </Box>
        </Stack>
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
            <Grid item xs={12} sm={6} md={2.4}>
              <TextField size="small" fullWidth label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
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
            <Grid item xs={6} sm={4} md={2.4}>
              <TextField size="small" fullWidth type="number" label="Hourly ₹" value={hourly} onChange={(e) => setHourly(e.target.value)} />
            </Grid>
            <Grid item xs={6} sm={4} md={2.4}>
              <TextField size="small" fullWidth type="number" label="Daily ₹" placeholder="Optional" value={daily} onChange={(e) => setDaily(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={4} md={2.4}>
              <TextField size="small" fullWidth type="number" label="Monthly ₹" placeholder="Optional" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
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

const PAYMENT_METHODS = [
  { value: 'CASH',        label: 'Cash'        },
  { value: 'UPI',         label: 'UPI'         },
  { value: 'CARD_DEBIT',  label: 'Debit Card'  },
  { value: 'CARD_CREDIT', label: 'Credit Card' },
  { value: 'NETBANKING',  label: 'Net Banking' },
];

const MONTHLY_PASS_MS = 30 * 24 * 60 * 60 * 1000;
const DAILY_PASS_MS   = 24 * 60 * 60 * 1000;

const HOURS   = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

// Scroll-column shared by hours and minutes
const TimeCol = ({
  items, selected, onSelect, disabledBefore,
}: {
  items: string[];
  selected: string;
  onSelect: (v: string) => void;
  disabledBefore?: string; // items strictly before this value are disabled
}) => (
  <Box sx={{
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    overflowY: 'auto', maxHeight: 240, px: 1,
    '&::-webkit-scrollbar': { width: 4 },
    '&::-webkit-scrollbar-thumb': { borderRadius: 2, bgcolor: 'divider' },
  }}>
    {items.map((item) => {
      const disabled = !!(disabledBefore && item < disabledBefore);
      const active   = item === selected;
      return (
        <Box
          key={item}
          onClick={() => !disabled && onSelect(item)}
          sx={{
            width: 56, height: 44, display: 'flex', alignItems: 'center',
            justifyContent: 'center', borderRadius: 2, mb: 0.5,
            cursor: disabled ? 'not-allowed' : 'pointer',
            bgcolor: active ? 'primary.main' : 'transparent',
            color: disabled ? 'text.disabled' : active ? 'primary.contrastText' : 'text.primary',
            fontWeight: active ? 700 : 400,
            fontSize: '1.1rem',
            transition: 'background 0.15s',
            '&:hover': { bgcolor: disabled ? 'transparent' : active ? 'primary.dark' : 'action.hover' },
          }}
        >
          {item}
        </Box>
      );
    })}
  </Box>
);

// Android-style time picker dialog
const ClockTimePicker = ({
  value, onChange, minTime, label,
}: {
  value: string;      // "HH:mm" or ""
  onChange: (v: string) => void;
  minTime?: string;   // "HH:mm" — values at or before this are disabled
  label: string;
}) => {
  const [open, setOpen] = useState(false);
  const [hour,   setHour]   = useState(value ? value.slice(0, 2) : '');
  const [minute, setMinute] = useState(value ? value.slice(3, 5) : '');

  // Parse minTime into minHour / minMinute
  const minHour   = minTime ? minTime.slice(0, 2) : '';
  const minMinute = minTime ? minTime.slice(3, 5) : '';

  // Minutes disabled when hour equals the min hour (must pick a later minute)
  const minuteDisabledBefore = hour && minHour && hour === minHour ? minMinute : undefined;

  const displayValue = value
    ? (() => {
        const [h, m] = value.split(':');
        const hNum = Number(h);
        return `${hNum === 0 ? 12 : hNum > 12 ? hNum - 12 : hNum}:${m} ${hNum < 12 ? 'AM' : 'PM'}`;
      })()
    : '';

  const handleOpen = () => {
    setHour(value ? value.slice(0, 2) : '');
    setMinute(value ? value.slice(3, 5) : '');
    setOpen(true);
  };

  const handleOk = () => {
    if (hour && minute) onChange(`${hour}:${minute}`);
    setOpen(false);
  };

  return (
    <>
      <Box
        onClick={handleOpen}
        sx={{
          display: 'flex', alignItems: 'center', gap: 1,
          border: '1px solid', borderColor: 'divider', borderRadius: 1,
          px: 1.5, height: 40, cursor: 'pointer', bgcolor: 'background.paper',
          '&:hover': { borderColor: 'text.primary' },
        }}
      >
        <Clock size={15} color="var(--mui-palette-text-secondary, #666)" />
        <Typography variant="body2" color={displayValue ? 'text.primary' : 'text.disabled'} sx={{ flex: 1 }}>
          {displayValue || `Select ${label}`}
        </Typography>
      </Box>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs">
        <DialogContent sx={{ pb: 0 }}>
          <Typography variant="subtitle2" fontWeight={700} gutterBottom>{label}</Typography>
          <Stack direction="row" alignItems="center" justifyContent="center" spacing={1}>
            <Box sx={{ textAlign: 'center' }}>
              <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.5 }}>Hour</Typography>
              <TimeCol
                items={HOURS}
                selected={hour}
                onSelect={(h) => { setHour(h); if (minute && minuteDisabledBefore && minute < (h === minHour ? minMinute : '00')) setMinute(''); }}
                disabledBefore={minHour || undefined}
              />
            </Box>
            <Typography variant="h4" fontWeight={700} sx={{ pb: 1 }}>:</Typography>
            <Box sx={{ textAlign: 'center' }}>
              <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 0.5 }}>Minute</Typography>
              <TimeCol
                items={MINUTES}
                selected={minute}
                onSelect={setMinute}
                disabledBefore={minuteDisabledBefore}
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <DsButton variant="text" tone="neutral" size="small" onClick={() => setOpen(false)}>Cancel</DsButton>
          <DsButton size="small" disabled={!hour || !minute} onClick={handleOk}>OK</DsButton>
        </DialogActions>
      </Dialog>
    </>
  );
};


const CreateBookingModal = ({
  slots,
  bookings,
  onClose,
}: {
  slots: any[];
  bookings: any[];
  onClose: () => void;
}) => {
  const qc = useQueryClient();

  const activeSlots = useMemo(() => slots.filter((s) => s.status === 'ACTIVE'), [slots]);

  const [slotId,        setSlotId]        = useState(activeSlots[0]?.id ?? '');
  const [guestName,     setGuestName]     = useState('');
  const [guestEmail,    setGuestEmail]    = useState('');
  const [guestPhone,    setGuestPhone]    = useState('');
  const [vehicleNo,     setVehicleNo]     = useState('');
  const [vehicleModel,  setVehicleModel]  = useState('');
  const [bookingType,   setBookingType]   = useState<'HOURLY' | 'DAILY' | 'MONTHLY'>('HOURLY');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  // Split date + time so we can apply native min on each input independently
  const [startDate,     setStartDate]     = useState('');
  const [startTime,     setStartTime]     = useState('');
  const [endDate,       setEndDate]       = useState('');
  const [endTime,       setEndTime]       = useState('');
  const [totalAmount,   setTotalAmount]   = useState('');
  const [err,           setErr]           = useState('');

  // Combined ISO strings used everywhere downstream
  const startAt = startDate && startTime ? `${startDate}T${startTime}` : '';
  const endAt   = endDate   && endTime   ? `${endDate}T${endTime}`     : '';

  // For the end time input: when same day as start, times before startTime are disabled
  // End time is only restricted when end date = start date
  const sameDay    = endDate === startDate && !!startDate;
  const endTimeMin = sameDay && startTime ? startTime : '';

  // End time is invalid when: same day and end time <= start time
  const endTimeInvalid = sameDay && !!endTime && endTime <= startTime;

  // If start changes and now makes the current end invalid, clear end time
  useMemo(() => {
    if (startAt && endAt && endAt <= startAt) { setEndTime(''); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt]);

  // Compute which active slots are already booked for the chosen window
  const bookedSlotIds = useMemo<Set<string>>(() => {
    if (!startAt) return new Set();
    const start = new Date(startAt).getTime();
    let end: number;
    if (bookingType === 'MONTHLY') end = start + MONTHLY_PASS_MS;
    else if (bookingType === 'DAILY') end = start + DAILY_PASS_MS;
    else end = endAt ? new Date(endAt).getTime() : 0;
    if (!end || end <= start) return new Set();

    const occupied = new Set<string>();
    for (const b of bookings) {
      if (b.status !== 'CONFIRMED' && b.status !== 'PENDING_PAYMENT') continue;
      const bStart = new Date(b.startAt).getTime();
      const bEnd   = new Date(b.endAt).getTime();
      if (bStart < end && bEnd > start) occupied.add(b.slotId);
    }
    return occupied;
  }, [startAt, endAt, bookingType, bookings]);

  const selectedSlot = activeSlots.find((s) => s.id === slotId);
  const selectedSlotBooked = bookedSlotIds.has(slotId);

  const create = useMutation({
    mutationFn: () => api.post('/admin/direct-bookings', {
      slotId,
      guestName:          guestName.trim(),
      guestEmail:         guestEmail.trim(),
      guestPhone:         guestPhone.trim() || undefined,
      guestVehicleNumber: vehicleNo.trim()  || undefined,
      guestVehicleModel:  vehicleModel.trim() || undefined,
      bookingType,
      paymentMethod,
      startAt,
      endAt:       bookingType === 'HOURLY' ? endAt : undefined,
      totalAmount: totalAmount.trim() !== '' ? Number(totalAmount) : undefined,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['space-details'] });
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      qc.invalidateQueries({ queryKey: ['vendor-bookings'] });
      onClose();
    },
    onError: (e: any) => setErr(e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Failed to create booking'),
  });

  const canSubmit =
    slotId && !selectedSlotBooked &&
    guestName.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) &&
    startDate && startTime &&
    !endTimeInvalid &&
    (bookingType !== 'HOURLY' || (endDate && endTime && endAt > startAt));

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="sm"
      title="Create Booking"
      subtitle="Direct / walk-in booking — immediately confirmed"
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose}>Cancel</DsButton>
          <DsButton
            startIcon={<Plus size={14} />}
            loading={create.isPending}
            disabled={!canSubmit}
            onClick={() => { setErr(''); create.mutate(); }}
          >
            Create Booking
          </DsButton>
        </>
      }
    >
      <Stack spacing={2}>
        {/* Slot selector */}
        <FormRow label="Slot" required>
          <Select
            fullWidth size="small"
            value={slotId}
            onChange={(v) => setSlotId(String(v))}
            options={activeSlots.map((s) => {
              const vtLabel = s.vehicleType === 'TWO_WHEELER' ? '2-Wheeler' : s.vehicleType === 'FOUR_WHEELER' ? '4-Wheeler' : 'Heavy';
              const prices = [
                `₹${Number(s.hourlyPrice).toLocaleString('en-IN')}/hr`,
                s.dailyPrice && Number(s.dailyPrice) > 0 ? `₹${Number(s.dailyPrice).toLocaleString('en-IN')}/day` : null,
                s.monthlyPrice && Number(s.monthlyPrice) > 0 ? `₹${Number(s.monthlyPrice).toLocaleString('en-IN')}/mo` : null,
              ].filter(Boolean).join(' · ');
              return { value: s.id, label: `${s.code} · ${vtLabel} · ${prices}` };
            })}
          />
          {activeSlots.length === 0 && (
            <Typography variant="caption" color="error.main">No active slots on this space.</Typography>
          )}
        </FormRow>

        {/* Booking type */}
        <FormRow label="Booking Type" required>
          <Stack direction="row" spacing={0.75}>
            {(['HOURLY', 'DAILY', 'MONTHLY'] as const).map((bt) => {
              const hasPrice =
                bt === 'HOURLY'   ? true :
                bt === 'DAILY'    ? (selectedSlot && Number(selectedSlot.dailyPrice)   > 0) :
                                    (selectedSlot && Number(selectedSlot.monthlyPrice) > 0);
              return (
                <DsButton
                  key={bt}
                  size="small"
                  variant={bookingType === bt ? 'solid' : 'outline'}
                  tone={bookingType === bt ? 'primary' : 'neutral'}
                  disabled={!hasPrice}
                  onClick={() => { setBookingType(bt); setEndDate(''); setEndTime(''); }}
                >
                  {bt === 'HOURLY' ? 'Hourly' : bt === 'DAILY' ? 'Daily' : 'Monthly'}
                </DsButton>
              );
            })}
          </Stack>
          {bookingType === 'DAILY' && selectedSlot && Number(selectedSlot.dailyPrice) <= 0 && (
            <Typography variant="caption" color="error.main">This slot has no daily price set.</Typography>
          )}
          {bookingType === 'MONTHLY' && selectedSlot && Number(selectedSlot.monthlyPrice) <= 0 && (
            <Typography variant="caption" color="error.main">This slot has no monthly price set.</Typography>
          )}
        </FormRow>

        {/* Time window */}
        <Grid container spacing={1.5}>
          {/* Start date */}
          <Grid item xs={6} sm={bookingType === 'HOURLY' ? 3 : 6}>
            <FormRow label="Start Date" required>
              <TextField
                fullWidth size="small" type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </FormRow>
          </Grid>
          {/* Start time — clock picker */}
          <Grid item xs={6} sm={bookingType === 'HOURLY' ? 3 : 6}>
            <FormRow label="Start Time" required>
              <ClockTimePicker value={startTime} onChange={setStartTime} label="Start Time" />
            </FormRow>
          </Grid>
          {bookingType === 'HOURLY' && (<>
            {/* End date — min=startDate disables earlier dates in the native picker */}
            <Grid item xs={6} sm={3}>
              <FormRow label="End Date" required>
                <TextField
                  fullWidth size="small" type="date"
                  value={endDate}
                  inputProps={{ min: startDate || undefined }}
                  onChange={(e) => {
                    const d = e.target.value;
                    setEndDate(d);
                    // If user picks end date same as start day but already has an
                    // earlier end time selected, clear the time so they re-pick
                    if (d === startDate && endTime && endTime <= startTime) setEndTime('');
                  }}
                  InputLabelProps={{ shrink: true }}
                />
              </FormRow>
            </Grid>
            {/* End time — clock picker; minTime enforced when same day */}
            <Grid item xs={6} sm={3}>
              <FormRow label="End Time" required>
                <ClockTimePicker
                  value={endTime}
                  onChange={setEndTime}
                  minTime={endTimeMin}
                  label="End Time"
                />
              </FormRow>
            </Grid>
          </>)}
        </Grid>
        {endTimeInvalid && (
          <Typography variant="caption" color="error.main">
            End time must be after start time ({startTime}) on the same day.
          </Typography>
        )}
        {/* Conflict warning — shown near the time inputs, not the slot selector */}
        {selectedSlotBooked && startAt && (
          <Typography variant="caption" color="error.main">
            The selected slot is already booked for this time window. Choose a different slot or time.
          </Typography>
        )}

        {/* Customer details */}
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}>
            <FormRow label="Customer Name" required>
              <TextField fullWidth size="small" placeholder="Full name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Email" required>
              <TextField fullWidth size="small" type="email" placeholder="customer@email.com" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Phone">
              <TextField fullWidth size="small" placeholder="+91 98765 43210" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Vehicle Number">
              <TextField fullWidth size="small" placeholder="KA 01 AB 1234" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value.toUpperCase())} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Vehicle Model">
              <TextField fullWidth size="small" placeholder="e.g. Honda City" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Payment Method">
              <Select
                fullWidth size="small"
                value={paymentMethod}
                onChange={(v) => setPaymentMethod(String(v))}
                options={PAYMENT_METHODS}
              />
            </FormRow>
          </Grid>
        </Grid>

        {/* Optional amount override */}
        <FormRow label="Amount ₹ (override — leave blank to auto-calculate)">
          <TextField
            fullWidth size="small" type="number"
            inputProps={{ min: 0 }}
            placeholder={selectedSlot
              ? bookingType === 'MONTHLY'
                ? `Auto: ₹${Number(selectedSlot.monthlyPrice ?? 0).toLocaleString('en-IN')}/month`
                : bookingType === 'DAILY'
                  ? `Auto: ₹${Number(selectedSlot.dailyPrice ?? 0).toLocaleString('en-IN')}/day`
                  : `Auto-calculated from ₹${Number(selectedSlot.hourlyPrice).toLocaleString('en-IN')}/hr`
              : ''}
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
          />
        </FormRow>

        {selectedSlot && (
          <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">
              <strong>{selectedSlot.code}</strong> · ₹{Number(selectedSlot.hourlyPrice).toLocaleString('en-IN')}/hr
              {selectedSlot.dailyPrice && Number(selectedSlot.dailyPrice) > 0 && ` · ₹${Number(selectedSlot.dailyPrice).toLocaleString('en-IN')}/day`}
              {selectedSlot.monthlyPrice && Number(selectedSlot.monthlyPrice) > 0 && ` · ₹${Number(selectedSlot.monthlyPrice).toLocaleString('en-IN')}/mo`}
            </Typography>
          </Box>
        )}

        {err && <Typography variant="caption" color="error.main">{err}</Typography>}

        <Typography variant="caption" color="text.disabled">
          The booking is confirmed immediately. If the email matches an existing customer account, it will appear in their bookings. Otherwise it will be claimed when they register.
        </Typography>
      </Stack>
    </Modal>
  );
};

const SpaceDetailsPageBody = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [tab, setTab] = useState<TabKey>('overview');
  const [showCreateBooking, setShowCreateBooking] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['space-details', id],
    queryFn: async () => (await api.get(`/admin/spaces/${id}/details`)).data,
    enabled: Boolean(id),
  });

  const invalidate = () => {
    // Prefix invalidate — `id` from the URL is the display ID; a prior visit
    // via CUID could have cached a second entry. Prefix match covers both.
    qc.invalidateQueries({ queryKey: ['space-details'] });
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

  const [newSlot, setNewSlot] = useState({ vehicleType: 'FOUR_WHEELER', hourlyPrice: '', dailyPrice: '', monthlyPrice: '' });
  const addSlot = useMutation({
    mutationFn: () => {
      const dp = newSlot.dailyPrice.trim();
      const mp = newSlot.monthlyPrice.trim();
      return api.post(`/admin/locations/${id}/slots`, {
        // Slot code is auto-generated server-side (S01, S02, …).
        vehicleType: newSlot.vehicleType,
        hourlyPrice: Number(newSlot.hourlyPrice),
        ...(dp !== '' && Number(dp) > 0 ? { dailyPrice:   Number(dp) } : {}),
        ...(mp !== '' && Number(mp) > 0 ? { monthlyPrice: Number(mp) } : {}),
      });
    },
    onSuccess: () => {
      invalidate();
      setNewSlot({ vehicleType: 'FOUR_WHEELER', hourlyPrice: '', dailyPrice: '', monthlyPrice: '' });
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

      <DsCard disableContentPadding sx={{ mb: 2.5, overflow: 'hidden', borderRadius: 2 }}>
        <Box
          sx={{
            position: 'relative',
            height: { xs: 180, sm: 240, md: 280 },
            bgcolor: 'grey.100',
            backgroundImage: images[0]?.url ? `url(${images[0].url})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {!images[0]?.url && (
            <Stack alignItems="center" justifyContent="center" sx={{ height: '100%', color: 'text.disabled' }}>
              <ImageIcon size={48} strokeWidth={1.25} />
              <Typography variant="caption" sx={{ mt: 1 }}>No cover photo uploaded yet</Typography>
            </Stack>
          )}
          <Box
            sx={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.2) 55%, rgba(0,0,0,0) 100%)',
            }}
          />
          <Stack
            direction="row" spacing={0.75}
            sx={{ position: 'absolute', top: 14, right: 14 }}
          >
            <StatusChip tone={approvalTone(s.approvalStatus)}
              label={s.approvalStatus === 'PENDING_REVIEW' ? 'Under Review' : s.approvalStatus} />
            <StatusChip tone={s.isActive ? 'success' : 'neutral'} label={s.isActive ? 'Active' : 'Inactive'} />
          </Stack>
          {images.length > 1 && (
            <Box
              onClick={() => setTab('photos')}
              sx={{
                position: 'absolute', bottom: 14, right: 14,
                px: 1.25, py: 0.5, borderRadius: 1,
                bgcolor: 'rgba(0,0,0,0.55)', color: '#fff', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 0.5,
                backdropFilter: 'blur(4px)',
                '&:hover': { bgcolor: 'rgba(0,0,0,0.75)' },
              }}
            >
              <Camera size={12} />
              <Typography variant="caption" sx={{ color: '#fff', fontWeight: 600 }}>
                +{images.length - 1} photo{images.length - 1 === 1 ? '' : 's'}
              </Typography>
            </Box>
          )}
          <Box sx={{ position: 'absolute', left: 24, right: 24, bottom: 20, color: '#fff' }}>
            {s.displayId && (
              <Typography variant="caption" fontWeight={700}
                sx={{
                  display: 'inline-block', px: 1, py: 0.25, mb: 1,
                  borderRadius: 1, bgcolor: 'rgba(255,255,255,0.18)',
                  color: '#fff', fontFamily: 'monospace', letterSpacing: 0.5,
                  backdropFilter: 'blur(4px)',
                }}>
                {s.displayId}
              </Typography>
            )}
            <Typography variant="h4" fontWeight={700}
              sx={{ color: '#fff', textShadow: '0 2px 8px rgba(0,0,0,0.5)', letterSpacing: '-0.01em' }}
            >
              {s.name}
            </Typography>
            <Stack direction="row" alignItems="flex-start" spacing={0.75} sx={{ mt: 0.75 }}>
              <MapPin size={14} style={{ marginTop: 3, flexShrink: 0 }} />
              <Typography variant="body2"
                sx={{ color: 'rgba(255,255,255,0.96)', textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}
              >
                {[s.addressLine, s.area, s.city, s.pincode].filter(Boolean).join(', ')}
              </Typography>
            </Stack>
          </Box>
        </Box>
        <Stack
          direction="row" alignItems="center" justifyContent="space-between"
          spacing={1.5} flexWrap="wrap"
          sx={{ px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.default' }}
        >
          <Stack direction="row" alignItems="center" spacing={2} sx={{ color: 'text.secondary' }}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Clock size={12} />
              <Typography variant="caption">Added {fmtDate(s.createdAt)}</Typography>
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.disabled' }}>·</Typography>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Hash size={12} />
              <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{s.displayId ?? s.id}</Typography>
            </Stack>
          </Stack>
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
              onClick={() => navigate(`/spaces/${s.displayId ?? s.id}/edit`)}
            >
              Edit Space
            </DsButton>
          </Stack>
        </Stack>
      </DsCard>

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

      <DsCard disableContentPadding sx={{ mb: 2.5 }}>
        <Grid container sx={{
          '& > .MuiGrid-item': {
            borderRight: { md: '1px solid' }, borderColor: { md: 'divider' },
            '&:last-child': { borderRight: 0 },
          },
        }}>
          {[
            { label: 'Slots',               value: String(stats.slots ?? slots.length),      caption: `${slots.filter((sl: any) => sl.status === 'ACTIVE').length} active`, Icon: Layers,        tone: 'primary.main' },
            { label: 'Confirmed Bookings',  value: String(stats.bookingsConfirmed ?? 0),     caption: `${stats.bookingsTotal ?? 0} total`,                                   Icon: CalendarCheck, tone: 'success.main' },
            { label: 'Revenue',             value: fmtINR(stats.revenue),                    caption: 'From confirmed bookings',                                             Icon: IndianRupee,   tone: 'warning.main' },
            { label: 'Commission Owed',     value: fmtINR(stats.commissionTotal),            caption: `${fmtINR(stats.commissionPaid)} paid · ${fmtINR(stats.commissionPending)} due`, Icon: Percent, tone: 'warning.dark' },
          ].map((m) => (
            <Grid item xs={6} md={3} key={m.label} sx={{ p: 2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5, color: m.tone }}>
                <m.Icon size={14} />
                <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem', fontWeight: 700 }}>
                  {m.label}
                </Typography>
              </Stack>
              <Typography variant="h5" fontWeight={700} sx={{ letterSpacing: '-0.01em' }}>{m.value}</Typography>
              <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.25 }}>{m.caption}</Typography>
            </Grid>
          ))}
        </Grid>
      </DsCard>

      <Box sx={{
        mb: 2.5,
        borderBottom: '1px solid', borderColor: 'divider',
        position: 'sticky', top: 0, bgcolor: 'background.default', zIndex: 2,
      }}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v as TabKey)}
          sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, textTransform: 'none', fontWeight: 600 } }}
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const count =
              key === 'slots'    ? slots.length :
              key === 'bookings' ? bookings.length :
              key === 'photos'   ? images.length : undefined;
            return (
              <Tab
                key={key}
                value={key}
                iconPosition="start"
                icon={<Icon size={14} />}
                label={count != null ? `${label} (${count})` : label}
              />
            );
          })}
        </Tabs>
      </Box>

      {tab === 'overview' && (
      <>
      <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
        <Grid item xs={12} lg={7} sx={{ display: 'flex' }}>
          <DsCard
            title={
              <Stack direction="row" alignItems="center" spacing={1}>
                <Building2 size={16} color="var(--mui-palette-primary-main, #6366f1)" />
                <Typography variant="subtitle2" fontWeight={700}>Space Details</Typography>
              </Stack>
            }
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
          >
            {/* Collapse the old 4-cell Area/City/District/State split into
                one readable address block — keeps the 7-col card scannable. */}
            {(() => {
              const addressParts = [s.addressLine, s.area, s.city, s.district, s.state, s.pincode]
                .map((p) => (typeof p === 'string' ? p.trim() : p))
                .filter(Boolean);
              return (
                <Grid container columnSpacing={3} rowSpacing={2}>
                  <Grid item xs={12}>
                    <DetailRow label="Name" value={s.name} />
                  </Grid>
                  {s.description && (
                    <Grid item xs={12}>
                      <DetailRow label="Description" value={s.description} multi />
                    </Grid>
                  )}
                  {addressParts.length > 0 && (
                    <Grid item xs={12}>
                      <DetailRow
                        label="Address"
                        multi
                        value={addressParts.join(', ')}
                      />
                    </Grid>
                  )}
                  {s.landmark && (
                    <Grid item xs={12}>
                      <DetailRow label="Landmark" value={s.landmark} multi />
                    </Grid>
                  )}
                  {s.latitude != null && s.longitude != null && (
                    <Grid item xs={12}>
                      <DetailRow label="Location"
                        value={
                          <Box component="a"
                            href={`https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`}
                            target="_blank" rel="noreferrer"
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: 'primary.main', textDecoration: 'none', fontWeight: 600, fontSize: '0.875rem', '&:hover': { textDecoration: 'underline' } }}
                          >
                            <ExternalLink size={13} />
                            View on Google Maps
                            <Typography component="span" variant="caption" color="text.disabled"
                              sx={{ ml: 0.75, fontFamily: 'monospace', fontWeight: 400 }}
                            >
                              {Number(s.latitude).toFixed(6)}, {Number(s.longitude).toFixed(6)}
                            </Typography>
                          </Box>
                        }
                      />
                    </Grid>
                  )}
                  {amenities.length > 0 && (
                    <Grid item xs={12}>
                      <Typography variant="caption"
                        sx={{ color: 'text.disabled', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem', fontWeight: 600, display: 'block', mb: 0.75 }}
                      >
                        <Sparkles size={11} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                        Amenities ({amenities.length})
                      </Typography>
                      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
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
                    </Grid>
                  )}
                </Grid>
              );
            })()}
          </DsCard>
        </Grid>

        <Grid item xs={12} lg={5} sx={{ display: 'flex' }}>
          <DsCard
            title={
              <Stack direction="row" alignItems="center" spacing={1}>
                <Store size={16} color="var(--mui-palette-primary-main, #6366f1)" />
                <Typography variant="subtitle2" fontWeight={700}>Vendor</Typography>
              </Stack>
            }
            action={vendor.id ? (
              <DsButton variant="text" tone="primary" size="small"
                endIcon={<ExternalLink size={12} />}
                onClick={() => navigate(`/vendors/${vendor.displayId ?? vendor.id}`)}
              >
                View profile
              </DsButton>
            ) : undefined}
            sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center"
              sx={{ mb: 2, pb: 2, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Avatar
                sx={{
                  width: 48, height: 48,
                  bgcolor: 'primary.lighter', color: 'primary.dark',
                  fontWeight: 700, fontSize: '1.1rem',
                }}
              >
                {(vendor.businessName ?? vendor.user?.fullName ?? 'V')[0]?.toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="subtitle1" fontWeight={700} noWrap sx={{ lineHeight: 1.2 }}>
                  {vendor.businessName ?? vendor.user?.fullName ?? 'Vendor'}
                </Typography>
                {vendor.user?.fullName && vendor.businessName && (
                  <Typography variant="caption" color="text.secondary" noWrap display="block">
                    Owner · {vendor.user.fullName}
                  </Typography>
                )}
              </Box>
              {vendor.status && (
                <StatusChip
                  tone={vendor.status === 'APPROVED' ? 'success' : vendor.status === 'PENDING' ? 'warning' : 'neutral'}
                  label={vendor.status}
                />
              )}
            </Stack>
            <Stack spacing={1.75}>
              {vendor.user?.email && (
                <Stack direction="row" alignItems="center" spacing={1.25}>
                  <Box sx={{ color: 'text.disabled', display: 'flex' }}><Mail size={14} /></Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                      Email
                    </Typography>
                    <Typography variant="body2" fontWeight={500} sx={{ wordBreak: 'break-word' }}>
                      {vendor.user.email}
                    </Typography>
                  </Box>
                </Stack>
              )}
              {(vendor.contactPhone ?? vendor.user?.phone) && (
                <Stack direction="row" alignItems="center" spacing={1.25}>
                  <Box sx={{ color: 'text.disabled', display: 'flex' }}><Phone size={14} /></Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="caption" color="text.disabled" display="block" sx={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                      Phone
                    </Typography>
                    <Typography variant="body2" fontWeight={500}>
                      {vendor.contactPhone ?? vendor.user?.phone}
                    </Typography>
                  </Box>
                </Stack>
              )}
              {/* Vendor-level address intentionally omitted: it's the
                  business's HQ, not this space's location (shown above in
                  the Space Details card), so repeating it here just adds
                  noise. KYC summary stays — admins routinely review it
                  while approving a space. */}

              {/* KYC summary with inline "Update" popup — no page jumps. */}
              <KycSection
                vendor={vendor}
                invalidateKeys={[
                  // Prefix keys only. The URL carries a display ID (`SP0018`
                  // / `VN0012`) so the cache may key by either that or the
                  // CUID we have here — prefix match catches both.
                  ['space-details'],
                  ['vendor-details'],
                ]}
              />
            </Stack>
          </DsCard>
        </Grid>
      </Grid>

      </>
      )}

      {tab === 'slots' && (
      <DsCard
        sx={{ mb: 2.5 }}
        disableContentPadding
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <ListChecks size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Typography variant="subtitle2" fontWeight={700}>
              All Slots <Typography component="span" color="text.disabled">({slots.length})</Typography>
            </Typography>
          </Stack>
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
            <Grid item xs={12} sm={6} md={3}>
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
            <Grid item xs={4} sm={4} md={2}>
              <TextField size="small" fullWidth type="number" placeholder="Hourly ₹"
                value={newSlot.hourlyPrice}
                onChange={(e) => setNewSlot((s) => ({ ...s, hourlyPrice: e.target.value }))}
              />
            </Grid>
            <Grid item xs={4} sm={4} md={2}>
              <TextField size="small" fullWidth type="number" placeholder="Daily ₹"
                value={newSlot.dailyPrice}
                onChange={(e) => setNewSlot((s) => ({ ...s, dailyPrice: e.target.value }))}
              />
            </Grid>
            <Grid item xs={4} sm={4} md={2}>
              <TextField size="small" fullWidth type="number" placeholder="Monthly ₹"
                value={newSlot.monthlyPrice}
                onChange={(e) => setNewSlot((s) => ({ ...s, monthlyPrice: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <DsButton size="small" fullWidth
                disabled={addSlot.isPending || newSlot.hourlyPrice.trim() === ''}
                onClick={() => addSlot.mutate()}
              >
                {addSlot.isPending ? 'Adding...' : '+ Add Slot'}
              </DsButton>
            </Grid>
          </Grid>
          {addSlot.isError && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 0.5 }}>
              Could not add slot. Please try again.
            </Typography>
          )}
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
            Added directly, no separate approval. Hourly is required; Daily and Monthly are optional (Monthly = 30-day pass).
          </Typography>
        </Box>
      </DsCard>
      )}

      {tab === 'bookings' && (
      <DsCard
        disableContentPadding
        title={
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ width: '100%' }}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Receipt size={16} color="var(--mui-palette-primary-main, #6366f1)" />
              <Typography variant="subtitle2" fontWeight={700}>
                Booking History <Typography component="span" color="text.disabled">({bookings.length} most recent)</Typography>
              </Typography>
            </Stack>
            <DsButton
              size="small"
              startIcon={<Plus size={14} />}
              onClick={() => setShowCreateBooking(true)}
              disabled={slots.filter((sl: any) => sl.status === 'ACTIVE').length === 0}
            >
              Create Booking
            </DsButton>
          </Stack>
        }
      >
        {showCreateBooking && (
          <CreateBookingModal
            slots={slots}
            bookings={bookings}
            onClose={() => setShowCreateBooking(false)}
          />
        )}
        {bookings.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="caption" color="text.disabled">No bookings on this space yet.</Typography>
          </Box>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Box
              component="table"
              sx={{
                width: '100%',
                borderCollapse: 'separate',
                borderSpacing: 0,
                fontSize: '0.875rem',
                '& th, & td': { px: 1.5, py: 1.25, textAlign: 'left', verticalAlign: 'middle' },
                '& tbody tr:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Box component="thead" sx={{ bgcolor: 'action.hover' }}>
                <tr>
                  {['Reference', 'Booked On', 'Customer', 'Slot', 'Period', 'Amount', 'Commission', 'Status'].map((h) => (
                    <Box
                      key={h}
                      component="th"
                      sx={{
                        fontWeight: 600,
                        fontSize: '0.7rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'text.secondary',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      {h}
                    </Box>
                  ))}
                </tr>
              </Box>
              <Box component="tbody">
                {bookings.map((b) => (
                  <Box component="tr" key={b.id} sx={{ '& td': { borderBottom: '1px solid', borderColor: 'divider' } }}>
                    <Box component="td" sx={{ fontFamily: 'monospace', fontSize: '0.75rem', fontWeight: 600 }}>{b.reference}</Box>
                    <Box component="td" sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', color: 'text.secondary' }}>
                      {fmtDateTime(b.createdAt)}
                    </Box>
                    <Box component="td">
                      <Typography variant="body2" fontWeight={600}>
                        {b.user?.fullName ?? b.guestName ?? 'Walk-in Guest'}
                      </Typography>
                      {(b.user?.phone ?? b.guestPhone) && (
                        <Typography variant="caption" color="text.disabled" display="block">{b.user?.phone ?? b.guestPhone}</Typography>
                      )}
                    </Box>
                    <Box component="td" sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{b.slot?.code}</Box>
                    <Box component="td" sx={{ fontSize: '0.75rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                      {fmtDateTime(b.startAt)}<br />→ {fmtDateTime(b.endAt)}
                    </Box>
                    <Box component="td" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{fmtINR(Number(b.totalAmount))}</Box>
                    <Box component="td" sx={{ whiteSpace: 'nowrap', color: 'warning.dark' }}>{fmtINR(Number(b.commissionAmount))}</Box>
                    <Box component="td">
                      <StatusChip tone={bookingTone(b.status)} label={b.status} />
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        )}
      </DsCard>
      )}

      {tab === 'photos' && (
      <DsCard
        disableContentPadding
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <Camera size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Typography variant="subtitle2" fontWeight={700}>
              Photos <Typography component="span" color="text.disabled">({images.length})</Typography>
            </Typography>
          </Stack>
        }
      >
        {images.length === 0 ? (
          <Box sx={{ p: 6, textAlign: 'center' }}>
            <Stack alignItems="center" spacing={1}>
              <Box sx={{ color: 'text.disabled' }}><ImageIcon size={48} strokeWidth={1.25} /></Box>
              <Typography variant="body2" color="text.secondary" fontWeight={600}>No photos uploaded yet</Typography>
              <Typography variant="caption" color="text.disabled">
                Upload photos from the Edit Space page to help customers find and recognise this location.
              </Typography>
            </Stack>
          </Box>
        ) : (
          <Box sx={{ p: 2, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' } }}>
            {images.map((img) => (
              <Box key={img.id} component="a" href={img.url} target="_blank" rel="noreferrer"
                sx={{
                  position: 'relative', aspectRatio: '4/3', overflow: 'hidden',
                  borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                  display: 'block',
                  '&:hover .zoom': { opacity: 1 },
                }}
              >
                <Box component="img" src={img.url} alt="" loading="lazy"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 300ms ease',
                    '&:hover': { transform: 'scale(1.06)' } }}
                />
                <Box className="zoom" sx={{
                  position: 'absolute', top: 6, right: 6, p: 0.5, borderRadius: 0.75,
                  bgcolor: 'rgba(0,0,0,0.5)', color: '#fff', opacity: 0, transition: 'opacity 150ms',
                  display: 'flex', alignItems: 'center',
                }}>
                  <ExternalLink size={12} />
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </DsCard>
      )}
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
