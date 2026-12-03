import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Inbox, ChevronDown, ChevronUp, CheckCircle2, Clock, XCircle, Rocket,
  MapPin, Building2, Bike, Car, Truck, Hash, IndianRupee, ExternalLink, FileText,
} from 'lucide-react';
import { api } from '@/lib/api';
import { CUSTOMER_URL } from '@/lib/config';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';
interface SlotGroup { vehicleType: VehicleType; count: number; hourly?: number; daily?: number; monthly?: number }
interface Photo { url: string; width?: number; height?: number }

type Lead = {
  id: string; status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string; reviewedAt?: string | null;
  businessName: string; spaceName?: string | null;
  city: string; state?: string | null; pincode?: string | null;
  addressLine?: string | null; area?: string | null; landmark?: string | null;
  photos?: Photo[] | null; slotGroups?: SlotGroup[] | null; amenityIds?: string[] | null;
  notes?: string | null; slotsApprox?: number | null;
};

const VEHICLE_META: Record<VehicleType, { label: string; icon: typeof Car }> = {
  TWO_WHEELER:  { label: '2-wheeler', icon: Bike },
  FOUR_WHEELER: { label: '4-wheeler', icon: Car },
  HEAVY:        { label: 'Heavy',     icon: Truck },
};

const inr = (n?: number | null) => (n == null || n === 0) ? null : `₹${Number(n).toLocaleString('en-IN')}`;
const groupPrice = (g: SlotGroup) =>
  [[inr(g.hourly), '/hr'], [inr(g.daily), '/day'], [inr(g.monthly), '/mo']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || 'No price set';

const STATUS_META: Record<Lead['status'], { label: string; cls: string; icon: typeof Clock; hint: string }> = {
  PENDING:  { label: 'Under review',  cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',   icon: Clock,        hint: "Our team is reviewing your submission. We'll update this page as soon as it's decided." },
  APPROVED: { label: 'Approved & live', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', icon: CheckCircle2, hint: 'Your space is live. Open "Parking Spaces" on the left to manage it.' },
  REJECTED: { label: 'Not approved',  cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',       icon: XCircle,      hint: 'This submission was not approved. You can submit a fresh request with updated details.' },
};

export const MyRequestsPage = () => {
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ items: Lead[] }>({
    queryKey: ['my-vendor-leads'],
    queryFn: async () => (await api.get('/vendor/my-leads')).data,
  });

  const leads = data?.items ?? [];
  const pending = leads.filter((l) => l.status === 'PENDING').length;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">My listing requests</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Every parking space you've submitted from autosahay.com, with its review status.
          </p>
        </div>
        <a
          href={`${CUSTOMER_URL.replace(/\/$/, '')}/list-your-space`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Submit another space <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </header>

      {isLoading ? (
        <div className="card p-6 text-center text-sm text-slate-400">Loading…</div>
      ) : leads.length === 0 ? (
        <div className="card p-10 text-center">
          <Inbox className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-semibold">No listing requests yet</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            Submit your first parking space from the customer site. Once admin approves it, it will appear in "Parking Spaces".
          </p>
          <a
            href={`${CUSTOMER_URL.replace(/\/$/, '')}/list-your-space`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Go to "List your space" <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      ) : (
        <>
          {pending > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                {pending} request{pending > 1 ? 's' : ''} under review
              </p>
              <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-200/80">
                We'll call or email once a decision is made, usually within 24 hours.
              </p>
            </div>
          )}

          <ul className="space-y-3">
            {leads.map((lead) => {
              const status = STATUS_META[lead.status];
              const StatusIcon = status.icon;
              const open = openId === lead.id;
              const title = lead.spaceName || lead.businessName;
              const totalSlots = Array.isArray(lead.slotGroups)
                ? lead.slotGroups.reduce((s, g) => s + Number(g.count || 0), 0)
                : lead.slotsApprox ?? 0;

              return (
                <li key={lead.id} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : lead.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-900/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{title}</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}>
                          <StatusIcon className="h-3 w-3" /> {status.label}
                        </span>
                      </div>
                      <p className="mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" /> {[lead.area, lead.city, lead.state].filter(Boolean).join(', ')}
                        <span className="text-slate-300">·</span>
                        <Hash className="h-3 w-3" /> {totalSlots || '—'} slots
                        <span className="text-slate-300">·</span>
                        <Clock className="h-3 w-3" /> Submitted {fmtDate(lead.createdAt)}
                      </p>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                  </button>

                  {open && (
                    <div className="space-y-4 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/40">
                      <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${status.cls}`}>
                        <StatusIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p>{status.hint}</p>
                      </div>

                      {lead.status === 'APPROVED' && (
                        <a href="/spaces" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                          <Rocket className="h-3.5 w-3.5" /> Manage this space
                        </a>
                      )}

                      <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <Detail icon={<Building2 className="h-3.5 w-3.5" />} label="Business" value={lead.businessName} />
                        {(lead.addressLine || lead.area || lead.state || lead.pincode) && (
                          <Detail
                            icon={<MapPin className="h-3.5 w-3.5" />}
                            label="Address"
                            value={[lead.addressLine, lead.area, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ')}
                            full
                          />
                        )}
                        {lead.landmark && (
                          <Detail icon={<MapPin className="h-3.5 w-3.5" />} label="Landmark" value={lead.landmark} full />
                        )}
                        {lead.reviewedAt && (
                          <Detail icon={<Clock className="h-3.5 w-3.5" />} label="Reviewed" value={fmtDate(lead.reviewedAt)} />
                        )}
                      </dl>

                      {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 && (
                        <div>
                          <SectionLabel>Slots &amp; pricing</SectionLabel>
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
                        </div>
                      )}

                      {Array.isArray(lead.photos) && lead.photos.length > 0 && (
                        <div>
                          <SectionLabel>Photos ({lead.photos.length})</SectionLabel>
                          <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                            {lead.photos.map((p) => (
                              <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
                                <img src={p.url} alt="Space" className="h-24 w-full object-cover transition group-hover:scale-105" loading="lazy" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {lead.notes && (
                        <div>
                          <SectionLabel>Your notes</SectionLabel>
                          <p className="mt-1.5 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                            <FileText className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                            {lead.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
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
