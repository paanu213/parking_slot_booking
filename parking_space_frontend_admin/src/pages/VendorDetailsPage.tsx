import { useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Building2, Mail, Phone, MapPin, ShieldCheck,
  Calendar, CalendarCheck, IndianRupee, Layers, Plus,
  CheckCircle2, Clock, XCircle, Pencil, ChevronDown, ChevronUp,
  Bike, Car, Truck, ToggleLeft, ToggleRight, Sparkles, Save, X, Percent,
  UserPlus, Upload, ExternalLink,
  LayoutGrid, ParkingSquare, Receipt,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton, StatCard, StatusChip,
  Modal, FormRow, TextField, DataTable,
  Stack, Box, Typography, Grid, Tabs, Tab,
  type ColumnDef,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';
import { EditSpaceSlideOver } from '@/components/EditSpaceSlideOver';
import { PendingChanges } from '@/components/PendingChanges';
import { VendorProfileChanges } from '@/components/VendorProfileChanges';
import { KycSection } from '@/components/KycSection';
import { AmenityIcon } from '@ps/ui';

// ── Constants ────────────────────────────────────────────────────────────────
const VENDOR_STATUS_CLS: Record<string, string> = {
  PENDING:  'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  APPROVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  REJECTED: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  INACTIVE: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
};

const SPACE_STATUS_META: Record<string, { label: string; cls: string; Icon: typeof Clock }> = {
  PENDING_REVIEW: {
    label: 'Pending Review',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    Icon: Clock,
  },
  APPROVED: {
    label: 'Approved',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
    Icon: XCircle,
  },
};

const VT_MAP: Record<string, { Icon: typeof Car; label: string }> = {
  TWO_WHEELER:  { Icon: Bike,  label: '2-Wheeler' },
  FOUR_WHEELER: { Icon: Car,   label: '4-Wheeler' },
  HEAVY:        { Icon: Truck, label: 'Heavy' },
  CAR:          { Icon: Car,   label: '4-Wheeler' },
};

// Editable vehicle types — legacy 'CAR' rows get saved as 'FOUR_WHEELER'.
const VT_OPTIONS = [
  { value: 'TWO_WHEELER',  label: '2-Wheeler', Icon: Bike  },
  { value: 'FOUR_WHEELER', label: '4-Wheeler', Icon: Car   },
  { value: 'HEAVY',        label: 'Heavy',     Icon: Truck },
] as const;

const normalizeVT = (v: string) => (v === 'CAR' ? 'FOUR_WHEELER' : v);

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const fmtINR = (n?: number | null) =>
  `₹${Number(n ?? 0).toLocaleString('en-IN')}`;

// ── Tabs ───────────────────────────────────────────────────────────────────────
type TabKey = 'overview' | 'spaces' | 'bookings' | 'commission';
const TABS: { key: TabKey; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview',   label: 'Overview',   icon: LayoutGrid },
  { key: 'spaces',     label: 'Spaces',     icon: ParkingSquare },
  { key: 'bookings',   label: 'Bookings',   icon: Receipt },
  { key: 'commission', label: 'Commission', icon: Percent },
];

// ── Commission date-range filter ───────────────────────────────────────────────
type CommissionPeriod = 'day' | 'month' | 'year' | 'fy' | 'custom';

const COMMISSION_PERIODS: { key: CommissionPeriod; label: string }[] = [
  { key: 'day',   label: 'Today' },
  { key: 'month', label: 'Month' },
  { key: 'year',  label: 'Year' },
  { key: 'fy',    label: 'FY' },
  { key: 'custom', label: 'Custom' },
];

const CommissionFilterBar = ({
  period, onPeriod, from, to, onFrom, onTo,
}: {
  period: CommissionPeriod;
  onPeriod: (p: CommissionPeriod) => void;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
}) => (
  <div className="flex flex-col items-end gap-2">
    <div className="flex flex-wrap gap-1">
      {COMMISSION_PERIODS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onPeriod(key)}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
            period === key
              ? 'bg-amber-500 text-white'
              : 'bg-white text-slate-600 hover:bg-amber-100 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
    {period === 'custom' && (
      <div className="flex items-center gap-2 text-xs">
        <span className="text-slate-400">From</span>
        <input type="date" value={from} onChange={(e) => onFrom(e.target.value)}
               className="input w-36 text-xs sm:w-40" />
        <span className="text-slate-400">→</span>
        <input type="date" value={to} onChange={(e) => onTo(e.target.value)}
               className="input w-36 text-xs sm:w-40" />
      </div>
    )}
  </div>
);

// ── Slot row (inline edit + status toggle) ───────────────────────────────────
const SlotRow = ({
  slot, onToggleStatus, onSaveEdit, onViewBookings, isToggling, isSaving,
}: {
  slot: any;
  onToggleStatus: () => void;
  onSaveEdit: (
    code: string,
    hourlyPrice: string,
    dailyPrice: string,
    monthlyPrice: string,
    vehicleType: string,
  ) => void;
  onViewBookings: () => void;
  isToggling: boolean;
  isSaving: boolean;
}) => {
  const [editing, setEditing]         = useState(false);
  const [code, setCode]               = useState(slot.code);
  const [price, setPrice]             = useState(String(slot.hourlyPrice ?? ''));
  const [daily, setDaily]             = useState(slot.dailyPrice   != null ? String(slot.dailyPrice)   : '');
  const [monthly, setMonthly]         = useState(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');
  const [vehicleType, setVehicleType] = useState(normalizeVT(slot.vehicleType));
  const vt = VT_MAP[slot.vehicleType] ?? { Icon: Car, label: slot.vehicleType };

  const handleSave = () => {
    onSaveEdit(code.trim(), price, daily, monthly, vehicleType);
    setEditing(false);
  };

  const handleCancel = () => {
    setCode(slot.code);
    setPrice(String(slot.hourlyPrice ?? ''));
    setDaily(slot.dailyPrice     != null ? String(slot.dailyPrice)   : '');
    setMonthly(slot.monthlyPrice != null ? String(slot.monthlyPrice) : '');
    setVehicleType(normalizeVT(slot.vehicleType));
    setEditing(false);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
          <vt.Icon className="h-4 w-4 text-slate-600 dark:text-slate-300" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold font-mono">{slot.code}</p>
          <p className="text-xs text-slate-400">
            {vt.label} · ₹{Number(slot.hourlyPrice ?? 0).toLocaleString('en-IN')}/hr
            {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && (
              <> · ₹{Number(slot.dailyPrice).toLocaleString('en-IN')}/day</>
            )}
            {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && (
              <> · ₹{Number(slot.monthlyPrice).toLocaleString('en-IN')}/mo</>
            )}
          </p>
        </div>
        <span className={`shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
          slot.status === 'ACTIVE'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
        }`}>
          {slot.status}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            title="View slot bookings"
            onClick={onViewBookings}
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            Bookings
          </button>
          <button
            title="Edit slot"
            onClick={() => setEditing((e) => !e)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            title={slot.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
            disabled={isToggling}
            onClick={onToggleStatus}
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {slot.status === 'ACTIVE'
              ? <ToggleRight className="h-4 w-4 text-emerald-500" />
              : <ToggleLeft  className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {editing && (
        <div className="border-t border-slate-100 bg-slate-50 px-3 py-3 dark:border-slate-800 dark:bg-slate-900/40">
          {/* Vehicle type picker (segmented) */}
          <label className="mb-1 block text-xs text-slate-500">Vehicle Type</label>
          <div className="mb-3 inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            {VT_OPTIONS.map((opt) => {
              const active = vehicleType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setVehicleType(opt.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <opt.Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Code + prices + actions */}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[160px] flex-1">
              <label className="mb-1 block text-xs text-slate-500">Slot Code</label>
              <input className="input w-full text-sm" value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            <div className="w-24">
              <label className="mb-1 block text-xs text-slate-500">Hourly (₹)</label>
              <input type="number" min="0" className="input w-full text-sm" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="w-28">
              <label className="mb-1 block text-xs text-slate-500">Daily (₹)</label>
              <input
                type="number" min="0" placeholder="Optional"
                className="input w-full text-sm"
                value={daily}
                onChange={(e) => setDaily(e.target.value)}
              />
            </div>
            <div className="w-28">
              <label className="mb-1 block text-xs text-slate-500">Monthly (₹)</label>
              <input
                type="number" min="0" placeholder="Optional"
                className="input w-full text-sm"
                value={monthly}
                onChange={(e) => setMonthly(e.target.value)}
              />
            </div>
            <button
              className="btn-primary text-xs disabled:opacity-50"
              // Hourly is required by the backend (`.positive()`). Disable
              // Save when code or hourly is empty — prevents an invalid
              // zero-hourly submission that would 400 silently.
              disabled={isSaving || code.trim() === '' || price.trim() === '' || Number(price) <= 0}
              onClick={handleSave}
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
            <button className="btn-ghost text-xs" onClick={handleCancel}>Cancel</button>
          </div>
          <p className="mt-1 text-[10px] text-slate-400">
            Hourly is required. Daily = 24-hour pass, Monthly = 30-day subscription — leave either blank to disable that tier for this slot.
          </p>
        </div>
      )}
    </div>
  );
};

// Label/value row for the space "Details" panel.
const SpaceField = ({
  label, value, full,
}: { label: string; value?: React.ReactNode; full?: boolean }) => {
  if (value == null || value === '') return null;
  return (
    <div className={full ? 'sm:col-span-2' : ''}>
      <dt className="mb-0.5 text-xs text-slate-400">{label}</dt>
      <dd className="break-words text-slate-700 dark:text-slate-200">{value}</dd>
    </div>
  );
};

// ── Space card (fully interactive — approve/reject/slots/edit, all inline) ───
const SpaceCard = ({
  space, onEdit,
}: {
  space: any;
  onEdit: (s: any) => void;
}) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [detailsExpanded, setDetailsExpanded]     = useState(false);
  const [slotsExpanded, setSlotsExpanded]         = useState(false);
  const [amenitiesExpanded, setAmenitiesExpanded] = useState(false);
  const [editingAmenities, setEditingAmenities]   = useState(false);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<string[]>([]);
  const [isRejecting, setIsRejecting]   = useState(false);
  const [rejectMode, setRejectMode]     = useState<'space' | 'edits'>('space');
  const [rejectNote, setRejectNote]     = useState('');

  // Master amenities list — fetched only when the user opens edit mode
  const { data: amenityListData } = useQuery({
    queryKey: ['admin-amenities'],
    queryFn:  async () => (await api.get('/admin/amenities')).data,
    enabled:  editingAmenities,
  });
  const allAmenities: any[] = amenityListData?.items ?? [];

  // ── Mutations (scoped to a single space) ─────────────────────────────────
  // Prefix invalidation (no id in the key): URL params are display IDs like
  // `SP0018` / `VN0012`, so a cache entry could be keyed by either the
  // display ID or the CUID. Exact-key invalidation misses one of them and
  // the view keeps showing stale data until a manual refresh.
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['vendor-details'] });
    qc.invalidateQueries({ queryKey: ['space-details'] });
    qc.invalidateQueries({ queryKey: ['admin-space'] });
    qc.invalidateQueries({ queryKey: ['admin-spaces'] });
  };

  const approve = useMutation({
    mutationFn: () => api.post(`/admin/spaces/${space.id}/approve`),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: (note: string) => api.post(`/admin/spaces/${space.id}/reject`, { note }),
    onSuccess: () => { invalidate(); setIsRejecting(false); setRejectNote(''); },
  });
  const rejectEdits = useMutation({
    mutationFn: (note: string) => api.post(`/admin/spaces/${space.id}/reject-edits`, { note }),
    onSuccess: () => { invalidate(); setIsRejecting(false); setRejectNote(''); },
  });
  const toggleActive = useMutation({
    mutationFn: (isActive: boolean) => api.patch(`/admin/locations/${space.id}/status`, { isActive }),
    onSuccess: invalidate,
  });
  const toggleSlotStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/slots/${id}/status`, { status }),
    onSuccess: invalidate,
  });
  const updateSlot = useMutation({
    mutationFn: ({ id, code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType }: {
      id: string; code: string; hourlyPrice: number;
      dailyPrice: number | null;
      monthlyPrice: number | null; vehicleType: string;
    }) => api.patch(`/admin/slots/${id}`, { code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType }),
    onSuccess: invalidate,
  });
  // Add a slot directly (admin action — no approval step). Slot code is
  // generated server-side (`S01`, `S02`, …) based on the location, so the
  // payload intentionally omits `code`.
  const [newSlot, setNewSlot] = useState({
    vehicleType: 'FOUR_WHEELER', hourlyPrice: '', dailyPrice: '', monthlyPrice: '',
  });
  const addSlot = useMutation({
    mutationFn: () => {
      const dp = newSlot.dailyPrice.trim();
      const mp = newSlot.monthlyPrice.trim();
      return api.post(`/admin/locations/${space.id}/slots`, {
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
  const saveAmenities = useMutation({
    mutationFn: (amenityIds: string[]) =>
      api.put(`/admin/locations/${space.id}/amenities`, { amenityIds }),
    onSuccess: () => { invalidate(); setEditingAmenities(false); },
  });

  // ── Derived ──────────────────────────────────────────────────────────────
  const meta            = SPACE_STATUS_META[space.approvalStatus] ?? SPACE_STATUS_META.PENDING_REVIEW;
  const StatusIcon      = meta.Icon;
  const isApproved      = space.approvalStatus === 'APPROVED';
  const hasPendingEdits = Boolean(space.pendingData);
  const cover           = space.images?.[0]?.url;
  const anyPending      = approve.isPending || reject.isPending || rejectEdits.isPending || toggleActive.isPending;

  const openReject = (mode: 'space' | 'edits') => {
    setRejectMode(mode); setRejectNote(''); setIsRejecting(true);
  };

  return (
    <div className="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4">
        {/* Thumbnail */}
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
          {cover ? (
            <img src={cover} alt={space.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <Building2 className="h-5 w-5" />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {space.displayId && (
              <span className="rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300">
                {space.displayId}
              </span>
            )}
            <h3 className="font-semibold">{space.name}</h3>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${meta.cls}`}>
              <StatusIcon className="h-3 w-3" /> {meta.label}
            </span>
            {isApproved && !space.isActive && (
              <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                Inactive
              </span>
            )}
            {hasPendingEdits && (
              <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                Has pending edits
              </span>
            )}
          </div>

          <p className="inline-flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="h-3 w-3" />
            {[space.addressLine, space.area, space.city, space.state, space.pincode].filter(Boolean).join(', ')}
          </p>
          <p className="text-xs text-slate-400">
            <Layers className="mr-1 inline h-3 w-3" />
            {space.slots?.length ?? 0} slot{space.slots?.length !== 1 ? 's' : ''}
          </p>

          {space.approvalStatus === 'REJECTED' && space.approvalNote && (
            <div className="mt-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-300">
              <span className="font-medium">Rejection note: </span>{space.approvalNote}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {space.approvalStatus === 'PENDING_REVIEW' && (
            <>
              <button className="btn-primary text-xs" disabled={approve.isPending} onClick={() => approve.mutate()}>
                {approve.isPending ? 'Approving…' : 'Approve'}
              </button>
              <button
                className="btn-ghost text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                onClick={() => openReject('space')}
              >
                Reject
              </button>
            </>
          )}

          {isApproved && hasPendingEdits && (
            <>
              <button className="btn-primary text-xs" disabled={approve.isPending} onClick={() => approve.mutate()}>
                {approve.isPending ? 'Approving…' : 'Approve Changes'}
              </button>
              <button
                className="btn-ghost text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20"
                onClick={() => openReject('edits')}
              >
                Reject Changes
              </button>
            </>
          )}

          <button
            onClick={() => setDetailsExpanded((s) => !s)}
            className="btn-ghost flex items-center gap-1 text-xs"
          >
            <Building2 className="h-3.5 w-3.5" />
            Details
            {detailsExpanded
              ? <ChevronUp className="h-3.5 w-3.5" />
              : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => setSlotsExpanded((s) => !s)}
            className="btn-ghost flex items-center gap-1 text-xs"
          >
            <Layers className="h-3.5 w-3.5" />
            Slots ({space.slots?.length ?? 0})
            {slotsExpanded
              ? <ChevronUp className="h-3.5 w-3.5" />
              : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => setAmenitiesExpanded((s) => !s)}
            className="btn-ghost flex items-center gap-1 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Amenities ({space.amenities?.length ?? 0})
            {amenitiesExpanded
              ? <ChevronUp className="h-3.5 w-3.5" />
              : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <KebabMenu>
            {isApproved && (
              <MenuItem
                disabled={anyPending}
                onClick={() => toggleActive.mutate(!space.isActive)}
              >
                {space.isActive ? 'Deactivate Space' : 'Activate Space'}
              </MenuItem>
            )}
          </KebabMenu>
        </div>
      </div>

      {/* Change comparison — shown whenever the space has pending vendor edits */}
      {hasPendingEdits && <PendingChanges space={space} />}

      {/* Details expander — identity + address + location + description +
          photos. Amenities live in their own expander below (no duplicate
          listing here). The Edit button opens the full slide-over scoped
          to exactly these fields (name, description, address parts,
          landmark), so the admin can edit what they see in one place. */}
      {detailsExpanded && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Space details
            </p>
            <button
              onClick={() => onEdit(space)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
            >
              <Pencil className="h-3 w-3" /> Edit details
            </button>
          </div>

          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
            <SpaceField
              full
              label="Address"
              value={
                [space.addressLine, space.area, space.city, space.district, space.state, space.pincode]
                  .map((p) => (typeof p === 'string' ? p.trim() : p))
                  .filter(Boolean)
                  .join(', ') || '-'
              }
            />
            {space.landmark && <SpaceField label="Landmark" value={space.landmark} full />}
            {space.latitude != null && space.longitude != null && (
              <SpaceField
                full
                label="Location"
                value={
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${space.latitude},${space.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 underline hover:text-brand-700 dark:text-brand-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View on Google Maps
                    <span className="ml-1 font-mono text-xs text-slate-400">
                      ({Number(space.latitude).toFixed(6)}, {Number(space.longitude).toFixed(6)})
                    </span>
                  </a>
                }
              />
            )}
            {space.description && <SpaceField label="Description" value={space.description} full />}
          </dl>

          {/* Photos — part of the space's identity, grouped under Details. */}
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Photos ({space.images?.length ?? 0})
            </p>
            {(space.images?.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-400">No photos uploaded.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {space.images.map((img: any) => (
                  <a key={img.id} href={img.url} target="_blank" rel="noreferrer"
                     className="aspect-video overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                    <img src={img.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {hasPendingEdits && (
            <p className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700 dark:border-blue-800/40 dark:bg-blue-900/20 dark:text-blue-300">
              Vendor edits are waiting for your review above. Use Approve Changes / Reject Changes, or click Edit details to override them yourself.
            </p>
          )}
        </div>
      )}

      {/* Slot management panel. Each row edits its own slot inline via
          SlotRow; a dashed add-row at the bottom creates new slots. Slot
          code is auto-generated server-side, so the form only asks for
          vehicle type + prices. */}
      {slotsExpanded && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/40">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Slots ({space.slots?.length ?? 0})
          </p>
          <div className="space-y-2">
            {(space.slots ?? []).map((slot: any) => (
              <SlotRow
                key={slot.id}
                slot={slot}
                isToggling={toggleSlotStatus.isPending}
                isSaving={updateSlot.isPending}
                onViewBookings={() =>
                  navigate(`/slots/${slot.id}/bookings?backTo=${encodeURIComponent(`/vendors/${space.vendorId}`)}`)
                }
                onToggleStatus={() =>
                  toggleSlotStatus.mutate({
                    id: slot.id,
                    status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                  })
                }
                onSaveEdit={(code, hourlyPrice, dailyPrice, monthlyPrice, vehicleType) => {
                  const dp = dailyPrice.trim();
                  const mp = monthlyPrice.trim();
                  updateSlot.mutate({
                    id: slot.id,
                    code,
                    hourlyPrice: Number(hourlyPrice),
                    dailyPrice:   dp === '' ? null : Number(dp),
                    monthlyPrice: mp === '' ? null : Number(mp),
                    vehicleType,
                  });
                }}
              />
            ))}
          </div>

          {/* Add a slot directly (no approval needed). Code is assigned
              server-side (`S01`, `S02`, …) so the admin no longer types it. */}
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Add New Slot
            </p>
            <div className="grid gap-2 sm:grid-cols-5">
              <select className="input text-sm" value={newSlot.vehicleType}
                      onChange={(e) => setNewSlot((s) => ({ ...s, vehicleType: e.target.value }))}>
                <option value="TWO_WHEELER">2-Wheeler</option>
                <option value="FOUR_WHEELER">4-Wheeler</option>
                <option value="HEAVY">Heavy</option>
              </select>
              <input className="input text-sm" type="number" min="0" placeholder="Hourly ₹" value={newSlot.hourlyPrice}
                     onChange={(e) => setNewSlot((s) => ({ ...s, hourlyPrice: e.target.value }))} />
              <input className="input text-sm" type="number" min="0" placeholder="Daily ₹ (optional)" value={newSlot.dailyPrice}
                     onChange={(e) => setNewSlot((s) => ({ ...s, dailyPrice: e.target.value }))} />
              <input className="input text-sm" type="number" min="0" placeholder="Monthly ₹ (optional)" value={newSlot.monthlyPrice}
                     onChange={(e) => setNewSlot((s) => ({ ...s, monthlyPrice: e.target.value }))} />
              <button className="btn-primary text-sm"
                      disabled={addSlot.isPending || newSlot.hourlyPrice.trim() === ''}
                      onClick={() => addSlot.mutate()}>
                {addSlot.isPending ? 'Adding…' : '+ Add Slot'}
              </button>
            </div>
            {addSlot.isError && <p className="mt-1 text-xs text-red-500">Could not add slot. Please try again.</p>}
            <p className="mt-1 text-[10px] text-slate-400">Slot code is auto-generated. Added directly, no separate approval.</p>
          </div>
        </div>
      )}

      {/* Amenities panel — display + inline edit */}
      {amenitiesExpanded && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Amenities ({space.amenities?.length ?? 0})
            </p>
            {!editingAmenities ? (
              <button
                onClick={() => {
                  setSelectedAmenityIds((space.amenities ?? []).map((a: any) => a.amenityId));
                  setEditingAmenities(true);
                }}
                className="btn-ghost text-xs"
              >
                <Pencil className="mr-1 h-3 w-3" />
                Edit Amenities
              </button>
            ) : (
              <div className="flex gap-1.5">
                <button
                  className="btn-primary flex items-center gap-1 text-xs disabled:opacity-50"
                  disabled={saveAmenities.isPending}
                  onClick={() => saveAmenities.mutate(selectedAmenityIds)}
                >
                  <Save className="h-3 w-3" />
                  {saveAmenities.isPending ? 'Saving…' : 'Save'}
                </button>
                <button
                  className="btn-ghost text-xs"
                  onClick={() => setEditingAmenities(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Display mode */}
          {!editingAmenities && (
            (space.amenities?.length ?? 0) === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900/40">
                No amenities added yet. Click "Edit Amenities" to add some.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {space.amenities.map((a: any) => (
                  <span
                    key={a.amenityId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <AmenityIcon icon={a.amenity?.icon ?? ''} className="h-3.5 w-3.5" />
                    {a.amenity?.name ?? '-'}
                  </span>
                ))}
              </div>
            )
          )}

          {/* Edit mode — toggleable grid of all amenities */}
          {editingAmenities && (
            <>
              {allAmenities.length === 0 ? (
                <p className="text-center text-xs text-slate-400">Loading amenities…</p>
              ) : (
                <>
                  <p className="mb-2 text-xs text-slate-500">
                    Click to toggle. <span className="font-medium">{selectedAmenityIds.length}</span> selected.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {allAmenities.map((a: any) => {
                      const selected = selectedAmenityIds.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAmenityIds((ids) =>
                            ids.includes(a.id) ? ids.filter((x) => x !== a.id) : [...ids, a.id],
                          )}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                            selected
                              ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-900/30 dark:text-brand-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {selected
                            ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                            : <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300 dark:border-slate-600" />}
                          <AmenityIcon icon={a.icon ?? ''} className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{a.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  {saveAmenities.isError && (
                    <p className="mt-2 text-xs text-red-600">Failed to save amenities. Try again.</p>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* Reject panel */}
      {isRejecting && (
        <div className="border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            {rejectMode === 'edits'
              ? 'Reason for rejecting vendor changes:'
              : 'Rejection reason (shown to vendor):'}
          </p>
          <textarea
            className="input w-full text-sm"
            rows={2}
            placeholder={rejectMode === 'edits'
              ? 'Explain why the changes are not approved…'
              : 'Explain why this space is being rejected…'}
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <button
              className="btn-primary text-xs bg-red-600 hover:bg-red-700"
              disabled={reject.isPending || rejectEdits.isPending}
              onClick={() =>
                rejectMode === 'edits'
                  ? rejectEdits.mutate(rejectNote)
                  : reject.mutate(rejectNote)
              }
            >
              {reject.isPending || rejectEdits.isPending
                ? 'Rejecting…'
                : rejectMode === 'edits' ? 'Confirm Reject Changes' : 'Confirm Reject'}
            </button>
            <button className="btn-ghost text-xs" onClick={() => { setIsRejecting(false); setRejectNote(''); }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// Shared refresh fan-out for anything that patches a vendor row. Prefix
// invalidation (no id in the key) is required because URL params are
// display IDs while mutations only know the CUID — exact-key invalidate
// otherwise misses one of the cache entries.
const useVendorMutationRefresh = () => {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['vendor-details'] });
    qc.invalidateQueries({ queryKey: ['vendors'] });
    qc.invalidateQueries({ queryKey: ['admin-spaces'] });
    qc.invalidateQueries({ queryKey: ['space-details'] });
    qc.invalidateQueries({ queryKey: ['admin-bookings'] });
  };
};

// Single modal covering both business-facing and owner-account fields.
// Combined card → combined edit dialog — the admin never needs two trips.
const VendorProfileEditModal = ({
  vendor, onClose,
}: { vendor: any; onClose: () => void }) => {
  const refresh = useVendorMutationRefresh();
  const [form, setForm] = useState({
    businessName: vendor.businessName ?? '',
    contactPhone: vendor.contactPhone ?? '',
    fullName:     vendor.user?.fullName ?? '',
    phone:        vendor.user?.phone ?? '',
    email:        vendor.user?.email ?? '',
  });
  const [err, setErr] = useState('');
  const set = (k: keyof typeof form) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v }));
  const setPhone = (k: keyof typeof form) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v.replace(/\D/g, '').slice(0, 10) }));

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/vendors/${vendor.id}`, {
      businessName: form.businessName.trim() || undefined,
      contactPhone: form.contactPhone.trim() || undefined,
      fullName:     form.fullName.trim()     || undefined,
      phone:        form.phone.trim()        || undefined,
      email:        form.email.trim()        || undefined,
    }),
    onSuccess: () => { refresh(); onClose(); },
    onError:   (e: any) => setErr(e?.response?.data?.error?.message ?? 'Could not save. Please try again.'),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit Vendor & Owner"
      maxWidth="sm"
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose} disabled={save.isPending}>
            Cancel
          </DsButton>
          <DsButton
            startIcon={<Save size={14} />}
            loading={save.isPending}
            onClick={() => { setErr(''); save.mutate(); }}
          >
            Save
          </DsButton>
        </>
      }
    >
      <Stack spacing={2}>
        <Typography variant="caption" fontWeight={700} color="text.secondary"
          sx={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.65rem' }}
        >
          Business
        </Typography>
        <FormRow label="Business Name">
          <TextField fullWidth value={form.businessName} onChange={(e) => set('businessName')(e.target.value)} />
        </FormRow>
        <FormRow label="Business Contact Phone">
          <TextField
            fullWidth type="tel"
            inputProps={{ inputMode: 'numeric', maxLength: 10 }}
            value={form.contactPhone}
            onChange={(e) => setPhone('contactPhone')(e.target.value)}
          />
        </FormRow>

        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary"
            sx={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.65rem', mb: 1.5, display: 'block' }}
          >
            Owner / Account
          </Typography>
          <Stack spacing={2}>
            <FormRow label="Full Name">
              <TextField fullWidth value={form.fullName} onChange={(e) => set('fullName')(e.target.value)} />
            </FormRow>
            <FormRow label="Personal Phone">
              <TextField
                fullWidth type="tel"
                inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                value={form.phone}
                onChange={(e) => setPhone('phone')(e.target.value)}
              />
            </FormRow>
            <FormRow label="Email">
              <TextField fullWidth type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} />
            </FormRow>
          </Stack>
        </Box>
        {err && <Typography variant="caption" color="error.main">{err}</Typography>}
      </Stack>
    </Modal>
  );
};

// ── Main page ────────────────────────────────────────────────────────────────
const VendorDetailsPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // Go back to the previous page when there's a real history entry (e.g.
  // navigated from a Space Details page's "View vendor" link). When the
  // vendor URL was opened directly (bookmark, hard refresh), fall back to
  // the vendors list so the user doesn't get a dead button.
  const goBack = () => {
    if ((location.key ?? 'default') !== 'default') navigate(-1);
    else navigate('/vendors');
  };
  const qc = useQueryClient();
  const [editSpace, setEditSpace] = useState<any | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileFlash, setProfileFlash] = useState<string | null>(null);
  // Tabbed layout — only the active tab renders its heavy content (spaces
  // with slot management, booking table, commission fetch), keeping the
  // page responsive on vendors with lots of inventory.
  const [tab, setTab] = useState<TabKey>('overview');

  const { data, isLoading, error } = useQuery({
    queryKey: ['vendor-details', id],
    queryFn: async () => (await api.get(`/admin/vendors/${id}`)).data,
    enabled: Boolean(id),
  });

  const toggleStatus = useMutation({
    mutationFn: (status: 'INACTIVE' | 'APPROVED') => api.patch(`/admin/vendors/${id}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-details'] });
      qc.invalidateQueries({ queryKey: ['vendors'] });
    },
  });

  const [commPeriod, setCommPeriod] = useState<CommissionPeriod>('month');
  const [commFrom, setCommFrom] = useState('');
  const [commTo, setCommTo] = useState('');
  const commissionParams =
    commPeriod === 'custom'
      ? (commFrom && commTo ? { period: 'custom', from: commFrom, to: commTo } : { period: 'month' })
      : { period: commPeriod };
  const { data: commData } = useQuery({
    queryKey: ['vendor-commission', id, commissionParams],
    queryFn: async () => (await api.get(`/admin/vendors/${id}/commission`, { params: commissionParams })).data,
    // Only fetch when the Commission tab is open — this endpoint aggregates
    // over bookings and can be slow for large vendors.
    enabled: Boolean(id) && tab === 'commission',
  });

  if (isLoading) {
    return (
      <section className="space-y-4 p-6">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-40 w-full" />
        <div className="skeleton h-60 w-full" />
      </section>
    );
  }

  if (error || !data?.vendor) {
    return (
      <section className="p-6">
        <button
          onClick={goBack}
          className="mb-4 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          <ArrowLeft className="h-3 w-3" />
          Back
        </button>
        <div className="card p-10 text-center text-sm text-red-500">
          Vendor not found.
        </div>
      </section>
    );
  }

  const v: any           = data.vendor;
  const origin: any      = data.origin ?? {};
  const stats            = data.stats ?? {};
  const locations: any[] = v.locations ?? [];
  const bookings: any[]  = data.bookings ?? [];
  const statusTone: React.ComponentProps<typeof StatusChip>['tone'] =
    v.status === 'APPROVED' ? 'success'
    : v.status === 'PENDING'  ? 'warning'
    : v.status === 'REJECTED' ? 'danger'
    : 'neutral';

  return (
    <Box sx={{ p: 3 }}>
      {/* Back link */}
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={goBack}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back
      </DsButton>

      <PageHeader
        title={
          <Stack direction="row" alignItems="center" spacing={1.5}>
            {/* Display ID intentionally omitted here — subtitle below already
                shows "Vendor ID VN0015" alongside the joined date. */}
            <Box component="span">{v.businessName}</Box>
            <StatusChip tone={statusTone} label={v.status} />
          </Stack>
        }
        subtitle={
          <>Joined {fmtDate(v.createdAt)} · Vendor ID <Box component="span" sx={{ fontFamily: 'monospace' }}>{v.displayId ?? v.id}</Box></>
        }
        actions={
          <>
            {/* Per-section edit lives on each card; no top-level "Edit Vendor" here. */}
            {v.status === 'INACTIVE' ? (
              <DsButton
                size="small" tone="secondary"
                startIcon={<ToggleRight size={14} />}
                loading={toggleStatus.isPending}
                onClick={() => toggleStatus.mutate('APPROVED')}
              >
                Activate
              </DsButton>
            ) : v.status === 'APPROVED' ? (
              <DsButton
                size="small" variant="outline" tone="danger"
                startIcon={<ToggleLeft size={14} />}
                loading={toggleStatus.isPending}
                onClick={() => toggleStatus.mutate('INACTIVE')}
              >
                Deactivate
              </DsButton>
            ) : null}
            <DsButton
              size="small"
              startIcon={<Plus size={14} />}
              onClick={() => navigate(`/spaces/add?vendorId=${v.id}&vendorName=${encodeURIComponent(v.businessName ?? '')}`)}
            >
              Add Parking Space
            </DsButton>
          </>
        }
      />

      {/* ── Pending profile-edit request (current vs requested) ── */}
      {profileFlash && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-900/20 dark:text-emerald-300">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> {profileFlash}</span>
          <button onClick={() => setProfileFlash(null)} className="text-xs font-medium hover:underline">Dismiss</button>
        </div>
      )}
      {v.pendingProfileData && (
        <VendorProfileChanges
          vendor={v}
          onDone={(msg) => {
            setProfileFlash(msg);
            // Approving/rejecting profile edits rewrites the vendor's visible
            // fields; refresh every list and detail view that renders them.
            qc.invalidateQueries({ queryKey: ['vendor-details'] });
            qc.invalidateQueries({ queryKey: ['vendors'] });
            qc.invalidateQueries({ queryKey: ['admin-spaces'] });
            qc.invalidateQueries({ queryKey: ['space-details'] });
          }}
        />
      )}

      {/* ── Quick stats (always visible across tabs) ── */}
      <Grid container spacing={2} sx={{ mb: 2.5 }}>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Parking Spaces"
            value={stats.spaces ?? 0}
            icon={<Building2 size={16} />}
            iconTone="primary"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Total Slots"
            value={stats.slots ?? 0}
            icon={<Layers size={16} />}
            iconTone="primary"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Confirmed Bookings"
            value={stats.bookingsConfirmed ?? 0}
            caption={`${stats.bookingsTotal ?? 0} total`}
            icon={<CalendarCheck size={16} />}
            iconTone="secondary"
          />
        </Grid>
        <Grid item xs={6} lg={3}>
          <StatCard
            label="Revenue"
            value={fmtINR(stats.revenue)}
            icon={<IndianRupee size={16} />}
            iconTone="warning"
          />
        </Grid>
      </Grid>

      {/* ── Tab bar ── */}
      <Box sx={{
        mb: 2.5,
        borderBottom: '1px solid', borderColor: 'divider',
        position: 'sticky', top: 0, bgcolor: 'background.default', zIndex: 2,
      }}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v as TabKey)}
          variant="scrollable" scrollButtons="auto"
          sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, textTransform: 'none', fontWeight: 600 } }}
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const count =
              key === 'spaces'   ? locations.length :
              key === 'bookings' ? (stats.bookingsTotal ?? bookings.length) :
              undefined;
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

      {tab === 'commission' && (
      <DsCard
        sx={{ mb: 2.5, borderColor: 'warning.light', bgcolor: 'rgba(245,158,11,0.04)' }}
        title={
          <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
            <Percent size={16} color="var(--mui-palette-warning-main, #b45309)" />
            <Typography variant="subtitle2" fontWeight={700}>
              Commission Owed by this Vendor
            </Typography>
            {commData?.rate != null && (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex', alignItems: 'center', gap: 0.5,
                  px: 1.25, py: 0.4, borderRadius: '999px',
                  bgcolor: '#d97706', color: '#fff',
                  fontSize: '0.75rem', fontWeight: 700, lineHeight: 1.4,
                  letterSpacing: '0.01em',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
                }}
              >
                <Percent size={12} />
                Platform fee: {commData.rate}%
              </Box>
            )}
          </Stack>
        }
        action={
          <CommissionFilterBar
            period={commPeriod} onPeriod={setCommPeriod}
            from={commFrom} to={commTo} onFrom={setCommFrom} onTo={setCommTo}
          />
        }
      >
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <StatCard
              label="Total Commission"
              value={fmtINR(commData?.total ?? 0)}
              icon={<Percent size={16} />}
              iconTone="warning"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard
              label="Received"
              value={fmtINR(commData?.paid ?? 0)}
              icon={<CheckCircle2 size={16} />}
              iconTone="secondary"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <StatCard
              label="Pending Collection"
              value={fmtINR(commData?.pending ?? 0)}
              icon={<Clock size={16} />}
              iconTone="error"
            />
          </Grid>
        </Grid>

        {(commData?.bySpace?.length ?? 0) > 0 && (
          <Box sx={{ mt: 2 }}>
            <DataTable
              rows={commData?.bySpace ?? []}
              rowKey={(s: any) => s.locationId}
              flush
              columns={[
                {
                  key: 'name', header: 'Space',
                  render: (s: any) => (
                    <Box>
                      <Typography variant="body2" fontWeight={600}>{s.name}</Typography>
                      {s.city && <Typography variant="caption" color="text.secondary">{s.city}</Typography>}
                    </Box>
                  ),
                },
                { key: 'total', header: 'Total', align: 'right',
                  render: (s: any) => <Typography variant="body2" fontWeight={700}>{fmtINR(s.total)}</Typography> },
                { key: 'paid', header: 'Received', align: 'right',
                  render: (s: any) => <Typography variant="body2" color="success.dark">{fmtINR(s.paid)}</Typography> },
                { key: 'pending', header: 'Pending', align: 'right',
                  render: (s: any) => (
                    <Typography variant="body2"
                      color={s.pending > 0 ? 'error.main' : 'text.disabled'}
                      fontWeight={s.pending > 0 ? 700 : 400}
                    >
                      {fmtINR(s.pending)}
                    </Typography>
                  ),
                },
              ]}
            />
          </Box>
        )}
      </DsCard>
      )}

      {tab === 'overview' && (
      <>
      {/* ── Vendor profile (business + owner combined into one card) ── */}
      <DsCard
        title="Vendor Details"
        sx={{ mb: 2.5 }}
        action={
          <DsButton
            size="small" variant="text" tone="primary"
            startIcon={<Pencil size={12} />}
            onClick={() => setEditingProfile(true)}
          >
            Edit
          </DsButton>
        }
      >
        {/* Avatar banner — profile photo + owner name/email as a quick header. */}
        {v.user?.avatarUrl && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 2 }}>
            <Box
              component="img"
              src={v.user.avatarUrl}
              alt={v.user?.fullName ?? 'Owner'}
              sx={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }}
            />
            <Typography variant="caption" color="text.disabled">Owner profile photo</Typography>
          </Box>
        )}

        <Grid container spacing={{ xs: 2, md: 4 }}>
          {/* Business column */}
          <Grid item xs={12} md={6}>
            <Typography variant="caption" fontWeight={700} color="text.disabled"
              sx={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.65rem', mb: 1.25, display: 'block' }}
            >
              Business
            </Typography>
            <dl className="space-y-2 text-sm">
              <DetailRow icon={<Building2 className="h-3.5 w-3.5" />} label="Business Name" value={v.businessName} />
              <DetailRow icon={<Phone className="h-3.5 w-3.5" />}     label="Contact Phone" value={v.contactPhone} />
            </dl>
          </Grid>

          {/* Owner column */}
          <Grid item xs={12} md={6}>
            <Typography variant="caption" fontWeight={700} color="text.disabled"
              sx={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.65rem', mb: 1.25, display: 'block' }}
            >
              Owner / Account
            </Typography>
            <dl className="space-y-2 text-sm">
              <DetailRow icon={<Building2 className="h-3.5 w-3.5" />} label="Full Name" value={v.user?.fullName} />
              <DetailRow icon={<Mail className="h-3.5 w-3.5" />} label="Email" value={
                <span className="inline-flex items-center gap-1.5">
                  {v.user?.email}
                  {v.user?.emailVerified
                    ? <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Verified
                      </span>
                    : <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                        Unverified
                      </span>}
                </span>
              } />
              <DetailRow icon={<Phone className="h-3.5 w-3.5" />} label="Phone" value={v.user?.phone} />
              {v.user?.provider && v.user.provider !== 'EMAIL' && (
                <DetailRow
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  label="Sign-in method"
                  value={`${String(v.user.provider).charAt(0) + String(v.user.provider).slice(1).toLowerCase()}`}
                />
              )}
            </dl>
          </Grid>
        </Grid>

        {/* ── Status timeline — created / approved / rejected / deactivated ── */}
        <Box sx={{ mt: 2.5, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <Typography variant="caption" fontWeight={700} color="text.disabled"
            sx={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.65rem', mb: 1.25, display: 'block' }}
          >
            Account Timeline
          </Typography>
          <dl className="space-y-2 text-sm">
            <DetailRow
              icon={<UserPlus className="h-3.5 w-3.5 text-slate-500" />}
              label="Account created"
              value={
                origin.createdVia === 'ADMIN'
                  ? `By admin${origin.createdBy?.fullName ? `, ${origin.createdBy.fullName}` : ''} · ${fmtDate(origin.createdAt ?? v.createdAt)}`
                  : `Self-registration · ${fmtDate(origin.createdAt ?? v.createdAt)}`
              }
            />
            {v.approvedAt && (
              <DetailRow
                icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                label="Approved on"
                value={`${fmtDate(v.approvedAt)}${origin.approvedBy?.fullName ? ` · by ${origin.approvedBy.fullName}` : ''}`}
              />
            )}
            {v.rejectedAt && (
              <DetailRow
                icon={<XCircle className="h-3.5 w-3.5 text-red-500" />}
                label="Rejected on"
                value={fmtDate(v.rejectedAt)}
              />
            )}
            {v.deactivatedAt && (
              <DetailRow
                icon={<Clock className="h-3.5 w-3.5 text-slate-500" />}
                label="Stopped on"
                value={`${fmtDate(v.deactivatedAt)}${origin.deactivatedBy?.fullName ? ` · by ${origin.deactivatedBy.fullName}` : ''}`}
              />
            )}
          </dl>
          {v.status === 'REJECTED' && v.rejectionNote && (
            <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-300">
              <span className="font-medium">Rejection reason:</span> {v.rejectionNote}
            </div>
          )}
          {v.status === 'INACTIVE' && v.deactivatedAt && (
            <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              <span className="font-medium">Inactive:</span> this vendor stopped working with us on {fmtDate(v.deactivatedAt)}.
            </div>
          )}
        </Box>
      </DsCard>

      {/* ── KYC Verification ── */}
      <DsCard
        sx={{ mb: 2.5 }}
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <ShieldCheck size={16} color="var(--mui-palette-primary-main, #6366f1)" />
            <Typography variant="subtitle2" fontWeight={700}>KYC Verification</Typography>
          </Stack>
        }
      >
        <KycSection vendor={v} invalidateKeys={[['vendor-details']]} />
      </DsCard>
      </>
      )}

      {tab === 'spaces' && (
      <DsCard
        sx={{ mb: 2.5 }}
        disableContentPadding
        title={
          <Typography variant="subtitle2" fontWeight={700}>
            Parking Spaces <Typography component="span" color="text.disabled">({locations.length})</Typography>
          </Typography>
        }
      >
        {locations.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="body2" color="text.disabled">
              This vendor hasn't added any parking spaces yet.
            </Typography>
          </Box>
        ) : (
          <Box>
            {locations.map((loc: any) => (
              <SpaceCard key={loc.id} space={loc} onEdit={setEditSpace} />
            ))}
          </Box>
        )}
      </DsCard>
      )}

      {tab === 'bookings' && (
        <VendorBookingsCard bookings={bookings} total={stats.bookingsTotal ?? 0} />
      )}

      {/* ── Edit space slide-over ── */}
      {editSpace && (
        <EditSpaceSlideOver
          space={editSpace}
          onClose={() => setEditSpace(null)}
        />
      )}

      {/* ── Edit vendor slide-over ── */}
      {editingProfile && (
        <VendorProfileEditModal vendor={v} onClose={() => setEditingProfile(false)} />
      )}
    </Box>
  );
};

export const VendorDetailsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <VendorDetailsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);

// ── Presentational pieces ────────────────────────────────────────────────────

const StatTile = ({
  icon, label, value, sub,
}: { icon: React.ReactNode; label: string; value: number | string; sub?: string }) => (
  <div className="card p-4">
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-xs font-medium text-slate-500">{label}</span>
    </div>
    <div className="mt-1 text-xl font-bold">{value}</div>
    {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
  </div>
);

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
    <div className={`flex ${multi ? 'items-start' : 'items-center'} gap-2`}>
      <span className="flex w-32 shrink-0 items-center gap-1.5 text-xs text-slate-400">
        {icon} {label}
      </span>
      <span className={`min-w-0 flex-1 break-words text-slate-700 dark:text-slate-200 ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </span>
    </div>
  );
};

// ── Bookings under this vendor ────────────────────────────────────────────────
const BOOKING_STATUS_CLS: Record<string, string> = {
  CONFIRMED:       'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  COMPLETED:       'bg-slate-100   text-slate-600   dark:bg-slate-800     dark:text-slate-400',
  PENDING_PAYMENT: 'bg-amber-100   text-amber-800   dark:bg-amber-900/30  dark:text-amber-300',
  CANCELLED:       'bg-red-100     text-red-800     dark:bg-red-900/30    dark:text-red-300',
  FAILED:          'bg-red-100     text-red-800     dark:bg-red-900/30    dark:text-red-300',
};

const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';

const bookingStatusTone = (s: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (s === 'CONFIRMED') return 'success';
  if (s === 'PENDING_PAYMENT') return 'warning';
  if (s === 'CANCELLED' || s === 'FAILED') return 'danger';
  return 'neutral';
};

const VendorBookingsCard = ({ bookings, total }: { bookings: any[]; total: number }) => {
  // Client-side pagination at 15 per page. The backend already caps this
  // vendor's bookings payload at the most-recent 50, so slicing locally is
  // cheap and avoids an extra round-trip per page turn.
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(15);
  const pageRows = bookings.slice(page * pageSize, page * pageSize + pageSize);

  return (
  <DsCard
    sx={{ mb: 2.5 }}
    disableContentPadding
    title={
      <Typography variant="subtitle2" fontWeight={700}>
        Bookings <Typography component="span" color="text.disabled">
          ({bookings.length}{total > bookings.length ? ` of ${total}` : ''})
        </Typography>
      </Typography>
    }
    action={
      total > bookings.length ? (
        <Typography variant="caption" color="text.disabled">
          Showing most recent {bookings.length}
        </Typography>
      ) : undefined
    }
  >
    <DataTable
      rows={pageRows}
      rowKey={(b: any) => b.id}
      flush
      emptyText="No bookings yet for this vendor."
      pagination={{
        page,
        pageSize,
        total: bookings.length,
        onPageChange: setPage,
        onPageSizeChange: (s) => { setPageSize(s); setPage(0); },
        pageSizeOptions: [15, 25, 50],
      }}
      columns={[
        {
          key: 'createdAt', header: 'Booked On',
          render: (b: any) => (
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {fmtDateTime(b.createdAt)}
            </Typography>
          ),
        },
        {
          key: 'customer', header: 'Customer',
          render: (b: any) => {
            const name = b.isDirectBooking ? (b.guestName ?? 'Walk-in Guest') : (b.user?.fullName ?? '-');
            const sub = b.isDirectBooking ? (b.guestPhone ?? 'Direct booking') : (b.user?.email ?? '');
            return (
              <Box>
                <Typography variant="body2" fontWeight={600}>{name}</Typography>
                <Typography variant="caption" color="text.disabled">{sub}</Typography>
              </Box>
            );
          },
        },
        {
          key: 'space', header: 'Space · Slot',
          render: (b: any) => (
            <Box>
              <Typography variant="body2" component="span">{b.slot?.location?.name}</Typography>
              <Typography variant="caption" color="text.disabled" sx={{ ml: 0.5, fontFamily: 'monospace' }}>
                · {b.slot?.code}
              </Typography>
              {b.slot?.location?.city && (
                <Typography variant="caption" color="text.disabled" display="block">
                  {b.slot.location.city}
                </Typography>
              )}
            </Box>
          ),
        },
        {
          key: 'startAt', header: 'Start',
          render: (b: any) => (
            <Typography variant="caption" color="text.secondary">{fmtDateTime(b.startAt)}</Typography>
          ),
        },
        {
          key: 'endAt', header: 'End',
          render: (b: any) => (
            <Typography variant="caption" color="text.secondary">{fmtDateTime(b.endAt)}</Typography>
          ),
        },
        {
          key: 'type', header: 'Type',
          render: (b: any) => <StatusChip tone="neutral" label={b.bookingType ?? 'HOURLY'} />,
        },
        {
          key: 'amount', header: 'Amount', align: 'right',
          render: (b: any) => (
            <Typography variant="body2" fontWeight={700}>{fmtINR(Number(b.totalAmount))}</Typography>
          ),
        },
        {
          key: 'payment', header: 'Payment',
          render: (b: any) => {
            const p = b.payments?.[0];
            return (
              <Typography variant="caption" color="text.secondary">
                {b.isDirectBooking ? (b.paymentMethod ?? 'Direct') : (p?.status ?? '-')}
              </Typography>
            );
          },
        },
        {
          key: 'status', header: 'Status',
          render: (b: any) => <StatusChip tone={bookingStatusTone(b.status)} label={b.status} />,
        },
      ]}
    />
  </DsCard>
  );
};
