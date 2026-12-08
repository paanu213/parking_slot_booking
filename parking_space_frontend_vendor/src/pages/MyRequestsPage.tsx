import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Inbox, ChevronDown, ChevronUp, CheckCircle2, Clock, XCircle, Rocket,
  MapPin, Building2, Bike, Car, Truck, Hash, IndianRupee, ExternalLink, FileText,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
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

const STATUS_META: Record<Lead['status'], { label: string; tone: 'warning' | 'success' | 'danger'; icon: typeof Clock; hint: string }> = {
  PENDING:  { label: 'Under review',   tone: 'warning', icon: Clock,        hint: "Our team is reviewing your submission. We'll update this page as soon as it's decided." },
  APPROVED: { label: 'Approved & live', tone: 'success', icon: CheckCircle2, hint: 'Your space is live. Open "Parking Spaces" on the left to manage it.' },
  REJECTED: { label: 'Not approved',   tone: 'danger',  icon: XCircle,      hint: 'This submission was not approved. You can submit a fresh request with updated details.' },
};

const Detail = ({
  icon, label, value, full,
}: { icon: React.ReactNode; label: string; value: React.ReactNode; full?: boolean }) => (
  <Grid item xs={12} sm={full ? 12 : 6}>
    <Stack direction="row" alignItems="center" spacing={0.75} sx={{ color: 'text.disabled', mb: 0.25 }}>
      {icon}
      <Typography variant="caption">{label}</Typography>
    </Stack>
    <Typography variant="body2" color="text.primary" sx={{ wordBreak: 'break-word' }}>{value}</Typography>
  </Grid>
);

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <Typography variant="caption" fontWeight={700} color="text.secondary"
    sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
  >
    {children}
  </Typography>
);

const MyRequestsPageBody = () => {
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ items: Lead[] }>({
    queryKey: ['my-vendor-leads'],
    queryFn: async () => (await api.get('/vendor/my-leads')).data,
  });

  const leads = data?.items ?? [];
  const pending = leads.filter((l) => l.status === 'PENDING').length;
  const submitUrl = `${CUSTOMER_URL.replace(/\/$/, '')}/list-your-space`;

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="My listing requests"
        subtitle="Every parking space you've submitted from autosahay.com, with its review status."
        actions={
          <DsButton
            component="a"
            href={submitUrl}
            {...({ target: '_blank', rel: 'noopener noreferrer' } as any)}
            endIcon={<ExternalLink size={14} />}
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
            Submit your first parking space from the customer site. Once admin approves it, it will appear in "Parking Spaces".
          </Typography>
          <DsButton
            component="a"
            href={submitUrl}
            {...({ target: '_blank', rel: 'noopener noreferrer' } as any)}
            endIcon={<ExternalLink size={14} />}
            sx={{ mt: 2 }}
          >
            Go to "List your space"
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

          {leads.map((lead) => {
            const status = STATUS_META[lead.status];
            const StatusIcon = status.icon;
            const open = openId === lead.id;
            const title = lead.spaceName || lead.businessName;
            const totalSlots = Array.isArray(lead.slotGroups)
              ? lead.slotGroups.reduce((s, g) => s + Number(g.count || 0), 0)
              : lead.slotsApprox ?? 0;

            return (
              <DsCard key={lead.id} disableContentPadding>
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
                          {[lead.area, lead.city, lead.state].filter(Boolean).join(', ')}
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

                {open && (
                  <Box sx={{
                    borderTop: '1px solid', borderColor: 'divider',
                    bgcolor: 'action.hover', px: 2.5, py: 2,
                  }}>
                    <Stack spacing={2}>
                      <Box sx={{
                        display: 'flex', alignItems: 'flex-start', gap: 1,
                        bgcolor: status.tone === 'warning' ? 'warning.lighter'
                          : status.tone === 'success' ? 'success.lighter'
                          : 'error.lighter',
                        color: status.tone === 'warning' ? 'warning.dark'
                          : status.tone === 'success' ? 'success.dark'
                          : 'error.dark',
                        px: 1.5, py: 1, borderRadius: 1,
                      }}>
                        <Box sx={{ mt: 0.25, flexShrink: 0 }}>
                          <StatusIcon size={14} />
                        </Box>
                        <Typography variant="caption">{status.hint}</Typography>
                      </Box>

                      {lead.status === 'APPROVED' && (
                        <DsButton
                          component="a" href="/spaces" size="small"
                          startIcon={<Rocket size={13} />}
                          sx={{ alignSelf: 'flex-start' }}
                        >
                          Manage this space
                        </DsButton>
                      )}

                      <Grid container columnSpacing={2} rowSpacing={1.5}>
                        <Detail icon={<Building2 size={13} />} label="Business" value={lead.businessName} />
                        {(lead.addressLine || lead.area || lead.state || lead.pincode) && (
                          <Detail full icon={<MapPin size={13} />} label="Address"
                            value={[lead.addressLine, lead.area, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ')}
                          />
                        )}
                        {lead.landmark && (
                          <Detail full icon={<MapPin size={13} />} label="Landmark" value={lead.landmark} />
                        )}
                        {lead.reviewedAt && (
                          <Detail icon={<Clock size={13} />} label="Reviewed" value={fmtDate(lead.reviewedAt)} />
                        )}
                      </Grid>

                      {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 && (
                        <Box>
                          <SectionLabel>Slots &amp; pricing</SectionLabel>
                          <Grid container spacing={1} sx={{ mt: 0.5 }}>
                            {lead.slotGroups.map((g, i) => {
                              const meta = VEHICLE_META[g.vehicleType];
                              const Icon = meta?.icon ?? Car;
                              return (
                                <Grid item xs={12} sm={6} lg={4} key={i}>
                                  <Box sx={{
                                    borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                                    bgcolor: 'background.paper', p: 1.5,
                                  }}>
                                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                                      <Stack direction="row" alignItems="center" spacing={0.75}>
                                        <Icon size={13} color="var(--mui-palette-primary-main, #6366f1)" />
                                        <Typography variant="body2" fontWeight={700}>
                                          {meta?.label ?? g.vehicleType}
                                        </Typography>
                                      </Stack>
                                      <StatusChip tone="primary"
                                        label={
                                          <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                                            <Hash size={10} />
                                            <span>{g.count}</span>
                                          </Stack>
                                        }
                                      />
                                    </Stack>
                                    <Stack direction="row" alignItems="center" spacing={0.25}
                                      sx={{ mt: 0.75, color: 'text.secondary' }}
                                    >
                                      <IndianRupee size={11} />
                                      <Typography variant="caption">{groupPrice(g)}</Typography>
                                    </Stack>
                                  </Box>
                                </Grid>
                              );
                            })}
                          </Grid>
                        </Box>
                      )}

                      {Array.isArray(lead.photos) && lead.photos.length > 0 && (
                        <Box>
                          <SectionLabel>Photos ({lead.photos.length})</SectionLabel>
                          <Box sx={{
                            mt: 0.75, display: 'grid', gap: 1,
                            gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(5, 1fr)' },
                          }}>
                            {lead.photos.map((p) => (
                              <Box key={p.url} component="a" href={p.url} target="_blank" rel="noopener noreferrer"
                                sx={{
                                  display: 'block', overflow: 'hidden', borderRadius: 1.5,
                                  border: '1px solid', borderColor: 'divider',
                                  bgcolor: 'background.paper',
                                  '&:hover img': { transform: 'scale(1.05)' },
                                }}
                              >
                                <Box component="img" src={p.url} alt="Space" loading="lazy"
                                  sx={{
                                    height: 96, width: '100%', objectFit: 'cover',
                                    transition: 'transform 200ms',
                                  }}
                                />
                              </Box>
                            ))}
                          </Box>
                        </Box>
                      )}

                      {lead.notes && (
                        <Box>
                          <SectionLabel>Your notes</SectionLabel>
                          <Box sx={{
                            mt: 0.75, borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                            bgcolor: 'background.paper', p: 1.5,
                          }}>
                            <Typography variant="body2" color="text.primary" component="span">
                              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', mr: 0.5, color: 'text.disabled', verticalAlign: 'middle' }}>
                                <FileText size={13} />
                              </Box>
                              {lead.notes}
                            </Typography>
                          </Box>
                        </Box>
                      )}
                    </Stack>
                  </Box>
                )}
              </DsCard>
            );
          })}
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
