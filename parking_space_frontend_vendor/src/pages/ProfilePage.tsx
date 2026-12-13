import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink } from 'react-router-dom';
import {
  Building2, User, ShieldCheck, FileText, Mail, Phone,
  UploadCloud, CheckCircle2, AlertCircle, X, Edit2, Save, Plus,
  Calendar,
} from 'lucide-react';
import {
  ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, FormRow, TextField,
  Stack, Box, Typography, Grid, Skeleton, Divider, Avatar,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';

interface VendorProfile {
  id: string;
  businessName: string;
  contactPhone: string;
  address: string;
  aadharNumber?: string | null;
  aadharDocUrl?: string | null;
  aadharVerifiedAt?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'INACTIVE';
  createdAt?: string | null;
  approvedAt?: string | null;
  rejectionNote?: string | null;
  pendingProfileData?: string | null;
  user: {
    fullName: string;
    email: string;
    phone?: string | null;
    avatarUrl?: string | null;
  };
}

interface EditForm {
  fullName: string;
  phone: string;
  email: string;
  businessName: string;
  contactPhone: string;
  address: string;
  aadharNumber: string;
  aadharDocUrl: string;
}

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : null;

const parseProfileRequests = (pd?: string | null): Record<string, any>[] => {
  if (!pd) return [];
  try {
    const p = JSON.parse(pd);
    if (Array.isArray(p)) return p.map((r) => r?.data ?? r).filter(Boolean);
    if (p && typeof p === 'object') return [p];
  } catch { /* ignore */ }
  return [];
};
const mergeProfileRequests = (pd?: string | null): Record<string, string> =>
  parseProfileRequests(pd).reduce((acc, d) => ({ ...acc, ...d }), {} as Record<string, string>);

const STATUS_TONE: Record<VendorProfile['status'], 'success' | 'warning' | 'danger' | 'neutral'> = {
  APPROVED: 'success',
  PENDING: 'warning',
  REJECTED: 'danger',
  INACTIVE: 'neutral',
};

const InfoRow = ({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) => (
  value ? (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.25, sm: 2 }} sx={{ py: 0.5 }}>
      <Typography variant="caption" color="text.disabled" sx={{ width: 144, flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" fontWeight={500}
        sx={{ fontFamily: mono ? 'monospace' : undefined, wordBreak: 'break-word' }}>
        {value}
      </Typography>
    </Stack>
  ) : null
);

const SectionCard = ({
  icon: Icon, title, action, children,
}: {
  icon: React.ComponentType<any>;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <DsCard sx={{ mb: 2.5 }}>
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Box sx={{ color: 'primary.main', display: 'flex' }}><Icon size={16} /></Box>
        <Typography variant="subtitle2" fontWeight={700}>{title}</Typography>
      </Stack>
      {action}
    </Stack>
    <Divider sx={{ mb: 2 }} />
    <Stack spacing={1}>{children}</Stack>
  </DsCard>
);

const DocPicker = ({
  currentUrl, uploading, onUploading, onUploaded,
}: {
  currentUrl: string; uploading: boolean;
  onUploading?: (v: boolean) => void;
  onUploaded: (url: string) => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  const isPdf = currentUrl?.endsWith('.pdf');

  const handleFile = (file: File) => {
    onUploading?.(true);
    const fd = new FormData();
    fd.append('file', file);
    api.post<{ url: string }>('/uploads/documents', fd)
      .then((r) => onUploaded(r.data.url))
      .catch(() => { onUploading?.(false); });
  };

  return (
    <Box>
      {currentUrl ? (
        <Stack direction="row" alignItems="center" spacing={1.5}
          sx={{
            px: 1.5, py: 1.25, borderRadius: 2,
            border: 1, borderColor: 'success.light',
            bgcolor: 'success.lighter',
          }}
        >
          <Box sx={{ color: 'success.main', display: 'flex' }}>
            {isPdf ? <FileText size={16} /> : <CheckCircle2 size={16} />}
          </Box>
          <Typography component="a" href={currentUrl} target="_blank" rel="noreferrer"
            variant="caption"
            sx={{
              flex: 1, textDecoration: 'underline', color: 'success.dark',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}
          >
            View current document
          </Typography>
          <DsButton size="small" variant="text" tone="primary"
            onClick={() => ref.current?.click()} disabled={uploading}>
            Replace
          </DsButton>
        </Stack>
      ) : (
        <Box
          onClick={() => !uploading && ref.current?.click()}
          sx={{
            display: 'flex', alignItems: 'center', gap: 1.5,
            px: 1.5, py: 1.25, borderRadius: 2,
            border: '2px dashed', borderColor: 'divider',
            cursor: uploading ? 'not-allowed' : 'pointer',
            opacity: uploading ? 0.6 : 1,
            '&:hover': { borderColor: uploading ? 'divider' : 'primary.main' },
            transition: 'all 0.15s',
          }}
        >
          <Box sx={{ color: 'text.disabled', display: 'flex' }}><UploadCloud size={16} /></Box>
          <Typography variant="caption" color="text.secondary">
            {uploading ? 'Uploading…' : 'Upload Aadhar (image or PDF, max 10 MB)'}
          </Typography>
        </Box>
      )}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
    </Box>
  );
};

const KycDocPicker = ({
  url, uploading, onUploading, onUploaded, onClear,
}: {
  url: string; uploading: boolean;
  onUploading: (v: boolean) => void;
  onUploaded: (url: string) => void;
  onClear: () => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  const isPdf = url?.endsWith('.pdf');

  const handleFile = (file: File) => {
    onUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    api.post<{ url: string }>('/uploads/documents', fd)
      .then((r) => onUploaded(r.data.url))
      .catch(() => { onUploading(false); });
  };

  return (
    <Box>
      {url ? (
        <Box sx={{
          overflow: 'hidden', borderRadius: 2,
          border: 1, borderColor: 'success.light', bgcolor: 'success.lighter',
        }}>
          <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 1.5, py: 1.25 }}>
            <Box sx={{ color: 'success.main', display: 'flex' }}>
              {isPdf ? <FileText size={16} /> : <CheckCircle2 size={16} />}
            </Box>
            <Typography component="a" href={url} target="_blank" rel="noreferrer"
              variant="caption"
              sx={{
                flex: 1, textDecoration: 'underline', color: 'success.dark',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
            >
              View uploaded document
            </Typography>
            <DsButton size="small" variant="text" tone="danger" onClick={onClear}
              aria-label="Remove">
              <X size={14} />
            </DsButton>
          </Stack>
          <Box sx={{ borderTop: 1, borderColor: 'success.light', px: 1.5, py: 1 }}>
            <DsButton size="small" variant="text" tone="primary"
              startIcon={<UploadCloud size={13} />}
              onClick={() => ref.current?.click()} disabled={uploading}>
              {uploading ? 'Uploading…' : 'Replace with a new document'}
            </DsButton>
          </Box>
        </Box>
      ) : (
        <Box
          onClick={() => !uploading && ref.current?.click()}
          sx={{
            display: 'flex', alignItems: 'center', gap: 1.5,
            px: 1.5, py: 1.25, borderRadius: 2,
            border: '2px dashed', borderColor: 'divider',
            cursor: uploading ? 'not-allowed' : 'pointer',
            opacity: uploading ? 0.6 : 1,
            '&:hover': { borderColor: uploading ? 'divider' : 'primary.main' },
            transition: 'all 0.15s',
          }}
        >
          <Box sx={{ color: 'text.disabled', display: 'flex' }}><UploadCloud size={16} /></Box>
          <Typography variant="caption" color="text.secondary">
            {uploading ? 'Uploading…' : 'Upload Aadhar (image or PDF, max 10 MB)'}
          </Typography>
        </Box>
      )}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
    </Box>
  );
};

const InfoBanner = ({
  tone, icon, title, children, action,
}: {
  tone: 'info' | 'warning' | 'danger';
  icon?: React.ReactNode;
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) => {
  const palette = {
    info:    { bg: 'info.lighter',    border: 'info.light',    color: 'info.dark',    heading: 'info.dark' },
    warning: { bg: 'warning.lighter', border: 'warning.light', color: 'warning.dark', heading: 'warning.dark' },
    danger:  { bg: 'error.lighter',   border: 'error.light',   color: 'error.dark',   heading: 'error.dark' },
  }[tone];
  return (
    <Box sx={{
      mb: 2.5, px: 2, py: 1.5, borderRadius: 2,
      border: 1, borderColor: palette.border, bgcolor: palette.bg,
    }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        {icon && <Box sx={{ color: palette.color, display: 'flex' }}>{icon}</Box>}
        {title && (
          <Typography variant="body2" fontWeight={700} sx={{ flex: 1, color: palette.heading }}>
            {title}
          </Typography>
        )}
        {action}
      </Stack>
      {children && <Box sx={{ mt: 1, color: palette.color }}>{children}</Box>}
    </Box>
  );
};

const ProfilePageBody = () => {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<EditForm>({
    fullName: '', phone: '', email: '',
    businessName: '', contactPhone: '', address: '',
    aadharNumber: '', aadharDocUrl: '',
  });
  const [docUploading, setDocUploading] = useState(false);
  const [formErr, setFormErr] = useState('');

  const [kycOpen, setKycOpen] = useState(false);
  const [kycNumber, setKycNumber] = useState('');
  const [kycDocUrl, setKycDocUrl] = useState('');
  const [kycDocUploading, setKycDocUploading] = useState(false);
  const [kycErr, setKycErr] = useState('');

  const authUser = useAuth((s) => s.user);
  const { data: profile, isLoading, error: profileError } = useQuery<VendorProfile>({
    queryKey: ['vendor-me'],
    queryFn: async () => (await api.get('/vendor/me')).data,
    retry: false,
  });
  const noVendorRecord = Boolean(profileError && (profileError as any)?.response?.status === 404);

  const { data: leadsData, isLoading: leadsLoading } = useQuery<{ items: any[] }>({
    queryKey: ['vendor-my-leads-profile'],
    queryFn: async () => (await api.get('/vendor/my-leads')).data,
    enabled: noVendorRecord,
  });

  // User-level KYC (UserKyc table) — used by the lead-only fallback view so
  // applicants can see and update their Aadhaar before their vendor row exists.
  const { data: userKyc } = useQuery<{
    aadharNumber: string | null;
    aadharDocUrl: string | null;
    verifiedAt: string | null;
  } | null>({
    queryKey: ['user-kyc'],
    queryFn: async () => (await api.get('/vendor/me/kyc')).data,
    enabled: noVendorRecord,
  });

  const [leadKycOpen, setLeadKycOpen] = useState(false);
  const [leadKycNumber, setLeadKycNumber] = useState('');
  const [leadKycDocUrl, setLeadKycDocUrl] = useState('');
  const [leadKycDocUploading, setLeadKycDocUploading] = useState(false);
  const [leadKycErr, setLeadKycErr] = useState('');

  const updateLeadKyc = useMutation({
    mutationFn: () =>
      api.put('/vendor/me/kyc', {
        aadharNumber: leadKycNumber.trim() || undefined,
        aadharDocUrl: leadKycDocUrl.trim() || '',
      }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['user-kyc'] });
      setLeadKycOpen(false);
      setLeadKycErr('');
    },
    onError: (e: any) => setLeadKycErr(e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Failed to save. Please try again.'),
  });

  useEffect(() => {
    if (editing && profile) {
      const p = mergeProfileRequests(profile.pendingProfileData);
      setForm({
        fullName:     p.fullName     ?? profile.user.fullName  ?? '',
        phone:        p.phone        ?? profile.user.phone     ?? '',
        email:        p.email        ?? profile.user.email     ?? '',
        businessName: p.businessName ?? profile.businessName   ?? '',
        contactPhone: p.contactPhone ?? profile.contactPhone   ?? '',
        address:      p.address      ?? profile.address        ?? '',
        aadharNumber: p.aadharNumber ?? profile.aadharNumber   ?? '',
        aadharDocUrl: p.aadharDocUrl ?? profile.aadharDocUrl   ?? '',
      });
      setFormErr('');
    }
  }, [editing, profile]);

  const save = useMutation({
    mutationFn: (v: EditForm) =>
      api.put('/vendor/me', {
        fullName:     v.fullName.trim()     || undefined,
        phone:        v.phone.trim()        || undefined,
        email:        v.email.trim()        || undefined,
        businessName: v.businessName.trim() || undefined,
        contactPhone: v.contactPhone.trim() || undefined,
        address:      v.address.trim()      || undefined,
        aadharNumber: v.aadharNumber.trim() || undefined,
        aadharDocUrl: v.aadharDocUrl.trim() || undefined,
      }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-me'] });
      setEditing(false);
    },
    onError: (e: any) => setFormErr(e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Failed to save. Please try again.'),
  });

  const saveKyc = useMutation({
    mutationFn: () =>
      api.post('/vendor/me/aadhaar', {
        aadharNumber: kycNumber.trim() || undefined,
        aadharDocUrl: kycDocUrl.trim(),
      }).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-me'] });
      setKycOpen(false);
      setKycNumber('');
      setKycDocUrl('');
      setKycErr('');
    },
    onError: (e: any) => setKycErr(e?.response?.data?.error?.message ?? e?.response?.data?.message ?? 'Failed to save. Please try again.'),
  });

  const withdraw = useMutation({
    mutationFn: () => api.post('/vendor/me/profile-edits/withdraw').then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-me'] }),
  });

  const setField = (key: keyof EditForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const setPhoneField = (key: keyof EditForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value.replace(/\D/g, '').slice(0, 10) }));

  if (isLoading || (noVendorRecord && leadsLoading)) {
    return (
      <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
        <Skeleton variant="rectangular" width={192} height={32} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={160} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={160} />
      </Box>
    );
  }

  if (!profile && noVendorRecord) {
    const leads = leadsData?.items ?? [];
    const firstSubmission = leads.length
      ? new Date(leads.reduce((min, l) => new Date(l.createdAt) < new Date(min) ? l.createdAt : min, leads[0].createdAt))
      : null;

    const initials = (authUser?.fullName || authUser?.email || 'V')
      .split(/\s|@/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join('');

    return (
      <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1120, mx: 'auto' }}>
        <PageHeader
          title="My Account"
          subtitle="Your profile details and KYC in one place."
          actions={<StatusChip tone="warning" label="Lead" />}
        />

        <Grid container spacing={{ xs: 2, md: 2.5 }}>
          {/* ─── LEFT COLUMN ─────────────────────────────────────────── */}
          <Grid item xs={12} md={5}>
            {/* Identity hero */}
            <DsCard sx={{ mb: { xs: 2, md: 2.5 }, overflow: 'hidden', p: 0 }}>
              <Box sx={{
                position: 'relative', overflow: 'hidden',
                px: 3, py: 3,
                background: 'linear-gradient(135deg, #14b8a6 0%, #0d9488 55%, #0f766e 100%)',
                color: '#ffffff',
              }}>
                {/* decorative blobs */}
                <Box sx={{
                  position: 'absolute', top: -40, right: -40, width: 160, height: 160,
                  borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.08)', pointerEvents: 'none',
                }} />
                <Box sx={{
                  position: 'absolute', bottom: -60, left: -30, width: 140, height: 140,
                  borderRadius: '50%', bgcolor: 'rgba(255,255,255,0.05)', pointerEvents: 'none',
                }} />

                <Stack direction="row" alignItems="center" spacing={2} sx={{ position: 'relative' }}>
                  <Avatar sx={{
                    width: 64, height: 64, fontWeight: 800, fontSize: 22,
                    bgcolor: 'rgba(255,255,255,0.22)', color: '#ffffff',
                    border: '2px solid rgba(255,255,255,0.45)',
                    boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
                  }}>
                    {initials}
                  </Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography sx={{ color: '#ffffff', fontWeight: 700, fontSize: 19, lineHeight: 1.2 }}>
                      {authUser?.fullName || authUser?.email?.split('@')[0] || 'Vendor applicant'}
                    </Typography>
                    <Typography sx={{ color: 'rgba(255,255,255,0.88)', fontSize: 13, mt: 0.25, wordBreak: 'break-all' }}>
                      {authUser?.email ?? '-'}
                    </Typography>
                    <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap', gap: 0.75 }}>
                      <Box sx={{
                        px: 1, py: 0.375, borderRadius: 999,
                        bgcolor: 'rgba(255,255,255,0.20)', color: '#ffffff',
                        fontSize: 11, fontWeight: 700, letterSpacing: 0.3,
                        display: 'inline-flex', alignItems: 'center', gap: 0.5,
                      }}>
                        <Box sx={{ width: 6, height: 6, borderRadius: 999, bgcolor: '#fbbf24' }} />
                        Lead
                      </Box>
                      {firstSubmission && (
                        <Box sx={{
                          px: 1, py: 0.375, borderRadius: 999,
                          bgcolor: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.92)',
                          fontSize: 11, fontWeight: 600,
                          display: 'inline-flex', alignItems: 'center', gap: 0.5,
                        }}>
                          <Calendar size={10} /> Since {firstSubmission.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                        </Box>
                      )}
                    </Stack>
                  </Box>
                </Stack>
              </Box>

              {/* Compact identity grid */}
              <Box sx={{ p: 2.5 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <Box sx={{
                      width: 32, height: 32, borderRadius: 1, display: 'flex',
                      alignItems: 'center', justifyContent: 'center',
                      bgcolor: 'action.hover', color: 'text.secondary',
                    }}>
                      <User size={14} />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="caption" color="text.disabled">Full name</Typography>
                      <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                        {authUser?.fullName || '-'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <Box sx={{
                      width: 32, height: 32, borderRadius: 1, display: 'flex',
                      alignItems: 'center', justifyContent: 'center',
                      bgcolor: 'action.hover', color: 'text.secondary',
                    }}>
                      <Mail size={14} />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="caption" color="text.disabled">Email</Typography>
                      <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-all' }}>
                        {authUser?.email || '-'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <Box sx={{
                      width: 32, height: 32, borderRadius: 1, display: 'flex',
                      alignItems: 'center', justifyContent: 'center',
                      bgcolor: 'action.hover', color: 'text.secondary',
                    }}>
                      <Phone size={14} />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="caption" color="text.disabled">Phone</Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {authUser?.phone || <Box component="span" sx={{ color: 'text.disabled', fontWeight: 400 }}>Not added</Box>}
                      </Typography>
                    </Box>
                  </Stack>
                </Stack>
              </Box>
            </DsCard>

            {/* Info banner — compact, pinned to left column so right column stays dense */}
            <Box sx={{
              px: 2, py: 1.5, borderRadius: 2,
              border: 1, borderColor: 'info.light', bgcolor: 'info.lighter',
            }}>
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <Box sx={{ color: 'info.main', display: 'flex', mt: 0.25 }}><AlertCircle size={14} /></Box>
                <Typography variant="caption" color="info.dark">
                  Business profile and payout settings unlock automatically once any of your submissions is approved.
                </Typography>
              </Stack>
            </Box>
          </Grid>

          {/* ─── RIGHT COLUMN ────────────────────────────────────────── */}
          <Grid item xs={12} md={7}>
            <SectionCard icon={ShieldCheck} title="KYC Details"
          action={
            !leadKycOpen && (
              <DsButton
                size="small" variant="text" tone="primary"
                startIcon={userKyc?.aadharDocUrl ? <Edit2 size={13} /> : <Plus size={13} />}
                onClick={() => {
                  setLeadKycNumber(userKyc?.aadharNumber ?? '');
                  setLeadKycDocUrl(userKyc?.aadharDocUrl ?? '');
                  setLeadKycErr('');
                  setLeadKycOpen(true);
                }}
              >
                {userKyc?.aadharDocUrl ? 'Update' : 'Add KYC'}
              </DsButton>
            )
          }
        >
          {!leadKycOpen && userKyc?.aadharDocUrl && (
            <>
              {userKyc.aadharNumber && (
                <InfoRow label="Aadhar Number" value={userKyc.aadharNumber} mono />
              )}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} alignItems={{ sm: 'center' }} sx={{ py: 0.5 }}>
                <Typography variant="caption" color="text.disabled" sx={{ width: 144, flexShrink: 0 }}>
                  Aadhar Document
                </Typography>
                <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                  <Typography component="a" href={userKyc.aadharDocUrl} target="_blank" rel="noreferrer"
                    variant="body2" fontWeight={500}
                    sx={{ color: 'primary.main', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                  >
                    {userKyc.aadharDocUrl.endsWith('.pdf')
                      ? <><FileText size={13} /> View PDF</>
                      : <><CheckCircle2 size={13} /> View Image</>}
                  </Typography>
                  {userKyc.verifiedAt ? (
                    <StatusChip tone="success"
                      label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><CheckCircle2 size={10} /> Verified</Stack>} />
                  ) : (
                    <StatusChip tone="warning"
                      label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><AlertCircle size={10} /> Pending verification</Stack>} />
                  )}
                </Stack>
              </Stack>
              {!userKyc.verifiedAt && (
                <Typography variant="caption" color="warning.main">
                  Awaiting admin verification (usually 1 to 2 business days). You can re-upload via <strong>Update</strong> above.
                </Typography>
              )}
            </>
          )}

          {!leadKycOpen && !userKyc?.aadharDocUrl && (
            <Stack alignItems="center" spacing={1} sx={{ py: 2, textAlign: 'center' }}>
              <StatusChip tone="warning" label="Not uploaded" />
              <Box sx={{ color: 'action.disabled' }}><ShieldCheck size={32} /></Box>
              <Typography variant="body2" fontWeight={500} color="text.disabled">
                No KYC documents on record
              </Typography>
              <Typography variant="caption" color="text.disabled">
                Click <strong>Add KYC</strong> above to submit your Aadhaar details · you can do this before your first approval.
              </Typography>
            </Stack>
          )}

          {leadKycOpen && (
            <Box sx={{
              p: 2, borderRadius: 2,
              border: 1, borderColor: 'divider', bgcolor: 'action.hover',
            }}>
              <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                {userKyc?.aadharDocUrl ? 'Update KYC' : 'Add Aadhar Details'}
              </Typography>

              <FormRow label="Aadhar Card Number">
                <TextField fullWidth size="small" placeholder="XXXX XXXX XXXX"
                  inputProps={{ maxLength: 14 }}
                  value={leadKycNumber}
                  onChange={(e) => { setLeadKycNumber(e.target.value); setLeadKycErr(''); }} />
              </FormRow>

              <FormRow label="Aadhar Document" hint="Image or PDF">
                <KycDocPicker
                  url={leadKycDocUrl}
                  uploading={leadKycDocUploading}
                  onUploading={setLeadKycDocUploading}
                  onUploaded={(url) => { setLeadKycDocUrl(url); setLeadKycDocUploading(false); setLeadKycErr(''); }}
                  onClear={() => setLeadKycDocUrl('')}
                />
              </FormRow>

              {leadKycErr && (
                <Typography variant="caption" color="error.main" sx={{ display: 'block', mb: 1 }}>{leadKycErr}</Typography>
              )}

              <Stack direction="row" spacing={1}>
                <DsButton fullWidth size="small" variant="outline" tone="neutral"
                  onClick={() => { setLeadKycOpen(false); setLeadKycErr(''); }}
                  disabled={updateLeadKyc.isPending}>
                  Cancel
                </DsButton>
                <DsButton fullWidth size="small" variant="solid" tone="primary"
                  disabled={updateLeadKyc.isPending || leadKycDocUploading || !leadKycDocUrl}
                  onClick={() => {
                    if (!leadKycDocUrl) { setLeadKycErr('Please upload your Aadhaar document.'); return; }
                    updateLeadKyc.mutate();
                  }}>
                  {updateLeadKyc.isPending ? 'Saving…' : (userKyc?.aadharDocUrl ? 'Save changes' : 'Submit')}
                </DsButton>
              </Stack>
            </Box>
          )}
            </SectionCard>
          </Grid>
        </Grid>
      </Box>
    );
  }

  if (!profile) return null;

  const isApproved = profile.status === 'APPROVED';
  const hasPending = Boolean(profile.pendingProfileData);
  const pendingData = hasPending ? mergeProfileRequests(profile.pendingProfileData) : null;
  const pendingCount = parseProfileRequests(profile.pendingProfileData).length;
  const canEdit = isApproved;

  const PROFILE_LABELS: [string, string][] = [
    ['Full Name', 'fullName'], ['Personal Phone', 'phone'], ['Email', 'email'],
    ['Business Name', 'businessName'], ['Contact Phone', 'contactPhone'], ['Address', 'address'],
    ['Aadhar Number', 'aadharNumber'], ['Aadhar Document', 'aadharDocUrl'],
  ];
  const currentVal: Record<string, string> = {
    fullName: profile.user.fullName ?? '', phone: profile.user.phone ?? '', email: profile.user.email ?? '',
    businessName: profile.businessName ?? '', contactPhone: profile.contactPhone ?? '', address: profile.address ?? '',
    aadharNumber: profile.aadharNumber ?? '', aadharDocUrl: profile.aadharDocUrl ?? '',
  };
  const changedFields = pendingData
    ? PROFILE_LABELS.filter(([, k]) => {
        const next = String(pendingData[k] ?? '').trim();
        return next && next !== String(currentVal[k] ?? '').trim();
      })
    : [];

  const hasAadharDoc = Boolean(profile.aadharDocUrl);
  const aadharVerified = Boolean(profile.aadharDocUrl && profile.aadharVerifiedAt);
  const aadharPendingVerify = Boolean(profile.aadharDocUrl && !profile.aadharVerifiedAt);
  const pendingKyc = aadharPendingVerify;

  return (
    <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
      <PageHeader
        title="Business Profile"
        subtitle={isApproved ? 'Your account is live.' : `Status: ${profile.status}`}
        actions={
          <Stack direction="row" spacing={1} alignItems="center">
            <StatusChip tone={STATUS_TONE[profile.status]} label={profile.status} />
            {canEdit && !editing && (
              <DsButton
                size="small" variant="outline" tone="neutral"
                startIcon={<Edit2 size={14} />}
                onClick={() => setEditing(true)}
              >
                {hasPending ? 'Edit Again' : 'Edit Profile'}
              </DsButton>
            )}
          </Stack>
        }
      />

      {profile.status === 'REJECTED' && profile.rejectionNote && (
        <InfoBanner tone="danger" icon={<AlertCircle size={16} />} title="Account Rejected">
          <Typography variant="caption">{profile.rejectionNote}</Typography>
        </InfoBanner>
      )}

      {hasPending && !editing && (
        <InfoBanner tone="info"
          icon={<AlertCircle size={16} />}
          title={pendingCount > 1
            ? `${pendingCount} profile changes awaiting admin approval`
            : 'Profile change awaiting admin approval'}
          action={
            <DsButton size="small" variant="outline" tone="primary"
              disabled={withdraw.isPending}
              startIcon={<X size={13} />}
              onClick={() => { if (confirm('Withdraw all pending profile changes? This cannot be undone.')) withdraw.mutate(); }}
            >
              {withdraw.isPending ? 'Withdrawing…' : 'Withdraw'}
            </DsButton>
          }
        >
          {changedFields.length > 0 && (
            <Grid container spacing={{ xs: 0.5, sm: 3 }} sx={{ pt: 1, borderTop: 1, borderColor: 'info.light' }}>
              {changedFields.map(([label, key]) => (
                <Grid item xs={12} sm={6} key={key}>
                  <Stack direction="row" spacing={0.75}>
                    <Typography variant="caption" sx={{ width: 108, flexShrink: 0, color: 'info.main' }}>
                      {label}:
                    </Typography>
                    {key === 'aadharDocUrl' ? (
                      <Typography component="a" href={pendingData![key]} target="_blank" rel="noreferrer"
                        variant="caption" fontWeight={600}
                        sx={{ textDecoration: 'underline', color: 'info.dark' }}
                      >
                        View document
                      </Typography>
                    ) : (
                      <Typography variant="caption" fontWeight={600} sx={{ color: 'info.dark', wordBreak: 'break-all' }}>
                        {pendingData![key]}
                      </Typography>
                    )}
                  </Stack>
                </Grid>
              ))}
            </Grid>
          )}
        </InfoBanner>
      )}

      {editing ? (
        <Box>
          <SectionCard icon={User} title="Owner Account">
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormRow label="Full Name">
                  <TextField fullWidth size="small" placeholder="Owner's full name"
                    value={form.fullName}
                    onChange={(e) => setField('fullName', e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="Personal Phone">
                  <TextField fullWidth size="small" type="tel"
                    inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                    placeholder="10-digit mobile"
                    value={form.phone}
                    onChange={(e) => setPhoneField('phone', e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={12}>
                <FormRow label="Email">
                  <TextField fullWidth size="small" type="email" placeholder="Login email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)} />
                </FormRow>
              </Grid>
            </Grid>
          </SectionCard>

          <SectionCard icon={Building2} title="Business Details">
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <FormRow label="Business Name">
                  <TextField fullWidth size="small"
                    value={form.businessName}
                    onChange={(e) => setField('businessName', e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="Business Contact Phone">
                  <TextField fullWidth size="small" type="tel"
                    inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                    placeholder="10-digit mobile"
                    value={form.contactPhone}
                    onChange={(e) => setPhoneField('contactPhone', e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="Address">
                  <TextField fullWidth size="small"
                    value={form.address}
                    onChange={(e) => setField('address', e.target.value)} />
                </FormRow>
              </Grid>
            </Grid>
          </SectionCard>

          <SectionCard icon={ShieldCheck} title="KYC Details">
            <FormRow label="Aadhar Card Number">
              <TextField fullWidth size="small" placeholder="XXXX XXXX XXXX (optional)"
                inputProps={{ maxLength: 14 }}
                value={form.aadharNumber}
                onChange={(e) => setField('aadharNumber', e.target.value)} />
            </FormRow>
            <FormRow label="Aadhar Card Document">
              <DocPicker
                currentUrl={form.aadharDocUrl}
                uploading={docUploading}
                onUploading={setDocUploading}
                onUploaded={(url) => { setForm((f) => ({ ...f, aadharDocUrl: url })); setDocUploading(false); }}
              />
            </FormRow>
          </SectionCard>

          {formErr && (
            <Box sx={{
              mb: 2, px: 2, py: 1.5, borderRadius: 2,
              border: 1, borderColor: 'error.light', bgcolor: 'error.lighter',
            }}>
              <Typography variant="body2" color="error.dark">{formErr}</Typography>
            </Box>
          )}

          <Box sx={{
            mb: 2, px: 2, py: 1.25, borderRadius: 2,
            border: 1, borderColor: 'warning.light', bgcolor: 'warning.lighter',
          }}>
            <Typography variant="caption" color="warning.dark">
              Since your account is approved, edits will go to admin for review before taking effect.
            </Typography>
          </Box>

          <Stack direction="row" spacing={2}>
            <DsButton fullWidth variant="outline" tone="neutral"
              startIcon={<X size={14} />}
              onClick={() => setEditing(false)}
              disabled={save.isPending}>
              Cancel
            </DsButton>
            <DsButton fullWidth variant="solid" tone="primary"
              startIcon={<Save size={14} />}
              onClick={() => save.mutate(form)}
              disabled={save.isPending || docUploading}>
              {save.isPending ? 'Submitting…' : 'Submit for Review'}
            </DsButton>
          </Stack>
        </Box>
      ) : (
        <Box>
          <SectionCard icon={User} title="Owner / Account">
            <InfoRow label="Full Name" value={profile.user.fullName} />
            <InfoRow label="Email" value={profile.user.email} />
            <InfoRow label="Personal Phone" value={profile.user.phone} />
            <InfoRow label="Status" value={profile.status} />
            <InfoRow label="Joined" value={fmtDate(profile.createdAt)} />
            <InfoRow label="Approved on" value={fmtDate(profile.approvedAt)} />
          </SectionCard>

          <SectionCard icon={Building2} title="Business Details">
            <InfoRow label="Business Name" value={profile.businessName} />
            <InfoRow label="Contact Phone" value={profile.contactPhone} />
            <InfoRow label="Address" value={profile.address} />
          </SectionCard>

          <SectionCard icon={ShieldCheck} title="KYC Details"
            action={
              <>
                {canEdit && !hasAadharDoc && !kycOpen && (
                  <DsButton size="small" variant="text" tone="primary"
                    startIcon={<Plus size={13} />}
                    onClick={() => { setKycOpen(true); setKycNumber(''); setKycDocUrl(''); setKycErr(''); }}>
                    Add KYC
                  </DsButton>
                )}
                {canEdit && aadharPendingVerify && !kycOpen && (
                  <DsButton size="small" variant="text" tone="neutral"
                    startIcon={<Edit2 size={13} />}
                    onClick={() => {
                      setKycNumber(profile.aadharNumber ?? '');
                      setKycDocUrl(profile.aadharDocUrl ?? '');
                      setKycErr('');
                      setKycOpen(true);
                    }}>
                    Modify
                  </DsButton>
                )}
              </>
            }
          >
            {hasAadharDoc && (
              <>
                {profile.aadharNumber && (
                  <InfoRow label="Aadhar Number" value={profile.aadharNumber} mono />
                )}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} alignItems={{ sm: 'center' }} sx={{ py: 0.5 }}>
                  <Typography variant="caption" color="text.disabled" sx={{ width: 144, flexShrink: 0 }}>
                    Aadhar Document
                  </Typography>
                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                    <Typography component="a" href={profile.aadharDocUrl!} target="_blank" rel="noreferrer"
                      variant="body2" fontWeight={500}
                      sx={{ color: 'primary.main', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                    >
                      {profile.aadharDocUrl!.endsWith('.pdf')
                        ? <><FileText size={13} /> View PDF</>
                        : <><CheckCircle2 size={13} /> View Image</>}
                    </Typography>
                    {aadharVerified ? (
                      <StatusChip tone="success"
                        label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><CheckCircle2 size={10} /> Verified</Stack>} />
                    ) : (
                      <StatusChip tone="warning"
                        label={<Stack component="span" direction="row" alignItems="center" spacing={0.25}><AlertCircle size={10} /> Pending verification</Stack>} />
                    )}
                  </Stack>
                </Stack>
                {aadharPendingVerify && (
                  <Typography variant="caption" color="warning.main">
                    Awaiting admin verification (usually 1 to 2 business days). You can re-upload via <strong>Modify</strong> above.
                  </Typography>
                )}
              </>
            )}

            {!hasAadharDoc && !kycOpen && (
              <Stack alignItems="center" spacing={1} sx={{ py: 2, textAlign: 'center' }}>
                <StatusChip tone="warning" label="Pending, not uploaded" />
                <Box sx={{ color: 'action.disabled' }}><ShieldCheck size={32} /></Box>
                <Typography variant="body2" fontWeight={500} color="text.disabled">
                  No KYC documents on record
                </Typography>
                <Typography variant="caption" color="text.disabled">
                  {canEdit
                    ? <>Click <strong>Add KYC</strong> above to submit your Aadhar details.</>
                    : 'KYC details can be added once your account is approved.'}
                </Typography>
              </Stack>
            )}

            {kycOpen && (
              <Box sx={{
                p: 2, borderRadius: 2,
                border: 1, borderColor: 'divider', bgcolor: 'action.hover',
              }}>
                <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                  {pendingKyc ? 'Modify KYC Submission' : 'Add Aadhar Details'}
                </Typography>

                <FormRow label="Aadhar Card Number">
                  <TextField fullWidth size="small" placeholder="XXXX XXXX XXXX"
                    inputProps={{ maxLength: 14 }}
                    value={kycNumber}
                    onChange={(e) => { setKycNumber(e.target.value); setKycErr(''); }} />
                </FormRow>

                <FormRow label="Aadhar Document" hint="Image or PDF">
                  <KycDocPicker
                    url={kycDocUrl}
                    uploading={kycDocUploading}
                    onUploading={setKycDocUploading}
                    onUploaded={(url) => { setKycDocUrl(url); setKycDocUploading(false); setKycErr(''); }}
                    onClear={() => setKycDocUrl('')}
                  />
                </FormRow>

                {kycErr && (
                  <Typography variant="caption" color="error.main" sx={{ display: 'block', mb: 1 }}>{kycErr}</Typography>
                )}

                <Box sx={{
                  mb: 1.5, px: 1.5, py: 1, borderRadius: 1.5,
                  border: 1, borderColor: 'warning.light', bgcolor: 'warning.lighter',
                }}>
                  <Typography variant="caption" color="warning.dark">
                    {pendingKyc
                      ? 'This will replace your existing pending submission and go to admin for review.'
                      : 'Since your account is approved, this submission will go to admin for review.'}
                  </Typography>
                </Box>

                <Stack direction="row" spacing={1}>
                  <DsButton fullWidth size="small" variant="outline" tone="neutral"
                    onClick={() => { setKycOpen(false); setKycNumber(''); setKycDocUrl(''); setKycErr(''); }}
                    disabled={saveKyc.isPending}>
                    Cancel
                  </DsButton>
                  <DsButton fullWidth size="small" variant="solid" tone="primary"
                    disabled={saveKyc.isPending || kycDocUploading || !kycDocUrl}
                    onClick={() => {
                      if (!kycDocUrl) { setKycErr('Please upload your Aadhaar document.'); return; }
                      saveKyc.mutate();
                    }}>
                    {saveKyc.isPending
                      ? 'Submitting…'
                      : pendingKyc ? 'Update Submission' : 'Submit for Review'}
                  </DsButton>
                </Stack>
              </Box>
            )}
          </SectionCard>

          {!canEdit && (
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>
              Profile editing is available once your account is approved by admin.
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
};

export const ProfilePage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <ProfilePageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
