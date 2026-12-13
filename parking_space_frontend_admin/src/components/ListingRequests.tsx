import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Inbox, ChevronDown, ChevronUp, UserPlus, XCircle, CheckCircle2, Rocket,
  Mail, Phone, MapPin, Building2, User, Hash, Clock, FileText, Wrench,
  Image as ImageIcon, Shield, Bike, Car, Truck, ExternalLink, IndianRupee, Loader2,
  Pencil, X, Upload, Trash2, Plus,
} from 'lucide-react';
import { api } from '@/lib/api';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

const STATUS_CLS: Record<string, string> = {
  PENDING:  'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  APPROVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  REJECTED: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
};

type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';

interface SpaceDetails {
  totalSlots?: number;
  hourlyPrice?: number;
  dailyPrice?: number;
  monthlyPrice?: number;
}

interface SlotGroup { vehicleType: VehicleType; count: number; hourly?: number; daily?: number; monthly?: number }
interface Photo { url: string; width?: number; height?: number }

type Lead = {
  id: string; leadType?: string; serviceCategory?: string | null;
  businessName: string; fullName: string; email: string; phone: string;
  city: string; slotsApprox?: number | null; notes?: string | null; status: string;
  rejectionNote?: string | null;
  createdAt: string; reviewedAt?: string | null;
  pincode?: string | null; state?: string | null; district?: string | null;
  area?: string | null; addressLine?: string | null;
  spaceDetails?: SpaceDetails | null;
  // New full-submission fields (step 2 of the customer form)
  businessPhone?: string | null; businessAddress?: string | null;
  aadharNumber?: string | null; aadharDocUrl?: string | null;
  spaceName?: string | null; landmark?: string | null; description?: string | null;
  mapsUrl?: string | null; latitude?: number | string | null; longitude?: number | string | null;
  photos?: Photo[] | null;
  amenityIds?: string[] | null;
  slotGroups?: SlotGroup[] | null;
  user?: { id: string; fullName: string; email: string; phone: string | null } | null;
};

interface Amenity { id: string; name: string }

const VEHICLE_META: Record<VehicleType, { label: string; icon: typeof Car }> = {
  TWO_WHEELER:  { label: '2-wheeler',     icon: Bike },
  FOUR_WHEELER: { label: '4-wheeler',     icon: Car },
  HEAVY:        { label: 'Heavy',         icon: Truck },
};
const inr = (n?: number | null) => (n == null || n === 0) ? null : `₹${Number(n).toLocaleString('en-IN')}`;
const priceList = (s: SpaceDetails) =>
  [[inr(s.hourlyPrice), '/hour'], [inr(s.dailyPrice), '/day'], [inr(s.monthlyPrice), '/month']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || '-';
const groupPrice = (g: SlotGroup) =>
  [[inr(g.hourly), '/hr'], [inr(g.daily), '/day'], [inr(g.monthly), '/mo']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || 'No price set';

/** A "new-shape" (full submission) lead has the step-3 fields and can be approved to live in one click. */
const isFullSubmission = (l: Lead) => !!(l.spaceName && Array.isArray(l.slotGroups) && l.slotGroups.length > 0);

type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

const FILTER_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL',      label: 'All' },
  { value: 'PENDING',  label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

export const ListingRequests = ({ leadType }: { leadType: 'PARKING' | 'SERVICE' }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  // Default to PENDING so the queue (the active work) is the first thing admin sees.
  const [filter, setFilter] = useState<StatusFilter>('PENDING');
  const [openId, setOpenId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ id: string; message: string } | null>(null);
  const isService = leadType === 'SERVICE';

  const makeVendor = (lead: Lead) => {
    const q = new URLSearchParams({
      leadId: lead.id,
      businessName: lead.businessName,
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone,
    });
    navigate(`/vendors/add?${q.toString()}`);
  };

  // Pull every lead for this type in one query, then slice client-side. Lets
  // each tab show its own count without a second request per tab.
  const { data } = useQuery({
    queryKey: ['vendor-leads', leadType, 'ALL'],
    queryFn: async () =>
      (await api.get('/admin/vendor-leads', { params: { type: leadType } })).data,
  });

  // Amenities reference list, so we can show names instead of raw ids.
  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    enabled: !isService,
    queryKey: ['admin-amenities-ref'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
  });
  const amenityNameById = new Map((amenityData?.items ?? []).map((a) => [a.id, a.name]));

  const setStatus = useMutation({
    mutationFn: ({ id, status, rejectionNote }: { id: string; status: 'APPROVED' | 'REJECTED'; rejectionNote?: string }) =>
      api.patch(`/admin/vendor-leads/${id}`, { status, rejectionNote }),
    onSuccess: (_r, vars) => {
      setActionError((cur) => (cur?.id === vars.id ? null : cur));
      qc.invalidateQueries({ queryKey: ['vendor-leads'] });
      // Close the reject modal on success.
      if (vars.status === 'REJECTED') {
        setRejectingLead(null);
        setRejectReason('');
      }
    },
    onError: (e, vars) => {
      const resp = (e as { response?: { data?: { error?: { message?: string } } } }).response;
      setActionError({ id: vars.id, message: resp?.data?.error?.message ?? 'Could not update the request.' });
    },
  });

  // Reject dialog state. When `rejectingLead` is set, the modal is open for it.
  const [rejectingLead, setRejectingLead] = useState<Lead | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const rejectReasonTrimmed = rejectReason.trim();
  const canSubmitReject = rejectReasonTrimmed.length >= 5;

  // Edit drawer — admin tweaks a lead before approval.
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  const allLeads: Lead[] = data?.items ?? [];
  const counts = {
    ALL:      allLeads.length,
    PENDING:  allLeads.filter((l) => l.status === 'PENDING').length,
    APPROVED: allLeads.filter((l) => l.status === 'APPROVED').length,
    REJECTED: allLeads.filter((l) => l.status === 'REJECTED').length,
  } as const;
  const leads: Lead[] = filter === 'ALL' ? allLeads : allLeads.filter((l) => l.status === filter);

  const emptyCopy =
    filter === 'PENDING'  ? (isService ? 'No pending service requests.'  : 'No pending listing requests.')  :
    filter === 'APPROVED' ? (isService ? 'No approved service requests.' : 'No approved listing requests.') :
    filter === 'REJECTED' ? (isService ? 'No rejected service requests.' : 'No rejected listing requests.') :
                            (isService ? 'No service requests.'          : 'No listing requests.');

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-brand-500" />
          <h2 className="text-sm font-semibold">{isService ? 'Service Partner Requests' : 'Space Listing Requests'}</h2>
          {counts.PENDING > 0 && filter !== 'PENDING' && (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              {counts.PENDING} pending
            </span>
          )}
        </div>

        {/* Status filter tabs */}
        <div
          role="tablist"
          aria-label="Filter requests by status"
          className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900/60"
        >
          {FILTER_TABS.map(({ value, label }) => {
            const active = filter === value;
            const count = counts[value];
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(value)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                    active
                      ? value === 'PENDING'  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      : value === 'APPROVED' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : value === 'REJECTED' ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                      :                        'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {leads.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-400">
          {emptyCopy}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {leads.map((lead) => {
            const open = openId === lead.id;
            const fullSubmission = !isService && isFullSubmission(lead);
            return (
              <div key={lead.id}>
                {/* Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{lead.spaceName || lead.businessName}</span>
                      {!isService && fullSubmission && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Full submission
                        </span>
                      )}
                      {isService && lead.serviceCategory && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
                          <Wrench className="h-3 w-3" /> {lead.serviceCategory}
                        </span>
                      )}
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[lead.status] ?? ''}`}>
                        {lead.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {lead.fullName} · {lead.city} · {fmtDate(lead.createdAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => setOpenId(open ? null : lead.id)}
                    className="btn-ghost inline-flex items-center gap-1 text-xs"
                  >
                    {open ? <>Hide <ChevronUp className="h-3.5 w-3.5" /></> : <>View details <ChevronDown className="h-3.5 w-3.5" /></>}
                  </button>
                </div>

                {/* Details */}
                {open && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-5 dark:border-slate-800 dark:bg-slate-900/40">
                    {/* ── Hero: space/business at a glance ── */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                            {lead.spaceName || lead.businessName}
                          </h3>
                          {lead.spaceName && lead.businessName && lead.spaceName !== lead.businessName && (
                            <p className="mt-0.5 text-xs text-slate-500">by {lead.businessName}</p>
                          )}
                          {(lead.addressLine || lead.area || lead.city || lead.pincode) && (
                            <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{[lead.addressLine, lead.area, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ')}</span>
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[11px] uppercase tracking-wider text-slate-400">Submitted</p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{fmtDate(lead.createdAt)}</p>
                          {lead.reviewedAt && (
                            <>
                              <p className="mt-1.5 text-[11px] uppercase tracking-wider text-slate-400">Reviewed</p>
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{fmtDate(lead.reviewedAt)}</p>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* ── Owner + Business in two balanced columns ── */}
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <Panel title="Owner" icon={<User className="h-3.5 w-3.5" />}>
                        <InfoRow icon={<User className="h-4 w-4" />} primary={lead.fullName} secondary="Point of contact" />
                        <InfoRow
                          icon={<Mail className="h-4 w-4" />}
                          primary={<a href={`mailto:${lead.email}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.email}</a>}
                          secondary="Email"
                        />
                        <InfoRow
                          icon={<Phone className="h-4 w-4" />}
                          primary={<a href={`tel:${lead.phone}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.phone}</a>}
                          secondary="Personal phone"
                        />
                        {lead.user && (lead.user.email !== lead.email || lead.user.fullName !== lead.fullName) && (
                          <InfoRow
                            icon={<User className="h-4 w-4" />}
                            primary={`${lead.user.fullName} · ${lead.user.email}`}
                            secondary="Signed-in account"
                          />
                        )}
                        {!lead.user && (
                          <InfoRow
                            icon={<User className="h-4 w-4" />}
                            primary={<span className="italic text-slate-500">No linked account</span>}
                            secondary="Submitted as guest"
                          />
                        )}
                      </Panel>

                      <Panel title="Business" icon={<Building2 className="h-3.5 w-3.5" />}>
                        <InfoRow icon={<Building2 className="h-4 w-4" />} primary={lead.businessName} secondary="Business / property name" />
                        {lead.businessPhone && (
                          <InfoRow
                            icon={<Phone className="h-4 w-4" />}
                            primary={<a href={`tel:${lead.businessPhone}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.businessPhone}</a>}
                            secondary="Business phone · shown to customers"
                          />
                        )}
                        {lead.businessAddress && (
                          <InfoRow icon={<MapPin className="h-4 w-4" />} primary={lead.businessAddress} secondary="Business address" />
                        )}
                      </Panel>
                    </div>

                    {/* ── KYC — always shown so admin sees status for every request ── */}
                    <div className="mt-4">
                      {(() => {
                        const hasNumber = !!lead.aadharNumber;
                        const hasDoc    = !!lead.aadharDocUrl;
                        const hasAny    = hasNumber || hasDoc;
                        const statusMeta = !hasAny
                          ? { label: 'Not submitted', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' }
                          : lead.status === 'APPROVED'
                          ? { label: 'Verified with approval', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' }
                          : { label: 'Pending verification', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
                        return (
                          <Panel
                            title="KYC (Aadhaar)"
                            icon={<Shield className="h-3.5 w-3.5" />}
                            rightMeta={
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${statusMeta.cls}`}>
                                {statusMeta.label}
                              </span>
                            }
                          >
                            {hasAny ? (
                              <div className="flex flex-wrap items-center gap-3">
                                {hasNumber ? (
                                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/60">
                                    <Shield className="h-3.5 w-3.5 text-slate-400" />
                                    <code className="font-mono text-xs font-semibold tracking-wider text-slate-800 dark:text-slate-100">{lead.aadharNumber}</code>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
                                    No Aadhaar number
                                  </div>
                                )}
                                {hasDoc ? (
                                  <a href={lead.aadharDocUrl!} target="_blank" rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                                  >
                                    <FileText className="h-3.5 w-3.5" /> View Aadhaar document
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
                                    <FileText className="h-3.5 w-3.5" /> No document uploaded
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/60">
                                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                                <div>
                                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No KYC provided with this request</p>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    The vendor did not attach an Aadhaar number or document. You can still approve or reject, and ask them to upload KYC from their profile later.
                                  </p>
                                </div>
                              </div>
                            )}
                          </Panel>
                        );
                      })()}
                    </div>

                    {/* ── The space (parking only) ── */}
                    {!isService && (lead.spaceName || lead.landmark || lead.description || lead.mapsUrl || lead.latitude != null) && (
                      <div className="mt-4">
                        <Panel title="The space" icon={<MapPin className="h-3.5 w-3.5" />}>
                          {lead.landmark && (
                            <InfoRow icon={<MapPin className="h-4 w-4" />} primary={lead.landmark} secondary="Landmark" />
                          )}
                          {lead.description && (
                            <InfoRow icon={<FileText className="h-4 w-4" />} primary={lead.description} secondary="Description" />
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {(lead.latitude != null && lead.longitude != null) && (
                              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900/60">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                <code className="font-mono text-slate-700 dark:text-slate-200">
                                  {Number(lead.latitude).toFixed(5)}, {Number(lead.longitude).toFixed(5)}
                                </code>
                              </div>
                            )}
                            {lead.mapsUrl && (
                              <a href={lead.mapsUrl} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                              >
                                <MapPin className="h-3.5 w-3.5" /> Open in Google Maps
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </Panel>
                      </div>
                    )}

                    {/* ── Slots + pricing ── */}
                    {!isService && (
                      <div className="mt-4">
                        <Panel
                          title="Slots & pricing"
                          icon={<Hash className="h-3.5 w-3.5" />}
                          rightMeta={Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0
                            ? `${lead.slotGroups.reduce((s, g) => s + Number(g.count || 0), 0)} total`
                            : undefined}
                        >
                          {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 ? (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {lead.slotGroups.map((g, i) => {
                                const meta = VEHICLE_META[g.vehicleType];
                                const Icon = meta?.icon ?? Car;
                                return (
                                  <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                                    <div className="flex items-center justify-between">
                                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                                        <Icon className="h-4 w-4 text-brand-600" /> {meta?.label ?? g.vehicleType}
                                      </span>
                                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                                        {g.count} slots
                                      </span>
                                    </div>
                                    <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                                      <IndianRupee className="h-3 w-3" /> {groupPrice(g)}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-3 text-sm">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-900/60">
                                <Hash className="h-3.5 w-3.5 text-slate-400" />
                                <span className="font-semibold">{lead.spaceDetails?.totalSlots ?? lead.slotsApprox ?? '-'}</span>
                                <span className="text-slate-500">slots</span>
                              </span>
                              {lead.spaceDetails && (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                                  {priceList(lead.spaceDetails)}
                                </span>
                              )}
                            </div>
                          )}
                        </Panel>
                      </div>
                    )}

                    {/* ── Amenities ── */}
                    {!isService && Array.isArray(lead.amenityIds) && lead.amenityIds.length > 0 && (
                      <div className="mt-4">
                        <Panel title="Amenities" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                          <div className="flex flex-wrap gap-1.5">
                            {lead.amenityIds.map((id) => (
                              <span key={id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                                {amenityNameById.get(id) ?? id}
                              </span>
                            ))}
                          </div>
                        </Panel>
                      </div>
                    )}

                    {/* ── Photos ── */}
                    {!isService && Array.isArray(lead.photos) && lead.photos.length > 0 && (
                      <div className="mt-4">
                        <Panel
                          title="Photos"
                          icon={<ImageIcon className="h-3.5 w-3.5" />}
                          rightMeta={`${lead.photos.length} image${lead.photos.length === 1 ? '' : 's'}`}
                        >
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                            {lead.photos.map((p) => (
                              <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer" className="group relative block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60">
                                <img src={p.url} alt="Space" className="h-24 w-full object-cover transition group-hover:scale-105" loading="lazy" />
                                <span className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">Open</span>
                              </a>
                            ))}
                          </div>
                        </Panel>
                      </div>
                    )}

                    {/* ── Service lead extras ── */}
                    {isService && lead.serviceCategory && (
                      <div className="mt-4">
                        <Panel title="Service" icon={<Wrench className="h-3.5 w-3.5" />}>
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                            {lead.serviceCategory}
                          </span>
                        </Panel>
                      </div>
                    )}

                    {/* ── Applicant notes ── */}
                    {lead.notes && (
                      <div className="mt-4">
                        <Panel title="Notes from applicant" icon={<FileText className="h-3.5 w-3.5" />}>
                          <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{lead.notes}</p>
                        </Panel>
                      </div>
                    )}

                    {/* ── Rejection reason (if rejected) ── */}
                    {lead.status === 'REJECTED' && (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800/50 dark:bg-red-900/20">
                        <div className="flex items-start gap-2">
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">Rejection reason</p>
                            <p className="mt-1 text-sm text-red-800 dark:text-red-200">
                              {lead.rejectionNote || <span className="italic text-red-500/80">No reason recorded (legacy rejection).</span>}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ── Action error ── */}
                    {actionError?.id === lead.id && (
                      <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                        {actionError.message}
                      </p>
                    )}

                    {/* ── Action bar — sticky-feeling footer inside the panel ── */}
                    {(lead.status === 'PENDING' || lead.status === 'APPROVED' || lead.status === 'REJECTED') && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
                        {lead.status === 'APPROVED' ? (
                          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            {isService ? 'Approved.' : fullSubmission ? 'Approved · listing is live.' : 'Converted to vendor.'}
                          </p>
                        ) : lead.status === 'REJECTED' ? (
                          <>
                            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                              <XCircle className="h-4 w-4 text-red-500" />
                              Rejected · vendor can edit &amp; resubmit.
                            </p>
                            <button
                              onClick={() => setEditingLead(lead)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit on vendor's behalf
                            </button>
                          </>
                        ) : (
                          <>
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <button
                                onClick={() => setEditingLead(lead)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </button>
                              {isService ? (
                                <button
                                  onClick={() => setStatus.mutate({ id: lead.id, status: 'APPROVED' })}
                                  disabled={setStatus.isPending}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                                </button>
                              ) : fullSubmission ? (
                                <>
                                  <button
                                    onClick={() => setStatus.mutate({ id: lead.id, status: 'APPROVED' })}
                                    disabled={setStatus.isPending}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                                  >
                                    {setStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
                                    Approve &amp; publish
                                  </button>
                                  <span className="text-[11px] text-slate-500">Creates the vendor &amp; live listing in one step.</span>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => makeVendor(lead)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
                                  >
                                    <UserPlus className="h-3.5 w-3.5" /> Make as Vendor
                                  </button>
                                  <span className="text-[11px] text-slate-500">Legacy request · create the vendor manually.</span>
                                </>
                              )}
                            </div>
                            <button
                              onClick={() => { setRejectingLead(lead); setRejectReason(''); }}
                              disabled={setStatus.isPending}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-800/50 dark:hover:bg-red-900/20"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit drawer — admin tweaks the lead before approval */}
      {editingLead && (
        <LeadEditDrawer
          lead={editingLead}
          amenities={amenityData?.items ?? []}
          onClose={() => setEditingLead(null)}
          onSaved={() => {
            setEditingLead(null);
            qc.invalidateQueries({ queryKey: ['vendor-leads'] });
          }}
        />
      )}

      {/* Reject reason modal */}
      {rejectingLead && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => !setStatus.isPending && setRejectingLead(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card w-full max-w-md overflow-hidden"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300">
                <XCircle className="h-4 w-4" />
              </div>
              <div>
                <h3 id="reject-dialog-title" className="text-sm font-semibold">Reject request</h3>
                <p className="text-xs text-slate-500">
                  {rejectingLead.spaceName || rejectingLead.businessName}
                </p>
              </div>
            </div>
            <div className="space-y-3 px-5 py-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Reason (shown to the vendor)
                </span>
                <textarea
                  autoFocus
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Space photos are too dark to assess. Please re-upload clearer daylight shots."
                  rows={4}
                  maxLength={1000}
                  className="input mt-1.5"
                />
                <span className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{rejectReasonTrimmed.length < 5 ? `At least 5 characters` : 'Looks good'}</span>
                  <span>{rejectReason.length}/1000</span>
                </span>
              </label>

              {actionError?.id === rejectingLead.id && (
                <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  {actionError.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRejectingLead(null)}
                disabled={setStatus.isPending}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canSubmitReject || setStatus.isPending}
                onClick={() => setStatus.mutate({
                  id: rejectingLead.id,
                  status: 'REJECTED',
                  rejectionNote: rejectReasonTrimmed,
                })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {setStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                Reject request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Panel — a titled white card. Used for every logical group inside the
 * expanded details so the layout reads as a stack of discrete sections
 * instead of one dense wall of labels.
 */
const Panel = ({
  title, icon, rightMeta, children,
}: {
  title: string;
  icon?: React.ReactNode;
  rightMeta?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
      <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        {icon && <span className="text-slate-400">{icon}</span>}
        {title}
      </h4>
      {rightMeta && (
        <span className="text-[11px] font-medium text-slate-500">{rightMeta}</span>
      )}
    </div>
    <div className="space-y-3 px-4 py-3">{children}</div>
  </div>
);

/**
 * InfoRow — one-line fact: icon, prominent value, small label underneath.
 * Reads top-down naturally (value first), which is what admin actually scans.
 */
const InfoRow = ({
  icon, primary, secondary,
}: {
  icon: React.ReactNode;
  primary: React.ReactNode;
  secondary?: React.ReactNode;
}) => (
  <div className="flex items-start gap-2.5">
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <div className="break-words text-sm font-medium text-slate-800 dark:text-slate-100">{primary}</div>
      {secondary && (
        <div className="mt-0.5 text-[11px] text-slate-500">{secondary}</div>
      )}
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// LeadEditDrawer — right-side slide-over for admin to tweak a lead's fields
// before approving. Mirrors the submission form's shape; on save it PUTs the
// delta to /admin/vendor-leads/:id/edit. Backend enforces that APPROVED leads
// can't be edited here (manage the live Vendor/Space instead).
// ─────────────────────────────────────────────────────────────────────────────

type EditForm = {
  businessName:    string;
  businessPhone:   string;
  businessAddress: string;
  aadharNumber:    string;
  aadharDocUrl:    string;
  spaceName:       string;
  city:            string;
  pincode:         string;
  state:           string;
  district:        string;
  area:            string;
  addressLine:     string;
  landmark:        string;
  description:     string;
  mapsUrl:         string;
  latitude:        string;
  longitude:       string;
  notes:           string;
  slotGroups:      SlotGroup[];
  amenityIds:      string[];
  photos:          Photo[];
};

const emptyForm = (lead: Lead): EditForm => ({
  businessName:    lead.businessName        ?? '',
  businessPhone:   lead.businessPhone       ?? '',
  businessAddress: lead.businessAddress     ?? '',
  aadharNumber:    lead.aadharNumber        ?? '',
  aadharDocUrl:    lead.aadharDocUrl        ?? '',
  spaceName:       lead.spaceName           ?? '',
  city:            lead.city                ?? '',
  pincode:         lead.pincode             ?? '',
  state:           lead.state               ?? '',
  district:        lead.district            ?? '',
  area:            lead.area                ?? '',
  addressLine:     lead.addressLine         ?? '',
  landmark:        lead.landmark            ?? '',
  description:     lead.description         ?? '',
  mapsUrl:         lead.mapsUrl             ?? '',
  latitude:        lead.latitude  != null ? String(lead.latitude)  : '',
  longitude:       lead.longitude != null ? String(lead.longitude) : '',
  notes:           lead.notes               ?? '',
  slotGroups:      Array.isArray(lead.slotGroups) && lead.slotGroups.length
    ? lead.slotGroups.map((g) => ({ ...g }))
    : [],
  amenityIds:      Array.isArray(lead.amenityIds) ? [...lead.amenityIds] : [],
  photos:          Array.isArray(lead.photos)     ? [...lead.photos]     : [],
});

const LeadEditDrawer = ({
  lead, amenities, onClose, onSaved,
}: {
  lead: Lead;
  amenities: Amenity[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const [form, setForm]   = useState<EditForm>(() => emptyForm(lead));
  const [error, setError] = useState<string | null>(null);
  const [uploadingAadhar, setUploadingAadhar] = useState(false);
  const [uploadingPhoto,  setUploadingPhoto]  = useState(false);

  // Close on Escape so admin can bail out quickly.
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        businessName:    form.businessName.trim()    || undefined,
        businessPhone:   form.businessPhone.trim()   || null,
        businessAddress: form.businessAddress.trim() || null,
        aadharNumber:    form.aadharNumber.trim()    || null,
        aadharDocUrl:    form.aadharDocUrl.trim()    || null,
        spaceName:       form.spaceName.trim()       || null,
        city:            form.city.trim()            || undefined,
        pincode:         form.pincode.trim()         || null,
        state:           form.state.trim()           || null,
        district:        form.district.trim()       || null,
        area:            form.area.trim()            || null,
        addressLine:     form.addressLine.trim()     || null,
        landmark:        form.landmark.trim()        || null,
        description:     form.description.trim()     || null,
        mapsUrl:         form.mapsUrl.trim()         || null,
        latitude:        form.latitude  !== '' ? Number(form.latitude)  : null,
        longitude:       form.longitude !== '' ? Number(form.longitude) : null,
        notes:           form.notes.trim()           || null,
        amenityIds:      form.amenityIds,
        photos:          form.photos,
        slotGroups:      form.slotGroups
          .filter((g) => g.count && Number(g.count) > 0)
          .map((g) => ({
            vehicleType: g.vehicleType,
            count:       Number(g.count),
            hourly:      g.hourly  != null && String(g.hourly)  !== '' ? Number(g.hourly)  : null,
            daily:       g.daily   != null && String(g.daily)   !== '' ? Number(g.daily)   : null,
            monthly:     g.monthly != null && String(g.monthly) !== '' ? Number(g.monthly) : null,
          })),
      };
      return api.put(`/admin/vendor-leads/${lead.id}/edit`, payload);
    },
    onSuccess: () => onSaved(),
    onError: (e) => {
      const resp = (e as { response?: { data?: { error?: { message?: string } } } }).response;
      setError(resp?.data?.error?.message ?? 'Could not save the changes.');
    },
  });

  const uploadAadhar = async (file: File) => {
    setError(null);
    setUploadingAadhar(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string }>('/util/lead-uploads/aadhar', body);
      setForm((f) => ({ ...f, aadharDocUrl: data.url }));
    } catch {
      setError('Could not upload the Aadhaar file.');
    } finally {
      setUploadingAadhar(false);
    }
  };

  const uploadPhoto = async (file: File) => {
    setError(null);
    if (form.photos.length >= 10) { setError('Up to 10 photos only.'); return; }
    setUploadingPhoto(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string; width: number; height: number }>('/util/lead-uploads/image', body);
      setForm((f) => ({ ...f, photos: [...f.photos, { url: data.url, width: data.width, height: data.height }] }));
    } catch {
      setError('Could not upload the photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const addSlotGroup = () => setForm((f) => ({
    ...f,
    slotGroups: [...f.slotGroups, { vehicleType: 'FOUR_WHEELER', count: 1 }],
  }));

  const updateSlotGroup = (i: number, patch: Partial<SlotGroup>) => setForm((f) => ({
    ...f,
    slotGroups: f.slotGroups.map((g, idx) => idx === i ? { ...g, ...patch } : g),
  }));

  const removeSlotGroup = (i: number) => setForm((f) => ({
    ...f,
    slotGroups: f.slotGroups.filter((_, idx) => idx !== i),
  }));

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit listing request"
        className="fixed inset-0 z-50 bg-slate-900/50"
        onClick={() => !save.isPending && onClose()}
      />
      <div
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-slate-50 shadow-2xl dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">Edit request</h3>
            <p className="truncate text-xs text-slate-500">{lead.spaceName || lead.businessName}</p>
          </div>
          <button onClick={onClose} disabled={save.isPending}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body (scrollable) */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-5">
            {/* Business */}
            <EditSection title="Business" icon={<Building2 className="h-3.5 w-3.5" />}>
              <EditField label="Business name" value={form.businessName} onChange={(v) => setForm((f) => ({ ...f, businessName: v }))} />
              <EditField label="Business phone" value={form.businessPhone} onChange={(v) => setForm((f) => ({ ...f, businessPhone: v.replace(/\D/g, '').slice(0, 10) }))} />
              <EditField label="Business address" value={form.businessAddress} onChange={(v) => setForm((f) => ({ ...f, businessAddress: v }))} multiline />
            </EditSection>

            {/* KYC */}
            <EditSection title="KYC (Aadhaar)" icon={<Shield className="h-3.5 w-3.5" />}>
              <EditField label="Aadhaar number" value={form.aadharNumber} onChange={(v) => setForm((f) => ({ ...f, aadharNumber: v.replace(/\D/g, '').slice(0, 12) }))} placeholder="12 digits" />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">Aadhaar document</label>
                {form.aadharDocUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 dark:border-emerald-800/50 dark:bg-emerald-900/20">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <a href={form.aadharDocUrl} target="_blank" rel="noopener noreferrer" className="flex-1 truncate text-xs font-medium text-emerald-700 underline dark:text-emerald-300">
                      {form.aadharDocUrl.split('/').pop() ?? 'View document'}
                    </a>
                    <button type="button" onClick={() => setForm((f) => ({ ...f, aadharDocUrl: '' }))}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-500 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900">
                    {uploadingAadhar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {uploadingAadhar ? 'Uploading…' : 'Upload Aadhaar (JPG, PNG, PDF · ≤10 MB)'}
                    <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAadhar(f); e.target.value = ''; }}
                    />
                  </label>
                )}
              </div>
            </EditSection>

            {/* Space & address */}
            <EditSection title="The space" icon={<MapPin className="h-3.5 w-3.5" />}>
              <EditField label="Space name" value={form.spaceName} onChange={(v) => setForm((f) => ({ ...f, spaceName: v }))} />
              <div className="grid grid-cols-2 gap-3">
                <EditField label="Pincode" value={form.pincode} onChange={(v) => setForm((f) => ({ ...f, pincode: v.replace(/\D/g, '').slice(0, 6) }))} />
                <EditField label="City" value={form.city} onChange={(v) => setForm((f) => ({ ...f, city: v }))} />
                <EditField label="State" value={form.state} onChange={(v) => setForm((f) => ({ ...f, state: v }))} />
                <EditField label="District" value={form.district} onChange={(v) => setForm((f) => ({ ...f, district: v }))} />
              </div>
              <EditField label="Area / locality" value={form.area} onChange={(v) => setForm((f) => ({ ...f, area: v }))} />
              <EditField label="Full address" value={form.addressLine} onChange={(v) => setForm((f) => ({ ...f, addressLine: v }))} multiline />
              <EditField label="Landmark" value={form.landmark} onChange={(v) => setForm((f) => ({ ...f, landmark: v }))} />
              <EditField label="Description" value={form.description} onChange={(v) => setForm((f) => ({ ...f, description: v }))} multiline />
              <EditField label="Google Maps URL" value={form.mapsUrl} onChange={(v) => setForm((f) => ({ ...f, mapsUrl: v }))} />
              <div className="grid grid-cols-2 gap-3">
                <EditField label="Latitude"  value={form.latitude}  onChange={(v) => setForm((f) => ({ ...f, latitude:  v }))} />
                <EditField label="Longitude" value={form.longitude} onChange={(v) => setForm((f) => ({ ...f, longitude: v }))} />
              </div>
            </EditSection>

            {/* Slot groups */}
            <EditSection title="Slots & pricing" icon={<Hash className="h-3.5 w-3.5" />}
              right={
                <button type="button" onClick={addSlotGroup}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" /> Add group
                </button>
              }
            >
              {form.slotGroups.length === 0 ? (
                <p className="text-xs italic text-slate-500">No slot groups. Click "Add group" above.</p>
              ) : form.slotGroups.map((g, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-2">
                    <select
                      value={g.vehicleType}
                      onChange={(e) => updateSlotGroup(i, { vehicleType: e.target.value as VehicleType })}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="TWO_WHEELER">2-wheeler</option>
                      <option value="FOUR_WHEELER">4-wheeler</option>
                      <option value="HEAVY">Heavy</option>
                    </select>
                    <input
                      type="number" min={1}
                      value={g.count}
                      onChange={(e) => updateSlotGroup(i, { count: Number(e.target.value) || 1 })}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                      placeholder="Slots"
                    />
                    <button type="button" onClick={() => removeSlotGroup(i)}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <PriceInput label="₹/hr"   value={g.hourly}  onChange={(v) => updateSlotGroup(i, { hourly:  v })} />
                    <PriceInput label="₹/day"  value={g.daily}   onChange={(v) => updateSlotGroup(i, { daily:   v })} />
                    <PriceInput label="₹/mo"   value={g.monthly} onChange={(v) => updateSlotGroup(i, { monthly: v })} />
                  </div>
                </div>
              ))}
            </EditSection>

            {/* Amenities */}
            {amenities.length > 0 && (
              <EditSection title="Amenities" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                <div className="flex flex-wrap gap-1.5">
                  {amenities.map((a) => {
                    const on = form.amenityIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setForm((f) => ({
                          ...f,
                          amenityIds: on ? f.amenityIds.filter((x) => x !== a.id) : [...f.amenityIds, a.id],
                        }))}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          on
                            ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {on && <CheckCircle2 className="h-3 w-3" />}
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </EditSection>
            )}

            {/* Photos */}
            <EditSection title="Photos" icon={<ImageIcon className="h-3.5 w-3.5" />}
              right={<span className="text-[11px] text-slate-500">{form.photos.length}/10</span>}
            >
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {form.photos.map((p) => (
                  <div key={p.url} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60">
                    <img src={p.url} alt="" className="h-20 w-full object-cover" loading="lazy" />
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, photos: f.photos.filter((x) => x.url !== p.url) }))}
                      className="absolute right-1 top-1 rounded-full bg-slate-900/80 p-1 text-white opacity-0 transition group-hover:opacity-100"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {form.photos.length < 10 && (
                  <label className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-500 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900">
                    {uploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>{uploadingPhoto ? 'Uploading…' : 'Add photo'}</span>
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(f); e.target.value = ''; }}
                    />
                  </label>
                )}
              </div>
            </EditSection>

            {/* Notes */}
            <EditSection title="Notes" icon={<FileText className="h-3.5 w-3.5" />}>
              <EditField label="Internal notes" value={form.notes} onChange={(v) => setForm((f) => ({ ...f, notes: v }))} multiline />
            </EditSection>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            disabled={save.isPending}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            Save changes
          </button>
        </div>
      </div>
    </>
  );
};

const EditSection = ({
  title, icon, right, children,
}: {
  title: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
      <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        {icon && <span className="text-slate-400">{icon}</span>}
        {title}
      </h4>
      {right}
    </div>
    <div className="space-y-3 px-4 py-3">{children}</div>
  </div>
);

const EditField = ({
  label, value, onChange, placeholder, multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) => (
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</label>
    {multiline ? (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    ) : (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    )}
  </div>
);

const PriceInput = ({
  label, value, onChange,
}: {
  label: string;
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
}) => (
  <label className="block">
    <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">{label}</span>
    <input
      type="number"
      min={0}
      value={value ?? ''}
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === '' ? undefined : Number(v));
      }}
      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
    />
  </label>
);
