import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck, CheckCircle2, XCircle, Upload, ExternalLink,
  Hash, FileText, Pencil, Save,
} from 'lucide-react';
import {
  Button as DsButton, StatusChip,
  Modal, FormRow, TextField,
  Stack, Box, Typography,
} from '@ps/ui/mui';
import { api } from '@/lib/api';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

type KycStatus = {
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  label: string;
  caption: string;
};

const computeKycStatus = (vendor: any): KycStatus & {
  hasDoc: boolean; hasNumber: boolean; verified: boolean;
} => {
  const kyc       = vendor.kyc ?? null;
  const hasDoc    = Boolean(kyc?.aadharDocUrl);
  const hasNumber = Boolean((kyc?.aadharNumber ?? '').trim());
  const verified  = kyc?.status === 'VERIFIED';
  const status: KycStatus =
    verified && hasNumber ? { tone: 'success', label: 'KYC Verified',         caption: `Verified on ${fmtDate(kyc?.verifiedAt)}` } :
    hasDoc && hasNumber   ? { tone: 'warning', label: 'Awaiting Verification', caption: 'Document uploaded, waiting for admin approval' } :
    hasDoc || hasNumber   ? { tone: 'warning', label: 'Partially Submitted',   caption: hasDoc ? 'Document uploaded, Aadhar number missing' : 'Aadhar number captured, document missing' } :
    kyc?.status === 'REJECTED' ? { tone: 'danger',  label: 'KYC Rejected',    caption: kyc?.rejectionNote ?? 'Document was rejected by admin' } :
                            { tone: 'neutral', label: 'Not Submitted',         caption: 'No Aadhar number or document on file yet' };
  return { ...status, hasDoc, hasNumber, verified };
};

/**
 * Compact read-only KYC summary for a vendor, with an "Update" button that
 * opens a popup to edit the number and document without leaving the page.
 * Used inside the Vendor card on Vendor Details and Space Details so the
 * admin never has to context-switch to fix KYC.
 */
export const KycSection = ({
  vendor,
  invalidateKeys,
}: {
  vendor: any;
  invalidateKeys?: readonly unknown[][];
}) => {
  const [editing, setEditing] = useState(false);
  const { tone, label, hasDoc, hasNumber, verified } = computeKycStatus(vendor);

  return (
    <Box sx={{ mt: 1, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} sx={{ mb: 1.25 }}>
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <ShieldCheck size={14} color="var(--mui-palette-primary-main, #6366f1)" />
          <Typography variant="caption" fontWeight={700}
            sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem', color: 'text.secondary' }}
          >
            KYC
          </Typography>
        </Stack>
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <StatusChip tone={tone} label={label} />
          <DsButton
            size="small" variant="text" tone="primary"
            startIcon={<Pencil size={12} />}
            onClick={() => setEditing(true)}
          >
            {hasDoc || hasNumber ? 'Update' : 'Add'}
          </DsButton>
        </Stack>
      </Stack>

      <Stack spacing={1}>
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Box sx={{ color: 'text.disabled', display: 'flex' }}><Hash size={14} /></Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="caption" color="text.disabled" display="block"
              sx={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}
            >
              Aadhar Number
            </Typography>
            <Typography variant="body2" fontWeight={500}
              sx={{ fontFamily: hasNumber ? 'monospace' : undefined, color: hasNumber ? 'text.primary' : 'text.disabled' }}
            >
              {hasNumber ? vendor.kyc?.aadharNumber : 'Not provided'}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Box sx={{ color: 'text.disabled', display: 'flex' }}><FileText size={14} /></Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="caption" color="text.disabled" display="block"
              sx={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}
            >
              Aadhar Document
            </Typography>
            {hasDoc ? (
              <Box component="a" href={vendor.kyc?.aadharDocUrl} target="_blank" rel="noreferrer"
                sx={{
                  display: 'inline-flex', alignItems: 'center', gap: 0.5,
                  color: 'primary.main', textDecoration: 'none', fontWeight: 600, fontSize: '0.875rem',
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                <ExternalLink size={12} /> View document
              </Box>
            ) : (
              <Typography variant="body2" color="text.disabled">Not uploaded</Typography>
            )}
          </Box>
        </Stack>
      </Stack>

      {/* Verification controls — only relevant once a doc is on file and not yet verified. */}
      {hasDoc && !verified && (
        <KycVerifyActions vendor={vendor} invalidateKeys={invalidateKeys} />
      )}

      {editing && (
        <KycEditModal
          vendor={vendor}
          invalidateKeys={invalidateKeys}
          onClose={() => setEditing(false)}
        />
      )}
    </Box>
  );
};

/** Approve / Reject buttons shown below the summary when a doc is pending review. */
const KycVerifyActions = ({
  vendor,
  invalidateKeys,
}: {
  vendor: any;
  invalidateKeys?: readonly unknown[][];
}) => {
  const qc = useQueryClient();
  const invalidate = () => {
    for (const key of invalidateKeys ?? []) qc.invalidateQueries({ queryKey: key });
  };

  const approve = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendor.id}/aadhaar/approve`),
    onSuccess: invalidate,
  });
  const reject = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendor.id}/aadhaar/reject`),
    onSuccess: invalidate,
  });

  return (
    <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
      <DsButton size="small" tone="primary"
        startIcon={<CheckCircle2 size={12} />}
        onClick={() => approve.mutate()}
        disabled={approve.isPending || reject.isPending}
      >
        {approve.isPending ? 'Approving...' : 'Approve'}
      </DsButton>
      <DsButton size="small" variant="outline" tone="danger"
        startIcon={<XCircle size={12} />}
        onClick={() => reject.mutate()}
        disabled={approve.isPending || reject.isPending}
      >
        Reject
      </DsButton>
    </Stack>
  );
};

/**
 * Popup with Aadhar number + document upload + Save / Cancel. Saves both in
 * one click: PATCHes the number and (if a new file was picked) uploads +
 * PATCHes the doc URL. The caller's query keys are invalidated so the
 * summary refreshes behind the modal when it closes.
 */
const KycEditModal = ({
  vendor,
  invalidateKeys,
  onClose,
}: {
  vendor: any;
  invalidateKeys?: readonly unknown[][];
  onClose: () => void;
}) => {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [numDraft, setNumDraft] = useState<string>(vendor.kyc?.aadharNumber ?? '');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [err, setErr] = useState('');

  const existingNum = (vendor.kyc?.aadharNumber ?? '').trim();
  const numDirty    = numDraft.trim() !== existingNum;
  const anyDirty    = numDirty || !!pickedFile;

  const save = useMutation({
    mutationFn: async () => {
      if (numDirty) {
        await api.patch(`/admin/vendors/${vendor.id}`, { aadharNumber: numDraft.trim() || null });
      }
      if (pickedFile) {
        const fd = new FormData();
        fd.append('file', pickedFile);
        const { data } = await api.post<{ url: string }>('/uploads/documents', fd);
        await api.patch(`/admin/vendors/${vendor.id}`, { aadharDocUrl: data.url });
      }
    },
    onSuccess: () => {
      for (const key of invalidateKeys ?? []) qc.invalidateQueries({ queryKey: key });
      onClose();
    },
    onError: (e: any) => setErr(e?.response?.data?.error?.message ?? 'Could not save. Please try again.'),
  });

  const hasDoc = Boolean(vendor.kyc?.aadharDocUrl);

  return (
    <Modal
      open
      onClose={onClose}
      title="Update KYC"
      maxWidth="sm"
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose} disabled={save.isPending}>
            Cancel
          </DsButton>
          <DsButton
            startIcon={<Save size={14} />}
            loading={save.isPending}
            disabled={!anyDirty}
            onClick={() => { setErr(''); save.mutate(); }}
          >
            Save
          </DsButton>
        </>
      }
    >
      <Stack spacing={2}>
        <FormRow label="Aadhar Number">
          <TextField
            fullWidth
            placeholder="12-digit Aadhar number"
            value={numDraft}
            onChange={(e) => setNumDraft(e.target.value.replace(/\s/g, ''))}
            inputProps={{ maxLength: 20, style: { fontFamily: 'monospace', letterSpacing: '0.05em' } }}
          />
        </FormRow>

        <FormRow label="Aadhar Document">
          <Stack spacing={1}>
            {pickedFile ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <FileText size={14} />
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
                  {pickedFile.name}
                </Typography>
                <DsButton size="small" variant="text" tone="neutral" onClick={() => setPickedFile(null)}>
                  Remove
                </DsButton>
              </Stack>
            ) : hasDoc ? (
              <Box component="a" href={vendor.kyc?.aadharDocUrl} target="_blank" rel="noreferrer"
                sx={{
                  display: 'inline-flex', alignItems: 'center', gap: 0.5,
                  color: 'primary.main', textDecoration: 'none', fontWeight: 600, fontSize: '0.875rem',
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                <ExternalLink size={12} /> View current document
              </Box>
            ) : (
              <Typography variant="caption" color="text.disabled">No document uploaded yet.</Typography>
            )}

            <input ref={fileRef} type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPickedFile(f);
                e.target.value = '';
              }}
            />
            <DsButton size="small" variant="outline" tone="neutral"
              startIcon={<Upload size={12} />}
              onClick={() => fileRef.current?.click()}
              disabled={save.isPending}
            >
              {hasDoc || pickedFile ? 'Choose different file' : 'Upload document (image or PDF)'}
            </DsButton>

            {hasDoc && !pickedFile && (
              <Typography variant="caption" color="text.disabled">
                Picking a new file will replace the existing one and reset verification.
              </Typography>
            )}
          </Stack>
        </FormRow>

        {err && (
          <Typography variant="caption" color="error.main">{err}</Typography>
        )}
      </Stack>
    </Modal>
  );
};

