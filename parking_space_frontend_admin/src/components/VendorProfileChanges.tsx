import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  Card as DsCard, Button as DsButton, StatusChip, TextField, FormRow,
  Stack, Box, Typography,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { ChangeTable, diffObjects } from '@/components/ChangeTable';

/**
 * Current-vs-requested diff for a vendor's pending profile edits, plus inline
 * Approve / Reject Changes actions. Profile edits accumulate as a LIST of
 * requests (each a full field snapshot), so a vendor can submit several
 * modifications before an admin acts.
 * Calls onDone(message) so the parent can refetch and surface a success banner.
 */
const VENDOR_LABELS: Record<string, string> = {
  fullName:     'Owner Name',
  phone:        'Owner Phone',
  email:        'Owner Email',
  businessName: 'Business Name',
  contactPhone: 'Contact Phone',
  address:      'Address',
  gstNumber:    'GST Number',
  panNumber:    'PAN Number',
  payoutUpiId:  'Payout UPI',
  aadharNumber: 'Aadhaar Number',
  aadharDocUrl: 'Aadhaar Document',
};

type EditRequest = { data: Record<string, unknown>; submittedAt: string };

const parseRequests = (pendingData: unknown): EditRequest[] => {
  if (!pendingData || typeof pendingData !== 'string') return [];
  try {
    const parsed = JSON.parse(pendingData);
    if (Array.isArray(parsed)) return parsed.filter((e) => e && typeof e === 'object' && e.data);
    if (parsed && typeof parsed === 'object') return [{ data: parsed, submittedAt: '' }];
  } catch { /* ignore */ }
  return [];
};

const fmt = (key: string, value: unknown) => {
  if (key !== 'aadharDocUrl') return undefined;
  const url = String(value ?? '').trim();
  if (!url) return '-';
  return (
    <Typography
      component="a" href={url} target="_blank" rel="noreferrer"
      variant="body2" color="primary.main"
      sx={{ textDecoration: 'underline', '&:hover': { color: 'primary.dark' } }}
    >
      View document
    </Typography>
  );
};

export const VendorProfileChanges = ({ vendor, onDone }: { vendor: any; onDone: (message: string) => void }) => {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const approve = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendor.id}/approve-profile`),
    onSuccess: () => onDone('Profile changes approved and applied to the vendor.'),
  });
  const reject = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendor.id}/reject-profile`, { note: note || undefined }),
    onSuccess: () => onDone('Profile changes rejected, the vendor keeps their current details.'),
  });

  const requests = parseRequests(vendor?.pendingProfileData);
  if (requests.length === 0) return null;

  const current = (k: string) => {
    if (k === 'fullName') return vendor.user?.fullName;
    if (k === 'phone') return vendor.user?.phone;
    if (k === 'email') return vendor.user?.email;
    return vendor[k];
  };
  const live: Record<string, unknown> = Object.fromEntries(
    Object.keys(VENDOR_LABELS).map((k) => [k, current(k)]),
  );
  const multiple = requests.length > 1;

  return (
    <DsCard sx={{ mb: 2.5, overflow: 'hidden' }} disableContentPadding>
      {/* Summary banner */}
      <Stack
        direction="row" flexWrap="wrap" alignItems="center" spacing={1}
        sx={{
          borderBottom: '1px solid', borderColor: 'warning.light',
          bgcolor: 'rgba(245,158,11,0.08)',
          px: 2, py: 1.25,
        }}
      >
        <Box sx={{
          borderRadius: 999,
          bgcolor: 'warning.main', color: '#fff',
          px: 1, py: 0.25, fontSize: '0.75rem', fontWeight: 700,
        }}>
          {requests.length} Pending Change{requests.length === 1 ? '' : 's'}
        </Box>
        <Typography variant="caption" color="warning.dark">
          Requested by <Box component="span" sx={{ fontWeight: 600 }}>
            {vendor.businessName ?? vendor.user?.fullName ?? 'this vendor'}
          </Box>
        </Typography>
        <Box sx={{ ml: 'auto' }}>
          <StatusChip tone="warning" label="Awaiting review" />
        </Box>
      </Stack>

      {requests.map((req, i) => {
        const prev = i === 0 ? live : requests[i - 1].data;
        const rows = diffObjects(prev, req.data, VENDOR_LABELS);
        return (
          <ChangeTable
            key={i}
            rows={rows}
            title={multiple ? `Change request #${i + 1}` : 'Requested profile changes, review before approving'}
            submittedAt={req.submittedAt || vendor.updatedAt}
            formatValue={fmt}
          />
        );
      })}

      <Box sx={{ borderTop: '1px solid', borderColor: 'divider', p: 2 }}>
        {rejecting ? (
          <Stack spacing={1.5}>
            <FormRow label="Reason for rejecting these changes (optional, shown to the vendor)">
              <TextField
                fullWidth multiline rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. GST number invalid, name mismatch..."
              />
            </FormRow>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <DsButton
                tone="danger"
                size="small"
                loading={reject.isPending}
                onClick={() => reject.mutate()}
              >
                Confirm Reject All
              </DsButton>
              <DsButton
                variant="text"
                tone="neutral"
                size="small"
                onClick={() => { setRejecting(false); setNote(''); }}
              >
                Cancel
              </DsButton>
            </Stack>
          </Stack>
        ) : (
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <DsButton
              size="small"
              startIcon={<CheckCircle2 size={14} />}
              loading={approve.isPending}
              onClick={() => approve.mutate()}
            >
              Approve All Changes
            </DsButton>
            <DsButton
              variant="outline"
              tone="danger"
              size="small"
              startIcon={<XCircle size={14} />}
              onClick={() => setRejecting(true)}
            >
              Reject All
            </DsButton>
          </Stack>
        )}
      </Box>
    </DsCard>
  );
};
