import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import {
  CheckCircle2, XCircle, User, Ban, Pencil, Plus, Clock,
  CalendarRange, CalendarCheck, Percent,
} from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatCard, StatusChip, DataTable, type ColumnDef,
  Modal, SidePanel, FormRow, TextField, Select,
  Stack, Box, Typography, Grid, Divider,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';
import { api } from '@/lib/api';
import { calculateBookingAmount, formatINR, MONTHLY_PASS_DAYS, type BookingType } from '@/lib/pricing';

interface Slot {
  id: string;
  code: string;
  vehicleType?: string;
  status?: string;
  hourlyPrice: number;
  dailyPrice?: number | null;
  monthlyPrice?: number | null;
}
interface Space { id: string; name: string; slots: Slot[]; }

const VT_LABEL: Record<string, string> = {
  TWO_WHEELER:  '2-Wheeler',
  FOUR_WHEELER: '4-Wheeler',
  CAR:          '4-Wheeler',
  HEAVY:        'Heavy',
};
const vtLabel = (v?: string) => (v ? VT_LABEL[v] ?? v : '');

interface Booking {
  id: string;
  displayId?: string | null;
  reference: string;
  createdAt: string;
  startAt: string;
  endAt: string;
  totalAmount: number;
  status: string;
  bookingType?: BookingType;
  commissionAmount?: number;
  commissionStatus?: 'PENDING' | 'PAID';
  cancelReason?: string | null;
  isDirectBooking?: boolean;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
  guestVehicleNumber?: string;
  guestVehicleModel?: string;
  user?: { fullName: string; email: string } | null;
  slot?: { code: string; hourlyPrice?: number; monthlyPrice?: number | null; location?: { name: string } };
}

interface DirectBookingForm {
  spaceId: string;
  slotId: string;
  bookingType: BookingType;
  guestName: string;
  guestEmail: string;
  guestPhone?: string;
  guestVehicleNumber?: string;
  guestVehicleModel?: string;
  startAt: string;
  endAt?: string;
}

interface EditGuestForm {
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestVehicleNumber: string;
  guestVehicleModel: string;
  bookingType: BookingType;
  startAt: string;
  endAt?: string;
}

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  CONFIRMED: 'success',
  PENDING_PAYMENT: 'warning',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
  FAILED: 'danger',
};

const BOOKING_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Reserved',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

const paymentOf = (status: string): { label: string; tone: 'success' | 'warning' } | null => {
  if (status === 'CANCELLED') return null;
  if (status === 'PENDING_PAYMENT') return { label: 'Pending', tone: 'warning' };
  return { label: 'Paid', tone: 'success' };
};

const fmt = (d: string) =>
  new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

const toDatetimeLocal = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toDateOnly = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const canCancel = (status: string) => ['CONFIRMED', 'PENDING_PAYMENT'].includes(status);
const isActiveMonthly = (b: Booking) => {
  if (b.bookingType !== 'MONTHLY') return false;
  if (!['CONFIRMED', 'COMPLETED'].includes(b.status)) return false;
  const now = Date.now();
  return now >= new Date(b.startAt).getTime() && now <= new Date(b.endAt).getTime();
};
const isRevenue = (b: Booking) => ['CONFIRMED', 'COMPLETED'].includes(b.status);

const BookingTypeToggle = ({
  value, onChange, monthlyAvailable,
}: {
  value: BookingType;
  onChange: (v: BookingType) => void;
  monthlyAvailable: boolean;
}) => (
  <Stack direction="row" spacing={0.5}
    sx={{ p: 0.5, borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}
  >
    {(['HOURLY', 'MONTHLY'] as BookingType[]).map((v) => {
      const active = value === v;
      const disabled = v === 'MONTHLY' && !monthlyAvailable;
      return (
        <Box key={v} component="button" type="button"
          disabled={disabled}
          onClick={() => !disabled && onChange(v)}
          sx={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 0.75, py: 1, px: 1.5, borderRadius: 1,
            fontSize: '0.75rem', fontWeight: 500, border: 'none',
            bgcolor: active ? 'background.paper' : 'transparent',
            boxShadow: active ? 1 : 0,
            color: active ? 'text.primary' : 'text.secondary',
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.4 : 1,
          }}
        >
          {v === 'HOURLY' ? <Clock size={13} /> : <CalendarRange size={13} />}
          {v === 'HOURLY' ? 'Hourly' : 'Monthly Pass (30 days)'}
        </Box>
      );
    })}
  </Stack>
);

const CancelModal = ({
  booking, onClose, onConfirm, isPending,
}: {
  booking: Booking;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  isPending: boolean;
}) => {
  const [reason, setReason] = useState('');
  const customerName = booking.isDirectBooking
    ? (booking.guestName ?? 'Walk-in Guest')
    : (booking.user?.fullName ?? '-');

  return (
    <Modal
      open onClose={() => !isPending && onClose()}
      maxWidth="xs"
      title={
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Box sx={{
            width: 36, height: 36, borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: 'error.lighter', color: 'error.main',
          }}>
            <Ban size={18} />
          </Box>
          <Box>
            <Typography variant="h3" fontWeight={700}>Cancel Booking</Typography>
            <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
              {booking.displayId ? `${booking.displayId} · ${booking.reference}` : booking.reference}
            </Typography>
          </Box>
        </Stack>
      }
      footer={
        <>
          <DsButton variant="outline" tone="neutral" onClick={onClose} disabled={isPending}>
            Keep Booking
          </DsButton>
          <DsButton variant="solid" tone="danger"
            onClick={() => onConfirm(reason.trim())} disabled={isPending}>
            {isPending ? 'Cancelling…' : 'Yes, Cancel'}
          </DsButton>
        </>
      }
    >
      <Box sx={{
        p: 2, mb: 2, borderRadius: 1.5, bgcolor: 'action.hover',
      }}>
        <Grid container rowSpacing={0.75}>
          <Grid item xs={6}><Typography variant="body2" color="text.disabled">Customer</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" fontWeight={500} align="right">{customerName}</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" color="text.disabled">Space</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" fontWeight={500} align="right">{booking.slot?.location?.name ?? '-'}</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" color="text.disabled">Slot</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" fontWeight={500} align="right" sx={{ fontFamily: 'monospace' }}>{booking.slot?.code ?? '-'}</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" color="text.disabled">Amount</Typography></Grid>
          <Grid item xs={6}><Typography variant="body2" fontWeight={700} align="right">₹{Number(booking.totalAmount).toLocaleString('en-IN')}</Typography></Grid>
        </Grid>
      </Box>

      <FormRow label="Cancellation Reason" hint="Optional">
        <TextField fullWidth multiline minRows={2}
          placeholder="e.g. Customer requested cancellation, no-show, etc."
          value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormRow>

      <Box sx={{
        mt: 2, px: 1.5, py: 1, borderRadius: 1.5,
        border: 1, borderColor: 'warning.light', bgcolor: 'warning.lighter',
      }}>
        <Typography variant="caption" color="warning.dark">
          This action cannot be undone. The booking will be permanently marked as cancelled.
        </Typography>
      </Box>
    </Modal>
  );
};

const EditGuestModal = ({
  booking, onClose, onSave, isPending,
}: {
  booking: Booking;
  onClose: () => void;
  onSave: (data: EditGuestForm) => void;
  isPending: boolean;
}) => {
  const initialType: BookingType = (booking.bookingType ?? 'HOURLY') as BookingType;
  const { register, handleSubmit, watch, setValue, control } = useForm<EditGuestForm>({
    defaultValues: {
      guestName: booking.guestName ?? '',
      guestEmail: booking.guestEmail ?? booking.user?.email ?? '',
      guestPhone: booking.guestPhone ?? '',
      guestVehicleNumber: booking.guestVehicleNumber ?? '',
      guestVehicleModel: booking.guestVehicleModel ?? '',
      bookingType: initialType,
      startAt: initialType === 'MONTHLY' ? toDateOnly(booking.startAt) : toDatetimeLocal(booking.startAt),
      endAt: toDatetimeLocal(booking.endAt),
    },
  });

  const bookingType = watch('bookingType') ?? 'HOURLY';
  const startAt = watch('startAt');
  const endAt = watch('endAt');

  const hourlyRate = booking.slot?.hourlyPrice ?? null;
  const monthlyRate = booking.slot?.monthlyPrice ?? null;
  const monthlyAvailable = !!(monthlyRate && Number(monthlyRate) > 0);

  useEffect(() => {
    if (bookingType === 'MONTHLY' && !monthlyAvailable) setValue('bookingType', 'HOURLY');
  }, [bookingType, monthlyAvailable, setValue]);

  const lastTypeRef = useRef<BookingType>(initialType);
  useEffect(() => {
    if (bookingType === lastTypeRef.current) return;
    if (startAt) {
      if (bookingType === 'MONTHLY') setValue('startAt', startAt.slice(0, 10));
      else if (startAt.length === 10) setValue('startAt', `${startAt}T00:00`);
    }
    lastTypeRef.current = bookingType;
  }, [bookingType, startAt, setValue]);

  let preview: ReturnType<typeof calculateBookingAmount> | null = null;
  if (startAt && hourlyRate != null) {
    try {
      preview = calculateBookingAmount({
        bookingType,
        hourlyPrice: Number(hourlyRate),
        monthlyPrice: monthlyRate ?? null,
        startAt,
        endAt: bookingType === 'HOURLY' ? endAt : null,
      });
    } catch { preview = null; }
  }

  return (
    <Modal
      open onClose={() => !isPending && onClose()}
      maxWidth="sm"
      title={
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Box sx={{
            width: 36, height: 36, borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: 'primary.lighter', color: 'primary.main',
          }}>
            <Pencil size={18} />
          </Box>
          <Box>
            <Typography variant="h3" fontWeight={700}>Edit Booking</Typography>
            <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
              {booking.displayId ? `${booking.displayId} · ${booking.reference}` : booking.reference}
            </Typography>
          </Box>
        </Stack>
      }
      footer={
        <>
          <DsButton variant="outline" tone="neutral" onClick={onClose} disabled={isPending}>Cancel</DsButton>
          <DsButton variant="solid" tone="primary"
            onClick={handleSubmit(onSave)}
            disabled={isPending || !preview}>
            {isPending ? 'Saving…' : 'Save Changes'}
          </DsButton>
        </>
      }
    >
      <Box component="form" onSubmit={handleSubmit(onSave)}>
        <Stack spacing={1.5}>
          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>
              <FormRow label="Customer Name" required>
                <TextField fullWidth size="small" placeholder="Full name" required {...register('guestName')} />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormRow label="Customer Email" required>
                <TextField fullWidth size="small" type="email" placeholder="name@email.com" required {...register('guestEmail')} />
              </FormRow>
            </Grid>
          </Grid>
          <FormRow label="Customer Phone">
            <TextField fullWidth size="small" type="tel" placeholder="10-digit mobile (optional)"
              inputProps={{ inputMode: 'numeric', maxLength: 10 }}
              {...register('guestPhone', { onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); } })} />
          </FormRow>

          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>
              <FormRow label="Vehicle Number">
                <TextField fullWidth size="small" placeholder="e.g. TS09AB1234" {...register('guestVehicleNumber')} />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormRow label="Vehicle Name / Model">
                <TextField fullWidth size="small" placeholder="e.g. Honda City" {...register('guestVehicleModel')} />
              </FormRow>
            </Grid>
          </Grid>

          <Divider>
            <Typography variant="caption" fontWeight={500} color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Booking Type & {bookingType === 'MONTHLY' ? 'Start Date' : 'Window'}
            </Typography>
          </Divider>

          <FormRow label="Booking Type" required
            hint={!monthlyAvailable ? 'Monthly subscription not configured for this slot.' : undefined}
          >
            <Controller control={control} name="bookingType"
              render={({ field }) => (
                <BookingTypeToggle
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  monthlyAvailable={monthlyAvailable}
                />
              )}
            />
          </FormRow>

          {bookingType === 'MONTHLY' ? (
            <FormRow label="Pass Start Date" required
              hint={preview ?
                `Pass valid until ${preview.endAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (${MONTHLY_PASS_DAYS} days)`
                : undefined}
            >
              <TextField fullWidth size="small" type="date" required {...register('startAt')} />
            </FormRow>
          ) : (
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>
                <FormRow label="Start Date & Time" required>
                  <TextField fullWidth size="small" type="datetime-local" required {...register('startAt')} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="End Date & Time" required>
                  <TextField fullWidth size="small" type="datetime-local" required {...register('endAt')} />
                </FormRow>
              </Grid>
            </Grid>
          )}

          {preview ? (
            <Box sx={{
              p: 1.5, borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover',
            }}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  {preview.bookingType === 'MONTHLY'
                    ? `1 month pass (${MONTHLY_PASS_DAYS} days)`
                    : `${preview.units} ${preview.unitLabel}${hourlyRate ? ` × ₹${Number(hourlyRate).toLocaleString('en-IN')}/hr` : ''}`}
                </Typography>
                <Typography variant="h5" fontWeight={700}>{formatINR(preview.amount)}</Typography>
              </Stack>
              <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5 }}>
                Total amount will be recalculated automatically.
              </Typography>
            </Box>
          ) : (
            bookingType === 'HOURLY' && startAt && endAt && new Date(endAt) <= new Date(startAt) && (
              <Typography variant="caption" color="error.main">End time must be after start time.</Typography>
            )
          )}
        </Stack>
      </Box>
    </Modal>
  );
};

const DirectBookingFormFields = ({
  spaces, submitting, onSubmit,
}: {
  spaces: Space[];
  submitting: boolean;
  onSubmit: (v: DirectBookingForm) => void;
}) => {
  const { register, handleSubmit, watch, setValue, reset, control } = useForm<DirectBookingForm>({
    defaultValues: { bookingType: 'HOURLY' },
  });
  const selectedSpaceId = watch('spaceId');
  const selectedSlotId = watch('slotId');
  const bookingType = watch('bookingType') ?? 'HOURLY';
  const startAt = watch('startAt');
  const endAt = watch('endAt');

  const selectedSpace = spaces.find((s) => s.id === selectedSpaceId);
  const activeSlots = selectedSpace?.slots.filter((s: any) => s.status === 'ACTIVE') ?? [];
  const selectedSlot = activeSlots.find((s) => s.id === selectedSlotId);
  const monthlyAvailable = !!(selectedSlot?.monthlyPrice && Number(selectedSlot.monthlyPrice) > 0);

  useEffect(() => { setValue('slotId', ''); }, [selectedSpaceId, setValue]);

  useEffect(() => {
    if (bookingType === 'MONTHLY' && selectedSlot && !monthlyAvailable) {
      setValue('bookingType', 'HOURLY');
    }
  }, [bookingType, monthlyAvailable, selectedSlot, setValue]);

  let preview: ReturnType<typeof calculateBookingAmount> | null = null;
  if (selectedSlot && startAt) {
    try {
      preview = calculateBookingAmount({
        bookingType,
        hourlyPrice: Number(selectedSlot.hourlyPrice),
        monthlyPrice: selectedSlot.monthlyPrice ?? null,
        startAt,
        endAt: bookingType === 'HOURLY' ? endAt : null,
      });
    } catch { preview = null; }
  }

  return (
    <Box component="form"
      onSubmit={handleSubmit((v) => {
        const payload: any = {
          slotId: v.slotId,
          bookingType: v.bookingType,
          guestName: v.guestName,
          guestEmail: v.guestEmail,
          guestPhone: v.guestPhone || undefined,
          guestVehicleNumber: v.guestVehicleNumber || undefined,
          guestVehicleModel: v.guestVehicleModel || undefined,
          startAt: v.startAt,
        };
        if (v.bookingType === 'HOURLY') payload.endAt = v.endAt;
        onSubmit(payload);
        reset({ bookingType: 'HOURLY' } as any);
      })}
    >
      <Stack spacing={2}>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}>
            <FormRow label="Space" required>
              <Controller control={control} name="spaceId" rules={{ required: true }}
                render={({ field }) => (
                  <Select fullWidth size="small"
                    value={field.value ?? ''}
                    onChange={(v) => field.onChange(v)}
                    placeholder="Select a space…"
                    options={spaces.map((s) => ({ value: s.id, label: s.name }))}
                  />
                )}
              />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Slot" required>
              <Controller control={control} name="slotId" rules={{ required: true }}
                render={({ field }) => (
                  <Select fullWidth size="small"
                    disabled={!selectedSpaceId}
                    value={field.value ?? ''}
                    onChange={(v) => field.onChange(v)}
                    placeholder="Select a slot…"
                    options={activeSlots.map((s) => ({
                      value: s.id,
                      label: `${s.code}${vtLabel(s.vehicleType) ? ` · ${vtLabel(s.vehicleType)}` : ''}, ₹${s.hourlyPrice}/hr${
                        s.dailyPrice   && Number(s.dailyPrice)   > 0 ? ` · ₹${s.dailyPrice}/day`   : ''
                      }${
                        s.monthlyPrice && Number(s.monthlyPrice) > 0 ? ` · ₹${s.monthlyPrice}/mo` : ''
                      }`,
                    }))}
                  />
                )}
              />
            </FormRow>
          </Grid>
        </Grid>

        {selectedSlot && (
          <FormRow label="Booking Type" required
            hint={!monthlyAvailable ? 'This slot has no monthly subscription configured. Ask admin/vendor to set a monthly price to enable it.' : undefined}
          >
            <Controller control={control} name="bookingType"
              render={({ field }) => (
                <BookingTypeToggle
                  value={field.value}
                  onChange={(v) => field.onChange(v)}
                  monthlyAvailable={monthlyAvailable}
                />
              )}
            />
          </FormRow>
        )}

        <Divider>
          <Typography variant="caption" fontWeight={500} color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Customer Details
          </Typography>
        </Divider>

        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}>
            <FormRow label="Customer Name" required>
              <TextField fullWidth size="small" placeholder="Full name" required {...register('guestName')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Customer Email" required>
              <TextField fullWidth size="small" type="email" placeholder="name@email.com" required {...register('guestEmail')} />
            </FormRow>
          </Grid>
        </Grid>
        <Typography variant="caption" color="text.disabled" sx={{ mt: -1 }}>
          We link this booking to the customer's account by email, so they can see all their
          bookings and payments when they sign in to the customer site.
        </Typography>

        <FormRow label="Customer Phone">
          <TextField fullWidth size="small" type="tel" placeholder="10-digit mobile (optional)"
            inputProps={{ inputMode: 'numeric', maxLength: 10 }}
            {...register('guestPhone', { onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); } })} />
        </FormRow>

        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6}>
            <FormRow label="Vehicle Number">
              <TextField fullWidth size="small" placeholder="e.g. TS09AB1234" {...register('guestVehicleNumber')} />
            </FormRow>
          </Grid>
          <Grid item xs={12} sm={6}>
            <FormRow label="Vehicle Name / Model">
              <TextField fullWidth size="small" placeholder="e.g. Honda City" {...register('guestVehicleModel')} />
            </FormRow>
          </Grid>
        </Grid>

        <Divider>
          <Typography variant="caption" fontWeight={500} color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {bookingType === 'MONTHLY' ? 'Pass Start Date' : 'Booking Window'}
          </Typography>
        </Divider>

        {bookingType === 'MONTHLY' ? (
          <FormRow label="Start Date" required
            hint={preview ?
              `Pass valid until ${preview.endAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (${MONTHLY_PASS_DAYS} days)`
              : undefined}
          >
            <TextField fullWidth size="small" type="date" required {...register('startAt')} />
          </FormRow>
        ) : (
          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>
              <FormRow label="Start" required>
                <TextField fullWidth size="small" type="datetime-local" required {...register('startAt')} />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormRow label="End" required>
                <TextField fullWidth size="small" type="datetime-local" required {...register('endAt')} />
              </FormRow>
            </Grid>
          </Grid>
        )}

        {preview && (
          <Box sx={{
            p: 1.5, borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover',
          }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Typography variant="body2" color="text.secondary">
                {preview.bookingType === 'MONTHLY'
                  ? `1 month pass (${MONTHLY_PASS_DAYS} days)`
                  : `${preview.units} ${preview.unitLabel} × ₹${Number(selectedSlot!.hourlyPrice).toLocaleString('en-IN')}/hr`}
              </Typography>
              <Typography variant="h5" fontWeight={700}>{formatINR(preview.amount)}</Typography>
            </Stack>
          </Box>
        )}

        <DsButton fullWidth type="submit" variant="solid" tone="primary" size="large"
          disabled={submitting || !preview}>
          {submitting ? 'Creating…' : 'Create Booking'}
        </DsButton>
      </Stack>
    </Box>
  );
};

const DirectBookingPanel = ({
  spaces, onClose, onCreated,
}: {
  spaces: Space[];
  onClose: () => void;
  onCreated: () => void;
}) => {
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);

  const createDirectBooking = useMutation({
    mutationFn: (input: any) => api.post('/vendor/direct-bookings', input).then((r) => r.data),
    onSuccess: () => {
      setFormError(null);
      setFormSuccess(true);
      onCreated();
      setTimeout(() => onClose(), 1200);
    },
    onError: (err: any) => {
      setFormError(
        err?.response?.data?.error?.message ??
        err?.response?.data?.message ??
        'Failed to create booking. Please try again.',
      );
    },
  });

  return (
    <SidePanel
      open onClose={onClose}
      title="New Direct Booking"
      subtitle="Walk-in / offline customer"
      width={520}
    >
      {formSuccess && (
        <Box sx={{
          mb: 2, px: 2, py: 1.5, borderRadius: 1.5,
          border: 1, borderColor: 'success.light', bgcolor: 'success.lighter',
          display: 'flex', alignItems: 'center', gap: 1,
        }}>
          <CheckCircle2 size={16} color="var(--mui-palette-success-main, #10b981)" />
          <Typography variant="body2" color="success.dark">Booking created successfully!</Typography>
        </Box>
      )}
      {formError && (
        <Box sx={{
          mb: 2, px: 2, py: 1.5, borderRadius: 1.5,
          border: 1, borderColor: 'error.light', bgcolor: 'error.lighter',
          display: 'flex', alignItems: 'center', gap: 1,
        }}>
          <XCircle size={16} color="var(--mui-palette-error-main, #ef4444)" />
          <Typography variant="body2" color="error.dark">{formError}</Typography>
        </Box>
      )}

      {spaces.length === 0 ? (
        <Box sx={{
          px: 2.5, py: 4, textAlign: 'center',
          borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'action.hover',
        }}>
          <Typography variant="body2" color="text.secondary">
            You have no approved spaces with active slots yet.
          </Typography>
        </Box>
      ) : (
        <DirectBookingFormFields
          spaces={spaces}
          submitting={createDirectBooking.isPending}
          onSubmit={(values) => createDirectBooking.mutate(values)}
        />
      )}
    </SidePanel>
  );
};

type CommissionPeriod = 'day' | 'month' | 'year' | 'fy' | 'custom';
const COMMISSION_PERIODS: { key: CommissionPeriod; label: string }[] = [
  { key: 'day', label: 'Today' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'fy', label: 'FY' },
  { key: 'custom', label: 'Custom' },
];

const BookingsPageBody = () => {
  const qc = useQueryClient();
  const [showDirectBooking, setShowDirectBooking] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [planFilter, setPlanFilter] = useState<'ALL' | 'HOURLY' | 'MONTHLY'>('ALL');
  const [commPeriod, setCommPeriod] = useState<CommissionPeriod>('month');
  const [commFrom, setCommFrom] = useState('');
  const [commTo, setCommTo] = useState('');

  const { data: bookingsData, isLoading } = useQuery({
    queryKey: ['vendor-bookings'],
    queryFn: async () => (await api.get('/vendor/bookings')).data,
  });

  const { data: spacesData } = useQuery({
    queryKey: ['vendor-spaces'],
    queryFn: async () => (await api.get<{ items: Space[] }>('/vendor/locations')).data,
  });

  const cancelBooking = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/vendor/bookings/${id}/cancel`, { reason: reason || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-bookings'] });
      setCancelTarget(null);
    },
  });

  const editGuest = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditGuestForm }) => {
      const payload: any = {
        guestName: data.guestName,
        guestEmail: data.guestEmail,
        guestPhone: data.guestPhone || undefined,
        guestVehicleNumber: data.guestVehicleNumber || undefined,
        guestVehicleModel: data.guestVehicleModel || undefined,
        bookingType: data.bookingType,
        startAt: data.startAt,
        endAt: data.endAt,
      };
      if (data.bookingType === 'MONTHLY') delete payload.endAt;
      return api.patch(`/vendor/bookings/${id}/guest`, payload).then((r) => r.data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-bookings'] });
      setEditTarget(null);
    },
    onError: (err: any) => {
      alert(
        err?.response?.data?.error?.message ??
        err?.response?.data?.message ??
        'Failed to save changes. Please try again.',
      );
    },
  });

  const commissionParams =
    commPeriod === 'custom'
      ? (commFrom && commTo ? { period: 'custom', from: commFrom, to: commTo } : { period: 'month' })
      : { period: commPeriod };
  const { data: commissionData } = useQuery({
    queryKey: ['vendor-commission-summary', commissionParams],
    queryFn: async () =>
      (await api.get('/vendor/commission/summary', { params: commissionParams })).data,
  });

  const approvedSpaces: Space[] = (spacesData?.items ?? []).filter(
    (s: any) => s.approvalStatus === 'APPROVED',
  );

  const bookings: Booking[] = bookingsData?.items ?? [];

  const filtered = bookings.filter((b) =>
    planFilter === 'ALL' ||
    (planFilter === 'MONTHLY' && b.bookingType === 'MONTHLY') ||
    (planFilter === 'HOURLY' && b.bookingType !== 'MONTHLY'),
  );

  const monthlyCount = bookings.filter((b) => b.bookingType === 'MONTHLY').length;
  const hourlyCount = bookings.length - monthlyCount;
  const activeMonthly = bookings.filter(isActiveMonthly).length;
  const revenueBookings = bookings.filter(isRevenue);
  const totalRevenue = revenueBookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);
  const monthlyRevenue = revenueBookings
    .filter((b) => b.bookingType === 'MONTHLY')
    .reduce((sum, b) => sum + Number(b.totalAmount), 0);

  const columns: ColumnDef<Booking>[] = [
    { key: 'ref', header: 'Reference',
      render: (b) => (
        <Box>
          {b.displayId && (
            <Typography variant="caption" fontWeight={700} display="block"
              sx={{ fontFamily: 'monospace', color: 'text.primary' }}>
              {b.displayId}
            </Typography>
          )}
          <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.disabled' }}>{b.reference}</Typography>
          {b.isDirectBooking && (
            <Box sx={{ mt: 0.25 }}>
              <StatusChip tone="primary"
                label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><User size={10} /> Walk-in</Stack>} />
            </Box>
          )}
        </Box>
      ),
    },
    { key: 'booked', header: 'Booked On',
      render: (b) => <Typography variant="caption" color="text.disabled" sx={{ whiteSpace: 'nowrap' }}>{fmt(b.createdAt)}</Typography> },
    { key: 'customer', header: 'Customer',
      render: (b) => {
        const customerName = b.isDirectBooking ? b.guestName : b.user?.fullName ?? '-';
        const customerSub = b.isDirectBooking ? b.guestPhone : b.user?.email;
        return (
          <Box>
            <Typography variant="body2" fontWeight={500}>{customerName}</Typography>
            {customerSub && <Typography variant="caption" color="text.disabled" display="block">{customerSub}</Typography>}
          </Box>
        );
      },
    },
    { key: 'vehicle', header: 'Vehicle',
      render: (b) => b.isDirectBooking ? (
        <Box>
          {b.guestVehicleNumber
            ? <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 500 }}>{b.guestVehicleNumber}</Typography>
            : <Typography variant="caption" color="text.disabled">-</Typography>}
          {b.guestVehicleModel && <Typography variant="caption" color="text.disabled" display="block">{b.guestVehicleModel}</Typography>}
        </Box>
      ) : <Typography variant="caption" color="text.disabled">-</Typography>,
    },
    { key: 'space', header: 'Space / Slot',
      render: (b) => (
        <Box>
          <Typography variant="body2">{b.slot?.location?.name}</Typography>
          <Typography variant="caption" color="text.disabled">Slot {b.slot?.code}</Typography>
        </Box>
      ),
    },
    { key: 'plan', header: 'Plan',
      render: (b) => b.bookingType === 'MONTHLY'
        ? <StatusChip tone="primary" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><CalendarRange size={10} /> Monthly</Stack>} />
        : <StatusChip tone="neutral" label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><Clock size={10} /> Hourly</Stack>} />,
    },
    { key: 'window', header: 'Window',
      render: (b) => (
        <Box>
          <Typography variant="caption">{fmt(b.startAt)}</Typography>
          <Typography variant="caption" color="text.disabled" display="block">â†’ {fmt(b.endAt)}</Typography>
        </Box>
      ),
    },
    { key: 'duration', header: 'Duration',
      render: (b) => {
        if (b.bookingType === 'MONTHLY') {
          return <><Typography component="span" variant="body2" fontWeight={700}>1</Typography><Typography component="span" variant="caption" color="text.disabled"> month</Typography></>;
        }
        const hours = Math.max(1, Math.ceil((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 3_600_000));
        return <><Typography component="span" variant="body2" fontWeight={700}>{hours}</Typography><Typography component="span" variant="caption" color="text.disabled"> hr{hours !== 1 ? 's' : ''}</Typography></>;
      },
    },
    { key: 'amount', header: 'Amount',
      render: (b) => <Typography variant="body2" fontWeight={500}>₹{Number(b.totalAmount).toLocaleString('en-IN')}</Typography>,
    },
    { key: 'commission', header: 'Commission',
      render: (b) => b.status === 'CANCELLED' ? (
        <Typography variant="caption" color="text.disabled">-</Typography>
      ) : (
        <Box>
          <Typography variant="body2" fontWeight={500}>₹{Number(b.commissionAmount ?? 0).toLocaleString('en-IN')}</Typography>
          <Box sx={{ mt: 0.25 }}>
            <StatusChip tone={b.commissionStatus === 'PAID' ? 'success' : 'danger'}
              label={
                <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                  {b.commissionStatus === 'PAID' ? <CheckCircle2 size={10} /> : <Clock size={10} />}
                  {b.commissionStatus === 'PAID' ? 'Paid' : 'Pending'}
                </Stack>
              } />
          </Box>
        </Box>
      ),
    },
    { key: 'payment', header: 'Payment',
      render: (b) => {
        const pay = paymentOf(b.status);
        return pay ? (
          <StatusChip tone={pay.tone}
            label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}>
              {pay.label === 'Paid' ? <CheckCircle2 size={10} /> : <Clock size={10} />}
              {pay.label}
            </Stack>} />
        ) : <Typography variant="caption" color="text.disabled">-</Typography>;
      },
    },
    { key: 'status', header: 'Status',
      render: (b) => (
        <Box>
          <StatusChip tone={STATUS_TONE[b.status] ?? 'neutral'}
            label={BOOKING_LABEL[b.status] ?? b.status.replace('_', ' ')} />
          {b.status === 'CANCELLED' && b.cancelReason && (
            <Typography variant="caption" color="text.disabled"
              sx={{
                display: 'block', mt: 0.25, maxWidth: 100,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
              title={b.cancelReason}
            >
              {b.cancelReason}
            </Typography>
          )}
        </Box>
      ),
    },
    { key: 'actions', header: '', align: 'right',
      render: (b) => (
        <KebabMenu>
          {b.isDirectBooking && (
            <MenuItem icon={<Pencil size={14} />} onClick={() => setEditTarget(b)}>
              Edit Guest Info
            </MenuItem>
          )}
          <MenuItem
            icon={<Ban size={14} />}
            variant="danger"
            disabled={!canCancel(b.status)}
            onClick={() => setCancelTarget(b)}
          >
            Cancel Booking
          </MenuItem>
        </KebabMenu>
      ),
    },
  ];

  return (
    <>
      <Box sx={{ p: 3 }}>
        <PageHeader
          title="Bookings"
          actions={
            <DsButton variant="solid" tone="primary" startIcon={<Plus size={14} />}
              onClick={() => setShowDirectBooking(true)}>
              Direct Booking
            </DsButton>
          }
        />

        {!isLoading && bookings.length > 0 && (
          <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <StatCard label="Total Bookings" value={bookings.length}
                caption={`${hourlyCount} hourly · ${monthlyCount} monthly`}
                icon={<CalendarCheck size={16} />} iconTone="primary" />
            </Grid>
            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <StatCard label="Active Monthly Passes" value={activeMonthly}
                caption={`${monthlyCount} total monthly`}
                icon={<CalendarRange size={16} />} iconTone="secondary" />
            </Grid>
            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <StatCard label="Total Revenue" value={formatINR(totalRevenue)}
                caption="Confirmed + completed"
                icon={<Box component="span" sx={{ fontSize: 14, fontWeight: 700 }}>₹</Box>}
                iconTone="secondary" />
            </Grid>
            <Grid item xs={12} sm={6} lg={3} sx={{ display: 'flex' }}>
              <StatCard label="Monthly Pass Revenue" value={formatINR(monthlyRevenue)}
                caption={`${((totalRevenue ? monthlyRevenue / totalRevenue : 0) * 100).toFixed(0)}% of revenue`}
                icon={<Box component="span" sx={{ fontSize: 14, fontWeight: 700 }}>₹</Box>}
                iconTone="primary" />
            </Grid>
          </Grid>
        )}

        {!isLoading && bookings.length > 0 && commissionData && (
          <DsCard sx={{ mb: 2.5 }}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" flexWrap="wrap" gap={1.5} sx={{ mb: 2 }}>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Box sx={{ color: 'warning.main', display: 'flex' }}><Percent size={16} /></Box>
                <Typography variant="subtitle2" fontWeight={700}>Commission Payable to Company</Typography>
                <StatusChip tone="warning" label={`${commissionData.rate}%`} />
              </Stack>
              <Stack alignItems="flex-end" spacing={1}>
                <Stack direction="row" spacing={0.75} flexWrap="wrap">
                  {COMMISSION_PERIODS.map(({ key, label }) => {
                    const active = commPeriod === key;
                    return (
                      <DsButton key={key} size="small"
                        variant={active ? 'solid' : 'outline'}
                        tone={active ? 'primary' : 'neutral'}
                        onClick={() => setCommPeriod(key)}>
                        {label}
                      </DsButton>
                    );
                  })}
                </Stack>
                {commPeriod === 'custom' && (
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Typography variant="caption" color="text.disabled">From</Typography>
                    <TextField size="small" type="date" value={commFrom}
                      onChange={(e) => setCommFrom(e.target.value)} sx={{ width: 160 }} />
                    <Typography variant="caption" color="text.disabled">â†’</Typography>
                    <TextField size="small" type="date" value={commTo}
                      onChange={(e) => setCommTo(e.target.value)} sx={{ width: 160 }} />
                  </Stack>
                )}
              </Stack>
            </Stack>

            <Grid container spacing={2} alignItems="stretch">
              <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
                <StatCard label="Total Commission"
                  value={formatINR(commissionData.totalCommission ?? 0)}
                  icon={<Percent size={14} />} iconTone="warning" />
              </Grid>
              <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
                <StatCard label="Paid"
                  value={formatINR(commissionData.paidCommission ?? 0)}
                  icon={<CheckCircle2 size={14} />} iconTone="secondary" />
              </Grid>
              <Grid item xs={12} sm={4} sx={{ display: 'flex' }}>
                <StatCard label="Pending"
                  value={formatINR(commissionData.pendingCommission ?? 0)}
                  icon={<Clock size={14} />} iconTone="error" />
              </Grid>
            </Grid>

            {Array.isArray(commissionData.spaces) && commissionData.spaces.length > 0 && (
              <Box sx={{ mt: 2 }}>
                <DataTable
                  rows={commissionData.spaces}
                  rowKey={(s: any) => s.id}
                  columns={[
                    { key: 'name', header: 'Space',
                      render: (s: any) => <Typography variant="body2" fontWeight={500}>{s.name}</Typography> },
                    { key: 'total', header: 'Total',
                      render: (s: any) => <Typography variant="body2" fontWeight={700}>{formatINR(s.total)}</Typography> },
                    { key: 'paid', header: 'Paid',
                      render: (s: any) => <Typography variant="body2" color="success.main">{formatINR(s.paid)}</Typography> },
                    { key: 'pending', header: 'Pending',
                      render: (s: any) => (
                        <Typography variant="body2"
                          fontWeight={s.pending > 0 ? 700 : 400}
                          color={s.pending > 0 ? 'error.main' : 'text.disabled'}>
                          {formatINR(s.pending)}
                        </Typography>
                      ),
                    },
                  ]}
                />
              </Box>
            )}
          </DsCard>
        )}

        {!isLoading && bookings.length > 0 && (
          <Stack direction="row" spacing={0.5} sx={{
            width: 'fit-content', mb: 2.5, p: 0.5, borderRadius: 1.5,
            border: 1, borderColor: 'divider', bgcolor: 'action.hover',
          }}>
            {(['ALL', 'HOURLY', 'MONTHLY'] as const).map((p) => {
              const active = planFilter === p;
              return (
                <Box key={p} component="button" onClick={() => setPlanFilter(p)}
                  sx={{
                    display: 'flex', alignItems: 'center', gap: 0.75,
                    px: 1.5, py: 0.75, borderRadius: 1, border: 'none',
                    fontSize: '0.75rem', fontWeight: 500,
                    bgcolor: active ? 'background.paper' : 'transparent',
                    boxShadow: active ? 1 : 0,
                    color: active ? 'text.primary' : 'text.secondary',
                    cursor: 'pointer',
                  }}>
                  {p === 'HOURLY' && <Clock size={12} />}
                  {p === 'MONTHLY' && <CalendarRange size={12} />}
                  {p === 'ALL' ? 'All Plans' : p.charAt(0) + p.slice(1).toLowerCase()}
                </Box>
              );
            })}
          </Stack>
        )}

        <DsCard disableContentPadding>
          <DataTable
            rows={filtered}
            rowKey={(b) => b.id}
            columns={columns}
            loading={isLoading}
            emptyText={
              bookings.length === 0 ? (
                <Stack alignItems="center" spacing={1.5} sx={{ py: 6 }}>
                  <Box sx={{
                    width: 56, height: 56, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: 'action.hover', color: 'text.disabled',
                  }}>
                    <User size={24} />
                  </Box>
                  <Typography variant="body2" color="text.secondary">No bookings yet.</Typography>
                  <DsButton size="small" variant="solid" tone="primary" startIcon={<Plus size={14} />}
                    onClick={() => setShowDirectBooking(true)}>
                    Add a walk-in booking
                  </DsButton>
                </Stack>
              ) : `No ${planFilter.toLowerCase()} bookings.`
            }
            flush
          />
        </DsCard>
      </Box>

      {showDirectBooking && (
        <DirectBookingPanel
          spaces={approvedSpaces}
          onClose={() => setShowDirectBooking(false)}
          onCreated={() => qc.invalidateQueries({ queryKey: ['vendor-bookings'] })}
        />
      )}

      {cancelTarget && (
        <CancelModal
          booking={cancelTarget}
          onClose={() => !cancelBooking.isPending && setCancelTarget(null)}
          onConfirm={(reason) => cancelBooking.mutate({ id: cancelTarget.id, reason })}
          isPending={cancelBooking.isPending}
        />
      )}

      {editTarget && (
        <EditGuestModal
          booking={editTarget}
          onClose={() => !editGuest.isPending && setEditTarget(null)}
          onSave={(data) => editGuest.mutate({ id: editTarget.id, data })}
          isPending={editGuest.isPending}
        />
      )}
    </>
  );
};

export const BookingsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <BookingsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
