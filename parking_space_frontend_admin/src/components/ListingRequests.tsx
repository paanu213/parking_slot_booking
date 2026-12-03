import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Inbox, ChevronDown, ChevronUp, UserPlus, XCircle, CheckCircle2, Rocket,
  Mail, Phone, MapPin, Building2, User, Hash, Clock, FileText, Wrench,
  Image as ImageIcon, Shield, Bike, Car, Truck, ExternalLink, IndianRupee, Loader2,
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

export const ListingRequests = ({ leadType }: { leadType: 'PARKING' | 'SERVICE' }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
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

  const { data } = useQuery({
    queryKey: ['vendor-leads', leadType, showAll ? 'ALL' : 'PENDING'],
    queryFn: async () =>
      (await api.get('/admin/vendor-leads', {
        params: { type: leadType, ...(showAll ? {} : { status: 'PENDING' }) },
      })).data,
  });

  // Amenities reference list, so we can show names instead of raw ids.
  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    enabled: !isService,
    queryKey: ['admin-amenities-ref'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
  });
  const amenityNameById = new Map((amenityData?.items ?? []).map((a) => [a.id, a.name]));

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      api.patch(`/admin/vendor-leads/${id}`, { status }),
    onSuccess: (_r, vars) => {
      setActionError((cur) => (cur?.id === vars.id ? null : cur));
      qc.invalidateQueries({ queryKey: ['vendor-leads'] });
    },
    onError: (e, vars) => {
      const resp = (e as { response?: { data?: { error?: { message?: string } } } }).response;
      setActionError({ id: vars.id, message: resp?.data?.error?.message ?? 'Could not update the request.' });
    },
  });

  const leads: Lead[] = data?.items ?? [];
  const pendingCount = leads.filter((l) => l.status === 'PENDING').length;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-brand-500" />
          <h2 className="text-sm font-semibold">{isService ? 'Service Partner Requests' : 'Space Listing Requests'}</h2>
          {pendingCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              {pendingCount} pending
            </span>
          )}
        </div>
        <button
          onClick={() => setShowAll((v) => !v)}
          className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
        >
          {showAll ? 'Show pending only' : 'Show all'}
        </button>
      </div>

      {leads.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-400">
          {isService ? 'No service requests.' : 'No listing requests.'}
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
                  <div className="space-y-4 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/40">
                    {/* Space + owner + contact */}
                    <div>
                      <SectionLabel>Owner &amp; contact</SectionLabel>
                      <dl className="mt-1.5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <Detail icon={<Building2 className="h-3.5 w-3.5" />} label="Business" value={lead.businessName} />
                        <Detail icon={<User className="h-3.5 w-3.5" />} label="Contact" value={lead.fullName} />
                        <Detail icon={<Mail className="h-3.5 w-3.5" />} label="Email" value={<a href={`mailto:${lead.email}`} className="text-brand-600 underline dark:text-brand-400">{lead.email}</a>} />
                        <Detail icon={<Phone className="h-3.5 w-3.5" />} label="Personal phone" value={<a href={`tel:${lead.phone}`} className="text-brand-600 underline dark:text-brand-400">{lead.phone}</a>} />
                        {lead.businessPhone && (
                          <Detail icon={<Phone className="h-3.5 w-3.5" />} label="Business phone" value={<a href={`tel:${lead.businessPhone}`} className="text-brand-600 underline dark:text-brand-400">{lead.businessPhone}</a>} />
                        )}
                        {lead.businessAddress && (
                          <Detail icon={<Building2 className="h-3.5 w-3.5" />} label="Business address" value={lead.businessAddress} full />
                        )}
                        <Detail
                          icon={<User className="h-3.5 w-3.5" />}
                          label="Submitted by"
                          value={lead.user ? `${lead.user.fullName} · ${lead.user.email}` : 'Guest (before sign-in was required)'}
                        />
                        <Detail icon={<Clock className="h-3.5 w-3.5" />} label="Submitted" value={fmtDate(lead.createdAt)} />
                        {lead.reviewedAt && <Detail icon={<Clock className="h-3.5 w-3.5" />} label="Reviewed" value={fmtDate(lead.reviewedAt)} />}
                      </dl>
                    </div>

                    {/* KYC */}
                    {(lead.aadharNumber || lead.aadharDocUrl) && (
                      <div>
                        <SectionLabel>KYC</SectionLabel>
                        <dl className="mt-1.5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                          {lead.aadharNumber && (
                            <Detail icon={<Shield className="h-3.5 w-3.5" />} label="Aadhaar number" value={<code className="font-mono text-xs">{lead.aadharNumber}</code>} />
                          )}
                          {lead.aadharDocUrl && (
                            <Detail
                              icon={<FileText className="h-3.5 w-3.5" />}
                              label="Aadhaar document"
                              value={<a href={lead.aadharDocUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 underline dark:text-brand-400">Open <ExternalLink className="h-3 w-3" /></a>}
                            />
                          )}
                        </dl>
                      </div>
                    )}

                    {/* Parking-only: space + address */}
                    {!isService && (
                      <div>
                        <SectionLabel>The space</SectionLabel>
                        <dl className="mt-1.5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                          {lead.spaceName && <Detail icon={<Building2 className="h-3.5 w-3.5" />} label="Space name" value={lead.spaceName} />}
                          {lead.landmark && <Detail icon={<MapPin className="h-3.5 w-3.5" />} label="Landmark" value={lead.landmark} />}
                          {(lead.addressLine || lead.area || lead.state || lead.pincode) && (
                            <Detail
                              icon={<MapPin className="h-3.5 w-3.5" />}
                              label="Address"
                              value={[lead.addressLine, lead.area, lead.city, lead.district, lead.state, lead.pincode].filter(Boolean).join(', ')}
                              full
                            />
                          )}
                          {(lead.latitude != null && lead.longitude != null) && (
                            <Detail
                              icon={<MapPin className="h-3.5 w-3.5" />}
                              label="Coordinates"
                              value={<code className="font-mono text-xs">{Number(lead.latitude).toFixed(5)}, {Number(lead.longitude).toFixed(5)}</code>}
                            />
                          )}
                          {lead.mapsUrl && (
                            <Detail
                              icon={<MapPin className="h-3.5 w-3.5" />}
                              label="Google Maps"
                              value={<a href={lead.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 underline dark:text-brand-400">Open <ExternalLink className="h-3 w-3" /></a>}
                            />
                          )}
                          {lead.description && (
                            <Detail icon={<FileText className="h-3.5 w-3.5" />} label="Description" value={lead.description} full />
                          )}
                        </dl>
                      </div>
                    )}

                    {/* Slots + pricing */}
                    {!isService && (
                      <div>
                        <SectionLabel>Slots &amp; pricing</SectionLabel>
                        {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 ? (
                          <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {lead.slotGroups.map((g, i) => {
                              const meta = VEHICLE_META[g.vehicleType];
                              const Icon = meta?.icon ?? Car;
                              return (
                                <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900/60">
                                  <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 font-semibold">
                                      <Icon className="h-3.5 w-3.5 text-brand-600" /> {meta?.label ?? g.vehicleType}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                                      <Hash className="h-3 w-3" /> {g.count}
                                    </span>
                                  </div>
                                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                                    <IndianRupee className="h-3 w-3" /> {groupPrice(g)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <dl className="mt-1.5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                            <Detail icon={<Hash className="h-3.5 w-3.5" />} label="Total slots" value={lead.spaceDetails?.totalSlots ?? lead.slotsApprox ?? '-'} />
                            {lead.spaceDetails && (
                              <Detail icon={<FileText className="h-3.5 w-3.5" />} label="Pricing" value={priceList(lead.spaceDetails)} full />
                            )}
                          </dl>
                        )}
                      </div>
                    )}

                    {/* Amenities */}
                    {!isService && Array.isArray(lead.amenityIds) && lead.amenityIds.length > 0 && (
                      <div>
                        <SectionLabel>Amenities</SectionLabel>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {lead.amenityIds.map((id) => (
                            <span key={id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                              {amenityNameById.get(id) ?? id}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Photos */}
                    {!isService && Array.isArray(lead.photos) && lead.photos.length > 0 && (
                      <div>
                        <SectionLabel>Photos ({lead.photos.length})</SectionLabel>
                        <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                          {lead.photos.map((p) => (
                            <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer" className="group relative block overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
                              <img src={p.url} alt="Space" className="h-24 w-full object-cover transition group-hover:scale-105" loading="lazy" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Service lead extras */}
                    {isService && (
                      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <Detail icon={<Wrench className="h-3.5 w-3.5" />} label="Service" value={lead.serviceCategory ?? '-'} />
                      </dl>
                    )}

                    {lead.notes && (
                      <div>
                        <SectionLabel>Notes from applicant</SectionLabel>
                        <p className="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">{lead.notes}</p>
                      </div>
                    )}

                    {actionError?.id === lead.id && (
                      <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                        {actionError.message}
                      </p>
                    )}

                    {lead.status === 'PENDING' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {isService ? (
                          <button
                            onClick={() => setStatus.mutate({ id: lead.id, status: 'APPROVED' })}
                            disabled={setStatus.isPending}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                        ) : fullSubmission ? (
                          <>
                            <button
                              onClick={() => setStatus.mutate({ id: lead.id, status: 'APPROVED' })}
                              disabled={setStatus.isPending}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {setStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
                              Approve &amp; publish
                            </button>
                            <span className="text-[11px] text-slate-500">
                              Creates the vendor &amp; live listing in one step.
                            </span>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => makeVendor(lead)}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
                            >
                              <UserPlus className="h-3.5 w-3.5" /> Make as Vendor
                            </button>
                            <span className="text-[11px] text-slate-500">
                              Legacy request — missing space details, create the vendor manually.
                            </span>
                          </>
                        )}
                        <button
                          onClick={() => setStatus.mutate({ id: lead.id, status: 'REJECTED' })}
                          disabled={setStatus.isPending}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-800/50 dark:hover:bg-red-900/20"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                    {lead.status === 'APPROVED' && (
                      <p className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {isService ? 'Approved.' : fullSubmission ? 'Approved — listing is live.' : 'Converted to vendor.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const Detail = ({
  icon, label, value, full,
}: { icon: React.ReactNode; label: string; value: React.ReactNode; full?: boolean }) => (
  <div className={full ? 'sm:col-span-2' : ''}>
    <dt className="mb-0.5 flex items-center gap-1.5 text-xs text-slate-400">{icon} {label}</dt>
    <dd className="break-words text-slate-700 dark:text-slate-200">{value}</dd>
  </div>
);

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
    {children}
  </p>
);

// Keep icons used only in JSX branches from being tree-shaken as unused.
void ImageIcon;
