import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Bike, Car, Clock, History, Mail,
  MapPin, Pencil, Phone, PhoneCall, QrCode,
  ShieldCheck, Truck, Users,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton, StatCard,
  StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { statusTone, statusLabel, fmtDateTime } from '@/lib/qrCallingFormat';
import { MaskedPhone } from '@/components/MaskedPhone';
import { VehicleTypeBadge } from '@/components/QrFilters';
import { QrVehicleEditDrawer } from '@/components/QrVehicleEditDrawer';
import { VehicleActionsMenu } from '@/components/VehicleActionsMenu';
import { VehicleChangeHistory } from '@/components/VehicleChangeHistory';

interface VehicleOwner { id: string; fullName: string; email: string; phone: string | null }

interface VehicleDetail {
  id: string; plateNumber: string; vehicleType: 'CAR' | 'BIKE'; city: string | null; state: string | null;
  contactPhone: string; contactVerified: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'TRANSFERRED' | 'DELETED';
  isActive: boolean; silentFrom: string | null; silentTo: string | null;
  emergencyPublic: boolean; ownerName: string | null;
  bloodGroup: string | null; medicalNotes: string | null;
  validUntil: string | null; validityCustom?: boolean;
  owner: VehicleOwner;
  linkedSticker: { token: string; url: string; claimedAt: string | null; batch: { id: string; label: string } | null } | null;
  emergencyContacts: { id: string; name: string; relation: string | null; phone: string; showPublic: boolean }[];
  calls: { id: string; status: string; provider: string; initiatedAt: string; answeredAt: string | null; endedAt: string | null; durationSec: number | null; callerMasked: string }[];
  createdAt: string; updatedAt: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const VT_ICONS: Record<string, typeof Car> = { CAR: Car, BIKE: Bike, FOUR_WHEELER: Car, TWO_WHEELER: Bike, HEAVY: Truck };

// ── DetailRow ─────────────────────────────────────────────────────────────────
const DetailRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value?: React.ReactNode }) => {
  if (value == null || value === '' || value === '-') return null;
  return (
    <Stack direction="row" alignItems="flex-start" spacing={1.5}
      sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}
    >
      <Stack direction="row" alignItems="center" spacing={0.75}
        sx={{ width: 148, flexShrink: 0, color: 'text.disabled', pt: 0.1 }}
      >
        {icon}
        <Typography variant="caption">{label}</Typography>
      </Stack>
      <Typography variant="body2" color="text.primary" sx={{ minWidth: 0, flex: 1 }}>{value}</Typography>
    </Stack>
  );
};

// ── Main ──────────────────────────────────────────────────────────────────────
const QrVehicleDetailPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [callsPage, setCallsPage] = useState(0);
  const [callsPageSize, setCallsPageSize] = useState(15);

  const { data, isLoading } = useQuery<{ vehicle: VehicleDetail }>({
    queryKey: ['admin-qr-vehicle', id],
    queryFn: async () => (await api.get(`/admin/qr/vehicles/${id}`)).data,
  });
  const v = data?.vehicle;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-qr-vehicle', id] });
    qc.invalidateQueries({ queryKey: ['admin-qr-vehicles'] });
  };

  const validityExpired = v?.validUntil ? new Date(v.validUntil).getTime() < Date.now() : false;
  const validityText = v?.validUntil
    ? `${validityExpired ? 'Expired' : 'Valid until'} ${fmtDate(v.validUntil)}${v.validityCustom ? ' (custom)' : ''}`
    : '10 years from registration';

  const hasIce = v ? !!(v.bloodGroup || v.medicalNotes || v.emergencyContacts.length) : false;
  const completedCalls = v?.calls.filter((c) => c.status === 'COMPLETED' || c.status === 'BRIDGED').length ?? 0;

  const allCalls = v?.calls ?? [];
  const callSlice = allCalls.slice(callsPage * callsPageSize, (callsPage + 1) * callsPageSize);

  const callColumns: readonly ColumnDef<any>[] = [
    { key: 'caller', header: 'Caller',
      render: (c) => <MaskedPhone masked={c.callerMasked} callId={c.id} /> },
    { key: 'status', header: 'Status',
      render: (c) => <StatusChip tone={statusTone(c.status)} label={statusLabel(c.status)} /> },
    { key: 'when', header: 'When',
      render: (c) => <Typography variant="caption" color="text.disabled" sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(c.initiatedAt)}</Typography> },
    { key: 'duration', header: 'Duration',
      render: (c) => <Typography variant="body2">{c.durationSec != null ? `${c.durationSec}s` : '-'}</Typography> },
  ];

  return (
    <Box sx={{ p: 3 }}>
      {/* Back */}
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/qr-calling')}
        sx={{ mb: 2, ml: -1 }}
      >
        QR Calling
      </DsButton>

      {isLoading || !v ? (
        <Box sx={{ py: 4, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">Loading vehicle...</Typography>
        </Box>
      ) : (
        <>
          {/* Header card */}
          <DsCard sx={{ mb: 2.5 }}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" flexWrap="wrap" spacing={2}>
              <Stack direction="row" alignItems="center" spacing={2} flexWrap="wrap">
                {/* Plate badge */}
                <Box sx={{
                  border: '2px solid', borderColor: 'text.primary',
                  bgcolor: 'background.paper', px: 2, py: 1, borderRadius: 1.5,
                  fontFamily: 'monospace', fontSize: '1.25rem', fontWeight: 800,
                  letterSpacing: '0.1em', flexShrink: 0,
                }}>
                  {v.plateNumber}
                </Box>

                <Box>
                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" sx={{ mb: 0.5 }}>
                    <StatusChip tone={statusTone(v.status)} label={statusLabel(v.status)} />
                    <VehicleTypeBadge type={v.vehicleType} />
                    {v.emergencyPublic && (
                      <StatusChip tone="danger" label={
                        <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                          <ShieldCheck size={10} />ICE card on
                        </Stack>
                      } />
                    )}
                    {validityExpired && (
                      <StatusChip tone="danger" label="QR expired" />
                    )}
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
                    <Typography variant="body2" fontWeight={600}>{v.owner.fullName}</Typography>
                    <Typography variant="caption" color="text.secondary">{v.owner.email}</Typography>
                    {(v.city || v.state) && (
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <MapPin size={12} color="var(--mui-palette-text-disabled, #94a3b8)" />
                        <Typography variant="caption" color="text.secondary">
                          {[v.city, v.state].filter(Boolean).join(', ')}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Box>
              </Stack>

              <Stack direction="row" spacing={1}>
                <DsButton variant="outline" tone="neutral" size="small"
                  startIcon={<Pencil size={14} />}
                  onClick={() => setEditing(true)}
                >
                  Edit
                </DsButton>
                <VehicleActionsMenu
                  vehicle={{ id: v.id, status: v.status, contactPhone: v.contactPhone, validUntil: v.validUntil, validityCustom: v.validityCustom }}
                  onChanged={refresh}
                />
              </Stack>
            </Stack>
          </DsCard>

          {/* Stat row */}
          <Grid container spacing={2} sx={{ mb: 2.5 }}>
            <Grid item xs={6} sm={3}>
              <StatCard
                label="Total calls" value={v.calls.length}
                icon={<PhoneCall size={16} />} iconTone="primary"
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard
                label="Connected" value={completedCalls}
                icon={<PhoneCall size={16} />} iconTone="secondary"
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard
                label="ICE contacts" value={v.emergencyContacts.length}
                icon={<Users size={16} />} iconTone={hasIce ? 'warning' : 'neutral'}
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard
                label="Registered" value={fmtDate(v.createdAt)}
                icon={<QrCode size={16} />} iconTone="neutral"
              />
            </Grid>
          </Grid>

          {/* Two-col info */}
          <Grid container spacing={2} sx={{ mb: 2.5 }} alignItems="stretch">
            <Grid item xs={12} lg={6} sx={{ display: 'flex', flexDirection: 'column' }}>
              <DsCard title="Vehicle Details" sx={{ flex: 1 }}>
                <Stack sx={{ mt: -0.5 }}>
                  <DetailRow icon={<Phone size={13} />} label="Contact number" value={
                    <Stack component="span" direction="row" alignItems="center" spacing={0.75}>
                      {v.contactPhone}
                      {v.contactVerified && (
                        <StatusChip tone="success" label={
                          <Stack component="span" direction="row" alignItems="center" spacing={0.25}>
                            <ShieldCheck size={10} />Verified
                          </Stack>
                        } />
                      )}
                    </Stack>
                  } />
                  <DetailRow icon={<Phone size={13} />} label="Owner phone" value={v.owner.phone ?? undefined} />
                  <DetailRow icon={<Mail size={13} />} label="Owner email" value={v.owner.email} />
                  <DetailRow icon={<MapPin size={13} />} label="Location" value={[v.city, v.state].filter(Boolean).join(', ') || undefined} />
                  <DetailRow icon={<Users size={13} />} label="Owner name (ICE)" value={v.ownerName ?? undefined} />
                  <DetailRow icon={<Clock size={13} />} label="Silent hours" value={
                    v.silentFrom || v.silentTo
                      ? `${v.silentFrom ?? '-'} → ${v.silentTo ?? '-'}`
                      : undefined
                  } />
                </Stack>
              </DsCard>
            </Grid>

            <Grid item xs={12} lg={6} sx={{ display: 'flex', flexDirection: 'column' }}>
              <DsCard title="QR Sticker & Validity" sx={{ flex: 1 }}>
                <Stack sx={{ mt: -0.5 }}>
                  <DetailRow icon={<QrCode size={13} />} label="QR token" value={
                    v.linkedSticker ? (
                      <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
                        {v.linkedSticker.token}
                      </Typography>
                    ) : (
                      <Typography variant="body2" color="text.disabled">Not linked yet</Typography>
                    )
                  } />
                  <DetailRow icon={<QrCode size={13} />} label="Batch" value={v.linkedSticker?.batch?.label ?? undefined} />
                  <DetailRow icon={<QrCode size={13} />} label="Claimed on" value={v.linkedSticker?.claimedAt ? fmtDate(v.linkedSticker.claimedAt) : undefined} />
                  <Stack direction="row" alignItems="flex-start" spacing={1.5}
                    sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}
                  >
                    <Stack direction="row" alignItems="center" spacing={0.75}
                      sx={{ width: 148, flexShrink: 0, color: 'text.disabled', pt: 0.1 }}
                    >
                      <QrCode size={13} />
                      <Typography variant="caption">QR validity</Typography>
                    </Stack>
                    <Box>
                      <Typography variant="body2"
                        sx={{ color: validityExpired ? 'error.main' : v.validityCustom ? 'warning.main' : 'text.primary', fontWeight: 600 }}
                      >
                        {validityText}
                      </Typography>
                    </Box>
                  </Stack>
                </Stack>
              </DsCard>
            </Grid>
          </Grid>

          {/* Emergency / ICE card */}
          {(v.emergencyPublic || hasIce) && (
            <DsCard
              sx={{ mb: 2.5, borderLeft: '3px solid', borderLeftColor: 'error.main' }}
              title={
                <Stack direction="row" alignItems="center" spacing={1}>
                  <ShieldCheck size={16} color="var(--mui-palette-error-main, #be123c)" />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Emergency (ICE) Details
                  </Typography>
                  <StatusChip
                    tone={v.emergencyPublic ? 'danger' : 'neutral'}
                    label={v.emergencyPublic ? 'Card public' : 'Admin view only'}
                  />
                </Stack>
              }
            >
              <Grid container spacing={2} sx={{ mb: v.emergencyContacts.length > 0 ? 2 : 0 }}>
                {v.bloodGroup && (
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.disabled" display="block">Blood group</Typography>
                    <Typography variant="body2" fontWeight={700}>{v.bloodGroup}</Typography>
                  </Grid>
                )}
                {v.medicalNotes && (
                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.disabled" display="block">Medical notes</Typography>
                    <Typography variant="body2">{v.medicalNotes}</Typography>
                  </Grid>
                )}
              </Grid>

              {v.emergencyContacts.length > 0 && (
                <>
                  <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
                    Emergency contacts ({v.emergencyContacts.length})
                  </Typography>
                  <Stack spacing={0.75}>
                    {v.emergencyContacts.map((c) => (
                      <Stack key={c.id} direction="row" alignItems="center" spacing={1.5}
                        sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, px: 1.5, py: 1 }}
                      >
                        <Users size={14} color="var(--mui-palette-text-disabled, #94a3b8)" />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={600}>
                            {c.name}{c.relation ? ` · ${c.relation}` : ''}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                            {c.phone}
                          </Typography>
                        </Box>
                        {!c.showPublic && (
                          <StatusChip tone="neutral" label="Hidden" />
                        )}
                      </Stack>
                    ))}
                  </Stack>
                </>
              )}
            </DsCard>
          )}

          {/* Change history */}
          <DsCard title="Change History" sx={{ mb: 2.5 }}>
            <VehicleChangeHistory vehicleId={v.id} />
          </DsCard>

          {/* Call log */}
          <DsCard
            disableContentPadding
            title={
              <Typography variant="subtitle2" fontWeight={700}>
                Call Log
                <Typography component="span" color="text.disabled" sx={{ ml: 1 }}>({v.calls.length})</Typography>
              </Typography>
            }
          >
            {v.calls.length === 0 ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <PhoneCall size={28} color="var(--mui-palette-text-disabled, #94a3b8)" />
                <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
                  No calls yet
                </Typography>
              </Box>
            ) : (
              <>
                <DataTable
                  rows={callSlice} rowKey={(c) => c.id} columns={callColumns} flush
                  pagination={{
                    page: callsPage, pageSize: callsPageSize, total: allCalls.length,
                    onPageChange: setCallsPage,
                    onPageSizeChange: (s) => { setCallsPageSize(s); setCallsPage(0); },
                  }}
                />
              </>
            )}
          </DsCard>
        </>
      )}

      {editing && v && (
        <QrVehicleEditDrawer vehicleId={v.id} onClose={() => setEditing(false)} onSaved={refresh} />
      )}
    </Box>
  );
};

export const QrVehicleDetailPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <QrVehicleDetailPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
