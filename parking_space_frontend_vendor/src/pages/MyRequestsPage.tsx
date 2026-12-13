import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import {
  Inbox, ChevronDown, ChevronUp, CheckCircle2, Clock, XCircle, Rocket,
  MapPin, Building2, Bike, Car, Truck, Hash, IndianRupee, Plus, FileText,
  ChevronLeft, ChevronRight, Image as ImageIcon, Calendar, ShieldCheck, ShieldAlert,
} from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip,
  Stack, Box, Typography, Grid, Divider,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

const fmtDay = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';
interface SlotGroup { vehicleType: VehicleType; count: number; hourly?: number; daily?: number; monthly?: number }
interface Photo { url: string; width?: number; height?: number }

type Lead = {
  id: string; displayId?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string; reviewedAt?: string | null;
  businessName: string; spaceName?: string | null;
  city: string; state?: string | null; pincode?: string | null;
  addressLine?: string | null; area?: string | null; landmark?: string | null;
  photos?: Photo[] | null; slotGroups?: SlotGroup[] | null; amenityIds?: string[] | null;
  notes?: string | null; slotsApprox?: number | null;
  rejectionNote?: string | null;
  aadharNumber?: string | null;
  aadharDocUrl?: string | null;
  kycVerifiedAt?: string | null;
};

const maskAadhar = (n?: string | null) => {
  if (!n) return '';
  const digits = n.replace(/\D/g, '');
  if (digits.length !== 12) return n;
  return `XXXX XXXX ${digits.slice(8)}`;
};

const VEHICLE_META: Record<VehicleType, { label: string; icon: typeof Car; color: string }> = {
  TWO_WHEELER:  { label: '2-wheeler', icon: Bike,  color: '#0891b2' },  // cyan
  FOUR_WHEELER: { label: '4-wheeler', icon: Car,   color: '#4f46e5' },  // indigo
  HEAVY:        { label: 'Heavy',     icon: Truck, color: '#b45309' },  // amber
};

const inr = (n?: number | null) => (n == null || n === 0) ? null : `₹${Number(n).toLocaleString('en-IN')}`;
const groupPrice = (g: SlotGroup) =>
  [[inr(g.hourly), '/hr'], [inr(g.daily), '/day'], [inr(g.monthly), '/mo']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || 'No price set';

type Tone = 'warning' | 'success' | 'danger';

const STATUS_META: Record<Lead['status'], {
  label: string; tone: Tone; icon: typeof Clock; hint: string;
  gradient: string;   // soft background wash for the expanded header
  accent: string;     // the single accent color used for pips, dividers, numbers
}> = {
  PENDING:  {
    label: 'Under review', tone: 'warning', icon: Clock,
    hint:  "Our team is reviewing your submission. We'll update this page as soon as it's decided.",
    gradient: 'linear-gradient(135deg, rgba(251,191,36,0.12) 0%, rgba(251,191,36,0.02) 100%)',
    accent: '#b45309',
  },
  APPROVED: {
    label: 'Approved & live', tone: 'success', icon: CheckCircle2,
    hint:  'Your space is live. Open "Parking Spaces" on the left to manage it.',
    gradient: 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(16,185,129,0.02) 100%)',
    accent: '#059669',
  },
  REJECTED: {
    label: 'Not approved', tone: 'danger', icon: XCircle,
    hint:  'This submission was not approved. Review the reason below, make the changes and resubmit · no need to start over.',
    gradient: 'linear-gradient(135deg, rgba(244,63,94,0.12) 0%, rgba(244,63,94,0.02) 100%)',
    accent: '#be123c',
  },
};

const PAGE_SIZE = 8;

/** Compact key/value in the detail grid. */
const Detail = ({ icon, label, value, full }: { icon: React.ReactNode; label: string; value: React.ReactNode; full?: boolean }) => (
  <Grid item xs={12} sm={full ? 12 : 6}>
    <Stack direction="row" alignItems="center" spacing={0.75} sx={{ color: 'text.disabled', mb: 0.25 }}>
      {icon}
      <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700, fontSize: '0.65rem' }}>{label}</Typography>
    </Stack>
    <Typography variant="body2" color="text.primary" sx={{ wordBreak: 'break-word', fontWeight: 500 }}>{value}</Typography>
  </Grid>
);

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <Typography variant="caption" fontWeight={700} color="text.secondary"
    sx={{ textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.68rem' }}
  >
    {children}
  </Typography>
);

/** Three-step timeline across the top of the expanded view. */
const Timeline = ({ lead }: { lead: Lead }) => {
  const steps = [
    { key: 'submit',  label: 'Submitted',    date: lead.createdAt, done: true },
    { key: 'review',  label: lead.status === 'PENDING' ? 'Under review' : 'Reviewed', date: lead.reviewedAt ?? null, done: lead.status !== 'PENDING' || true },
    { key: 'outcome', label: lead.status === 'APPROVED' ? 'Live' : lead.status === 'REJECTED' ? 'Not approved' : 'Pending decision',
      date: lead.status !== 'PENDING' ? lead.reviewedAt : null,
      done: lead.status !== 'PENDING' },
  ];
  const activeIdx = lead.status === 'PENDING' ? 1 : 2;

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0 }}>
      {steps.map((s, i) => {
        const isDone   = i < activeIdx || (i === activeIdx && s.done);
        const isActive = i === activeIdx;
        const accent   = lead.status === 'APPROVED' && i === 2 ? '#059669'
                       : lead.status === 'REJECTED' && i === 2 ? '#be123c'
                       : isActive ? '#b45309' : isDone ? '#059669' : '#cbd5e1';
        return (
          <Box key={s.key} sx={{ display: 'flex', alignItems: 'flex-start', flex: i < steps.length - 1 ? 1 : 'none', minWidth: 0 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
              <Box sx={{
                width: 24, height: 24, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                bgcolor: isDone ? accent : 'background.paper',
                border: `2px solid ${accent}`,
                color: isDone ? 'common.white' : accent,
                fontSize: '0.7rem', fontWeight: 700,
                boxShadow: isActive ? `0 0 0 4px ${accent}22` : 'none',
              }}>
                {isDone ? <CheckCircle2 size={13} /> : i + 1}
              </Box>
              <Box sx={{ textAlign: 'center', minWidth: 72 }}>
                <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: isActive || isDone ? 'text.primary' : 'text.disabled', fontSize: '0.7rem' }}>
                  {s.label}
                </Typography>
                {s.date && (
                  <Typography variant="caption" sx={{ display: 'block', color: 'text.disabled', fontSize: '0.65rem' }}>
                    {fmtDay(s.date)}
                  </Typography>
                )}
              </Box>
            </Box>
            {i < steps.length - 1 && (
              <Box sx={{
                flex: 1, height: 2, bgcolor: i < activeIdx ? '#059669' : '#e2e8f0',
                mt: '11px', mx: 1, borderRadius: 1, minWidth: 16,
              }} />
            )}
          </Box>
        );
      })}
    </Box>
  );
};

const MyRequestsPageBody = () => {
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage]     = useState(1);

  const { data, isLoading } = useQuery<{ items: Lead[] }>({
    queryKey: ['my-vendor-leads'],
    queryFn: async () => (await api.get('/vendor/my-leads')).data,
  });

  const leads = data?.items ?? [];
  const pending = leads.filter((l) => l.status === 'PENDING').length;

  const totalPages = Math.max(1, Math.ceil(leads.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const pagedLeads = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return leads.slice(start, start + PAGE_SIZE);
  }, [leads, safePage]);

  const rangeStart = leads.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd   = Math.min(safePage * PAGE_SIZE, leads.length);

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="My listing requests"
        subtitle="Every parking space you've submitted, with its review status."
        actions={
          <DsButton
            component={RouterLink}
            to="/submit-space"
            startIcon={<Plus size={14} />}
          >
            Submit another space
          </DsButton>
        }
      />

      {isLoading ? (
        <DsCard sx={{ textAlign: 'center' }}>
          <Typography variant="body2" color="text.disabled">Loading...</Typography>
        </DsCard>
      ) : leads.length === 0 ? (
        <DsCard sx={{ textAlign: 'center', py: 5 }}>
          <Box sx={{ color: 'text.disabled', display: 'flex', justifyContent: 'center' }}>
            <Inbox size={40} />
          </Box>
          <Typography variant="body2" fontWeight={700} sx={{ mt: 1.5 }}>No listing requests yet</Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5, maxWidth: 360, mx: 'auto' }}>
            Submit your first parking space. Once admin approves it, it will appear in "Parking Spaces".
          </Typography>
          <DsButton
            component={RouterLink}
            to="/submit-space"
            startIcon={<Plus size={14} />}
            sx={{ mt: 2 }}
          >
            Submit a space
          </DsButton>
        </DsCard>
      ) : (
        <Stack spacing={1.5}>
          {pending > 0 && (
            <DsCard sx={{ bgcolor: 'warning.lighter', borderColor: 'warning.light' }}>
              <Typography variant="body2" fontWeight={700} color="warning.dark">
                {pending} request{pending > 1 ? 's' : ''} under review
              </Typography>
              <Typography variant="caption" color="warning.dark" display="block" sx={{ mt: 0.25 }}>
                We'll call or email once a decision is made, usually within 24 hours.
              </Typography>
            </DsCard>
          )}

          {pagedLeads.map((lead) => {
            const status = STATUS_META[lead.status];
            const StatusIcon = status.icon;
            const open = openId === lead.id;
            const title = lead.spaceName || lead.businessName;
            const totalSlots = Array.isArray(lead.slotGroups)
              ? lead.slotGroups.reduce((s, g) => s + Number(g.count || 0), 0)
              : lead.slotsApprox ?? 0;

            return (
              <DsCard key={lead.id} disableContentPadding
                sx={{
                  overflow: 'hidden',
                  borderColor: open ? status.accent : 'divider',
                  transition: 'border-color 180ms',
                }}
              >
                {/* ── Collapsed header (always visible, click to toggle) ── */}
                <Box
                  component="button"
                  type="button"
                  onClick={() => setOpenId(open ? null : lead.id)}
                  sx={{
                    display: 'flex', flexWrap: 'wrap', alignItems: 'center',
                    justifyContent: 'space-between', gap: 1.5,
                    width: '100%', textAlign: 'left',
                    px: 2.5, py: 2, border: 'none', bgcolor: 'transparent',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                      {lead.displayId && (
                        <Typography variant="caption" fontWeight={700}
                          sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'action.hover',
                                color: 'text.secondary', fontFamily: 'monospace', letterSpacing: 0.3 }}>
                          {lead.displayId}
                        </Typography>
                      )}
                      <Typography variant="body2" fontWeight={700}>{title}</Typography>
                      <StatusChip tone={status.tone}
                        label={
                          <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                            <StatusIcon size={11} />
                            <span>{status.label}</span>
                          </Stack>
                        }
                      />
                    </Stack>
                    <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap"
                      sx={{ mt: 0.5, color: 'text.secondary' }}
                    >
                      <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                        <MapPin size={11} />
                        <Typography variant="caption">
                          {[lead.area, lead.city, lead.state].filter(Boolean).join(', ') || '·'}
                        </Typography>
                      </Stack>
                      {totalSlots > 0 && (
                        <>
                          <Typography variant="caption" color="text.disabled">·</Typography>
                          <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                            <Hash size={11} />
                            <Typography variant="caption">{totalSlots} slots</Typography>
                          </Stack>
                        </>
                      )}
                      <Typography variant="caption" color="text.disabled">·</Typography>
                      <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                        <Clock size={11} />
                        <Typography variant="caption">Submitted {fmtDate(lead.createdAt)}</Typography>
                      </Stack>
                    </Stack>
                  </Box>
                  {open ? <ChevronUp size={16} color="#94a3b8" /> : <ChevronDown size={16} color="#94a3b8" />}
                </Box>

                {/* ── Expanded panel ── */}
                {open && (
                  <Box>
                    {/* Status banner with tinted wash + timeline */}
                    <Box sx={{
                      background: status.gradient,
                      borderTop: `1px solid ${status.accent}33`,
                      borderBottom: '1px solid',
                      borderBottomColor: 'divider',
                      px: 2.5, py: 2.25,
                    }}>
                      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} justifyContent="space-between">
                        <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ minWidth: 0, flex: 1 }}>
                          <Box sx={{
                            width: 32, height: 32, borderRadius: '50%',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            bgcolor: status.accent, color: 'common.white', flexShrink: 0,
                          }}>
                            <StatusIcon size={16} />
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="subtitle2" fontWeight={700} sx={{ color: status.accent }}>
                              {status.label}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
                              {status.hint}
                            </Typography>
                          </Box>
                        </Stack>
                        {lead.status === 'APPROVED' && (
                          <DsButton
                            component="a" href="/spaces" size="small"
                            startIcon={<Rocket size={13} />}
                          >
                            Manage this space
                          </DsButton>
                        )}
                      </Stack>

                      {/* Timeline */}
                      <Box sx={{ mt: 2, pt: 2, borderTop: `1px dashed ${status.accent}33` }}>
                        <Timeline lead={lead} />
                      </Box>
                    </Box>

                    {/* Body — details, slots, photos, notes */}
                    <Box sx={{ px: 2.5, py: 2.5 }}>
                      <Stack spacing={2.5}>
                        {/* Address / business grid */}
                        <Box>
                          <SectionLabel>Request details</SectionLabel>
                          <Grid container columnSpacing={2.5} rowSpacing={1.75} sx={{ mt: 0.5 }}>
                            <Detail icon={<Building2 size={13} />} label="Business" value={lead.businessName} />
                            {(lead.addressLine || lead.area || lead.state || lead.pincode) && (
                              <Detail full icon={<MapPin size={13} />} label="Address"
                                value={[lead.addressLine, lead.area, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ')}
                              />
                            )}
                            {lead.landmark && (
                              <Detail full icon={<MapPin size={13} />} label="Landmark" value={lead.landmark} />
                            )}
                            <Detail icon={<Calendar size={13} />} label="Submitted" value={fmtDate(lead.createdAt)} />
                            {lead.reviewedAt && (
                              <Detail icon={<Clock size={13} />} label="Reviewed" value={fmtDate(lead.reviewedAt)} />
                            )}
                          </Grid>
                        </Box>

                        {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 && (
                          <>
                            <Divider />
                            <Box>
                              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                                <SectionLabel>Slots &amp; pricing</SectionLabel>
                                <Typography variant="caption" color="text.disabled">
                                  {totalSlots} total slot{totalSlots === 1 ? '' : 's'}
                                </Typography>
                              </Stack>
                              <Grid container spacing={1.25}>
                                {lead.slotGroups.map((g, i) => {
                                  const meta = VEHICLE_META[g.vehicleType];
                                  const Icon = meta?.icon ?? Car;
                                  const color = meta?.color ?? '#6366f1';
                                  return (
                                    <Grid item xs={12} sm={6} lg={4} key={i}>
                                      <Box sx={{
                                        position: 'relative',
                                        borderRadius: 2, border: '1px solid', borderColor: 'divider',
                                        bgcolor: 'background.paper', p: 1.75,
                                        overflow: 'hidden',
                                        transition: 'all 180ms',
                                        '&:hover': {
                                          borderColor: color,
                                          boxShadow: `0 4px 14px -6px ${color}44`,
                                          transform: 'translateY(-1px)',
                                        },
                                      }}>
                                        {/* Left accent bar */}
                                        <Box sx={{
                                          position: 'absolute', left: 0, top: 0, bottom: 0, width: 3,
                                          bgcolor: color,
                                        }} />
                                        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                          <Stack direction="row" alignItems="center" spacing={1}>
                                            <Box sx={{
                                              width: 32, height: 32, borderRadius: 1.5,
                                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                                              bgcolor: `${color}14`, color,
                                            }}>
                                              <Icon size={16} />
                                            </Box>
                                            <Box>
                                              <Typography variant="body2" fontWeight={700}>
                                                {meta?.label ?? g.vehicleType}
                                              </Typography>
                                              <Typography variant="caption" color="text.disabled">
                                                vehicle type
                                              </Typography>
                                            </Box>
                                          </Stack>
                                          <Box sx={{ textAlign: 'right' }}>
                                            <Typography variant="h6" fontWeight={800} sx={{ color, lineHeight: 1 }}>
                                              {g.count}
                                            </Typography>
                                            <Typography variant="caption" color="text.disabled">
                                              slots
                                            </Typography>
                                          </Box>
                                        </Stack>
                                        <Divider sx={{ my: 1.25 }} />
                                        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'text.secondary' }}>
                                          <IndianRupee size={11} />
                                          <Typography variant="caption">{groupPrice(g)}</Typography>
                                        </Stack>
                                      </Box>
                                    </Grid>
                                  );
                                })}
                              </Grid>
                            </Box>
                          </>
                        )}

                        {(lead.aadharNumber || lead.aadharDocUrl) && (() => {
                          const verified = !!lead.kycVerifiedAt;
                          const accent  = verified ? '#059669' : '#b45309';
                          const bgTint  = verified ? 'rgba(16,185,129,0.06)' : 'rgba(251,191,36,0.08)';
                          const brdTint = verified ? 'rgba(16,185,129,0.3)'  : 'rgba(251,191,36,0.3)';
                          const Icon    = verified ? ShieldCheck : ShieldAlert;
                          return (
                            <>
                              <Divider />
                              <Box>
                                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
                                  <Icon size={13} color={accent} />
                                  <SectionLabel>KYC (Aadhaar)</SectionLabel>
                                </Stack>
                                <Box sx={{
                                  p: 1.75, borderRadius: 2,
                                  border: '1px solid', borderColor: brdTint,
                                  bgcolor: bgTint,
                                }}>
                                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                                    <Box sx={{ minWidth: 0 }}>
                                      {lead.aadharNumber && (
                                        <Typography variant="body2" sx={{ fontFamily: 'ui-monospace, monospace', fontWeight: 600 }}>
                                          {maskAadhar(lead.aadharNumber)}
                                        </Typography>
                                      )}
                                      <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mt: 0.5 }}>
                                        <Box sx={{
                                          px: 1, py: 0.25, borderRadius: 999,
                                          bgcolor: accent, color: 'common.white',
                                          fontSize: '0.65rem', fontWeight: 700,
                                          letterSpacing: '0.04em', textTransform: 'uppercase',
                                        }}>
                                          {verified ? 'Verified' : 'Pending verification'}
                                        </Box>
                                        <Typography variant="caption" color="text.secondary">
                                          {verified
                                            ? "Your KYC is approved, so future submissions won't re-ask for it."
                                            : 'Admin will verify your Aadhaar as part of this review.'}
                                        </Typography>
                                      </Stack>
                                    </Box>
                                    {lead.aadharDocUrl && (
                                      <DsButton
                                        {...({ component: 'a', href: lead.aadharDocUrl, target: '_blank', rel: 'noopener noreferrer' } as any)}
                                        variant="outline"
                                        tone="neutral"
                                        size="small"
                                      >
                                        View document
                                      </DsButton>
                                    )}
                                  </Stack>
                                </Box>
                              </Box>
                            </>
                          );
                        })()}

                        {Array.isArray(lead.photos) && lead.photos.length > 0 && (
                          <>
                            <Divider />
                            <Box>
                              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                                <Stack direction="row" alignItems="center" spacing={0.75}>
                                  <ImageIcon size={13} color="#94a3b8" />
                                  <SectionLabel>Photos</SectionLabel>
                                </Stack>
                                <Typography variant="caption" color="text.disabled">
                                  {lead.photos.length} image{lead.photos.length === 1 ? '' : 's'}
                                </Typography>
                              </Stack>
                              <Box sx={{
                                display: 'grid', gap: 1,
                                gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(4, 1fr)', md: 'repeat(6, 1fr)' },
                              }}>
                                {lead.photos.map((p) => (
                                  <Box key={p.url} component="a" href={p.url} target="_blank" rel="noopener noreferrer"
                                    sx={{
                                      position: 'relative',
                                      display: 'block', overflow: 'hidden', borderRadius: 2,
                                      border: '1px solid', borderColor: 'divider',
                                      bgcolor: 'background.paper',
                                      transition: 'all 180ms',
                                      '&:hover': {
                                        borderColor: 'primary.main',
                                        boxShadow: 2,
                                      },
                                      '&:hover img': { transform: 'scale(1.08)' },
                                      '&:hover .ph-overlay': { opacity: 1 },
                                    }}
                                  >
                                    <Box component="img" src={p.url} alt="Space" loading="lazy"
                                      sx={{
                                        display: 'block',
                                        height: 104, width: '100%', objectFit: 'cover',
                                        transition: 'transform 220ms',
                                      }}
                                    />
                                    <Box className="ph-overlay" sx={{
                                      position: 'absolute', inset: 0,
                                      bgcolor: 'rgba(15,23,42,0.5)',
                                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                                      opacity: 0, transition: 'opacity 180ms',
                                      color: 'common.white',
                                    }}>
                                      <Typography variant="caption" fontWeight={700}>Open</Typography>
                                    </Box>
                                  </Box>
                                ))}
                              </Box>
                            </Box>
                          </>
                        )}

                        {lead.status === 'REJECTED' && (
                          <>
                            <Divider />
                            <Box>
                              <SectionLabel>Reason for rejection</SectionLabel>
                              <Box sx={{
                                mt: 0.75, p: 1.75, borderRadius: 2,
                                border: '1px solid', borderColor: 'rgba(244,63,94,0.3)',
                                bgcolor: 'rgba(244,63,94,0.06)',
                                position: 'relative',
                              }}>
                                <Box sx={{
                                  position: 'absolute', left: 0, top: 10, bottom: 10, width: 3,
                                  bgcolor: '#be123c', borderRadius: '0 2px 2px 0',
                                }} />
                                <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ ml: 0.5 }}>
                                  <Box sx={{ color: '#be123c', mt: 0.25 }}>
                                    <XCircle size={14} />
                                  </Box>
                                  <Typography variant="body2" sx={{ color: '#9f1239' }}>
                                    {lead.rejectionNote || (
                                      <Box component="span" sx={{ color: '#be123c80', fontStyle: 'italic' }}>
                                        No reason was recorded for this rejection.
                                      </Box>
                                    )}
                                  </Typography>
                                </Stack>
                              </Box>

                              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1.5 }}>
                                <DsButton
                                  component={RouterLink as any}
                                  to={`/submit-space?editLeadId=${lead.id}`}
                                  variant="solid"
                                  tone="primary"
                                  size="small"
                                  startIcon={<FileText size={14} />}
                                >
                                  Edit &amp; resubmit this request
                                </DsButton>
                                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                                  Opens the original form with your details pre-filled · no need to start from scratch.
                                </Typography>
                              </Stack>
                            </Box>
                          </>
                        )}

                        {lead.notes && (
                          <>
                            <Divider />
                            <Box>
                              <SectionLabel>Your notes</SectionLabel>
                              <Box sx={{
                                mt: 0.75, borderRadius: 2, border: '1px solid', borderColor: 'divider',
                                bgcolor: 'grey.50', p: 1.75,
                                position: 'relative',
                              }}>
                                <Box sx={{
                                  position: 'absolute', left: 0, top: 10, bottom: 10, width: 3,
                                  bgcolor: 'primary.main', borderRadius: '0 2px 2px 0',
                                }} />
                                <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ ml: 0.5 }}>
                                  <Box sx={{ color: 'text.disabled', mt: 0.25 }}>
                                    <FileText size={14} />
                                  </Box>
                                  <Typography variant="body2" color="text.primary" sx={{ fontStyle: 'italic' }}>
                                    {lead.notes}
                                  </Typography>
                                </Stack>
                              </Box>
                            </Box>
                          </>
                        )}
                      </Stack>
                    </Box>
                  </Box>
                )}
              </DsCard>
            );
          })}

          {/* ── Pagination ── */}
          {leads.length > PAGE_SIZE && (
            <Box sx={{
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
              gap: 1.5, pt: 1,
            }}>
              <Typography variant="caption" color="text.secondary">
                Showing <b>{rangeStart}–{rangeEnd}</b> of <b>{leads.length}</b> request{leads.length === 1 ? '' : 's'}
              </Typography>
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <DsButton
                  size="small" variant="outline" tone="neutral"
                  disabled={safePage <= 1}
                  startIcon={<ChevronLeft size={14} />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </DsButton>
                <Box sx={{
                  px: 1.25, py: 0.5,
                  borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                  bgcolor: 'background.paper',
                  fontSize: '0.8rem', fontWeight: 600, color: 'text.primary',
                  minWidth: 72, textAlign: 'center',
                }}>
                  Page {safePage} of {totalPages}
                </Box>
                <DsButton
                  size="small" variant="outline" tone="neutral"
                  disabled={safePage >= totalPages}
                  endIcon={<ChevronRight size={14} />}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </DsButton>
              </Stack>
            </Box>
          )}
        </Stack>
      )}
    </Box>
  );
};

export const MyRequestsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <MyRequestsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
