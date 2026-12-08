import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Users } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton,
  StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { statusCls, fmtDateTime } from '@/lib/qrCallingFormat';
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

const Field = ({ label, value }: { label: string; value: string }) => (
  <Box>
    <Typography variant="caption" color="text.disabled" display="block">{label}</Typography>
    <Typography variant="body2" fontWeight={600}>{value}</Typography>
  </Box>
);

const QrVehicleDetailPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data, isLoading } = useQuery<{ vehicle: VehicleDetail }>({
    queryKey: ['admin-qr-vehicle', id],
    queryFn: async () => (await api.get(`/admin/qr/vehicles/${id}`)).data,
  });
  const v = data?.vehicle;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-qr-vehicle', id] });
    qc.invalidateQueries({ queryKey: ['admin-qr-vehicles'] });
  };

  const validityLabel = (validUntil: string | null, custom?: boolean) =>
    validUntil
      ? `${new Date(validUntil).getTime() < Date.now() ? 'Expired' : 'Valid until'} ${new Date(validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}${custom ? ' (custom date)' : ' (10-year default)'}`
      : '10 years from registration';

  const callColumns: readonly ColumnDef<any>[] = [
    { key: 'caller', header: 'Caller',
      render: (c) => <MaskedPhone masked={c.callerMasked} callId={c.id} /> },
    { key: 'status', header: 'Status',
      render: (c) => (
        <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(c.status))}>
          {c.status}
        </Box>
      ),
    },
    { key: 'when', header: 'When',
      render: (c) => <Typography variant="caption" color="text.disabled">{fmtDateTime(c.initiatedAt)}</Typography> },
    { key: 'duration', header: 'Duration',
      render: (c) => <Typography variant="body2">{c.durationSec != null ? `${c.durationSec}s` : '-'}</Typography> },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/qr-calling')}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back to QR Calling
      </DsButton>

      {isLoading || !v ? (
        <Typography variant="body2" color="text.secondary">Loading...</Typography>
      ) : (
        <>
          <Stack
            direction="row" alignItems="center" justifyContent="space-between"
            spacing={2} flexWrap="wrap" sx={{ mb: 3 }}
          >
            <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
              <Box sx={{
                border: '2px solid', borderColor: 'text.primary',
                bgcolor: 'background.paper', px: 1.5, py: 1, borderRadius: 1.5,
                fontFamily: 'monospace', fontSize: '1.125rem', fontWeight: 700,
                letterSpacing: '0.08em',
              }}>
                {v.plateNumber}
              </Box>
              <Box component="span" className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', statusCls(v.status))}>
                {v.status}
              </Box>
              <VehicleTypeBadge type={v.vehicleType} />
            </Stack>
            <Stack direction="row" spacing={1}>
              <DsButton
                variant="outline" tone="neutral" size="small"
                startIcon={<Pencil size={14} />}
                onClick={() => setEditing(true)}
              >
                Edit details
              </DsButton>
              <VehicleActionsMenu
                vehicle={{ id: v.id, status: v.status, contactPhone: v.contactPhone, validUntil: v.validUntil, validityCustom: v.validityCustom }}
                onChanged={refresh}
              />
            </Stack>
          </Stack>

          <Box sx={{ maxWidth: 960 }}>
            <DsCard sx={{ mb: 2.5 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}><Field label="Owner account" value={`${v.owner.fullName} · ${v.owner.email}`} /></Grid>
                <Grid item xs={12} sm={6}><Field label="Contact number" value={v.contactPhone} /></Grid>
                <Grid item xs={12} sm={6}><Field label="Owner phone" value={v.owner.phone ?? '-'} /></Grid>
                <Grid item xs={12} sm={6}><Field label="Location" value={[v.city, v.state].filter(Boolean).join(', ') || '-'} /></Grid>
                <Grid item xs={12} sm={6}><Field label="Owner name (ICE)" value={v.ownerName ?? '-'} /></Grid>
                <Grid item xs={12} sm={6}>
                  <Field label="Silent hours"
                    value={v.silentFrom || v.silentTo ? `${v.silentFrom ?? '-'} → ${v.silentTo ?? '-'}` : '-'} />
                </Grid>
                <Grid item xs={12} sm={6}><Field label="Emergency card" value={v.emergencyPublic ? 'On' : 'Off'} /></Grid>
                <Grid item xs={12} sm={6}><Field label="QR validity" value={validityLabel(v.validUntil, v.validityCustom)} /></Grid>
                <Grid item xs={12} sm={6}><Field label="Linked QR sticker" value={v.linkedSticker ? v.linkedSticker.token : 'Not linked yet'} /></Grid>
                <Grid item xs={12} sm={6}><Field label="QR batch" value={v.linkedSticker?.batch?.label ?? '-'} /></Grid>
              </Grid>
            </DsCard>

            {(v.emergencyPublic || v.bloodGroup || v.medicalNotes || v.emergencyContacts.length > 0) && (
              <DsCard
                sx={{ mb: 2.5 }}
                title={
                  <Typography variant="caption" fontWeight={700} color="text.disabled"
                    sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
                  >
                    Emergency details {v.emergencyPublic ? '(card public)' : '(card off, admin view)'}
                  </Typography>
                }
              >
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}><Field label="Blood group" value={v.bloodGroup ?? '-'} /></Grid>
                  <Grid item xs={12} sm={6}><Field label="Medical notes" value={v.medicalNotes ?? '-'} /></Grid>
                </Grid>
                {v.emergencyContacts.length > 0 && (
                  <Stack spacing={0.75} sx={{ mt: 1.5 }}>
                    {v.emergencyContacts.map((c) => (
                      <Stack key={c.id} direction="row" alignItems="center" spacing={1}>
                        <Users size={14} color="var(--mui-palette-text-disabled, #94a3b8)" />
                        <Typography variant="body2">
                          {c.name}{c.relation ? ` (${c.relation})` : ''}, {c.phone}
                          {!c.showPublic && (
                            <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 0.5 }}>
                              (hidden)
                            </Typography>
                          )}
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                )}
              </DsCard>
            )}

            <DsCard sx={{ mb: 2.5 }}>
              <VehicleChangeHistory vehicleId={v.id} />
            </DsCard>

            <DsCard
              disableContentPadding
              title={
                <Typography variant="caption" fontWeight={700} color="text.disabled"
                  sx={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}
                >
                  Recent calls
                </Typography>
              }
            >
              {v.calls.length === 0 ? (
                <Box sx={{ p: 2 }}>
                  <Typography variant="caption" color="text.disabled">No calls yet.</Typography>
                </Box>
              ) : (
                <DataTable
                  rows={v.calls.slice(0, 10)}
                  rowKey={(c) => c.id}
                  columns={callColumns}
                  flush
                />
              )}
            </DsCard>
          </Box>
        </>
      )}
      {editing && v && <QrVehicleEditDrawer vehicleId={v.id} onClose={() => setEditing(false)} onSaved={refresh} />}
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
