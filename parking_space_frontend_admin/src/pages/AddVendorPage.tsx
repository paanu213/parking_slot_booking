import { useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft, Building2, User, Phone, Mail, MapPin,
  Lock, CheckCircle2, Eye, EyeOff, ShieldCheck, UploadCloud, FileText, X,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  FormRow, TextField,
  Stack, Box, Typography, Grid, IconButton,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';

interface VendorForm {
  businessName: string;
  contactPhone: string;
  address: string;
  fullName: string;
  email: string;
  phone: string;
  aadharNumber: string;
  tempPassword: string;
}

const EMPTY: VendorForm = {
  businessName: '',
  contactPhone: '',
  address: '',
  fullName: '',
  email: '',
  phone: '',
  aadharNumber: '',
  tempPassword: '',
};

const Section = ({
  icon: Icon, title, children,
}: {
  icon: React.ComponentType<any>;
  title: string;
  children: React.ReactNode;
}) => (
  <DsCard
    sx={{ mb: 2.5 }}
    title={
      <Stack direction="row" alignItems="center" spacing={1}>
        <Box sx={{ color: 'primary.main', display: 'flex' }}>
          <Icon size={16} />
        </Box>
        <Typography variant="subtitle2" fontWeight={700}>{title}</Typography>
      </Stack>
    }
  >
    <Stack spacing={2}>{children}</Stack>
  </DsCard>
);

// ── Aadhar doc picker ──────────────────────────────────────────────────────────
const DocPicker = ({
  file, uploading, url, onFile, onClear,
}: {
  file: File | null; uploading: boolean; url: string | null;
  onFile: (f: File) => void; onClear: () => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);

  const isPdf = file?.type === 'application/pdf' || url?.endsWith('.pdf');

  if (url) {
    return (
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{
          borderRadius: 2,
          border: '1px solid',
          borderColor: 'success.light',
          bgcolor: 'rgba(34,197,94,0.08)',
          px: 2, py: 1.5,
        }}
      >
        <Box sx={{
          width: 36, height: 36, borderRadius: 1.5,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: 'rgba(34,197,94,0.15)', color: 'success.dark', flexShrink: 0,
        }}>
          {isPdf ? <FileText size={18} /> : <CheckCircle2 size={18} />}
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="body2" fontWeight={600} color="success.dark">
            {file ? file.name : 'Document uploaded'}
          </Typography>
          <Typography
            component="a" href={url} target="_blank" rel="noreferrer"
            variant="caption" color="success.dark"
            sx={{ textDecoration: 'underline' }}
          >
            View document
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClear} aria-label="Remove document">
          <X size={16} />
        </IconButton>
      </Stack>
    );
  }

  return (
    <Box
      onClick={() => !uploading && ref.current?.click()}
      sx={{
        cursor: uploading ? 'not-allowed' : 'pointer',
        opacity: uploading ? 0.6 : 1,
        borderRadius: 2,
        border: '2px dashed',
        borderColor: 'divider',
        p: 2.5,
        textAlign: 'center',
        transition: 'border-color 120ms ease',
        '&:hover': uploading ? undefined : { borderColor: 'primary.main' },
      }}
    >
      <Box sx={{ color: 'text.disabled', display: 'flex', justifyContent: 'center', mb: 1 }}>
        <UploadCloud size={24} />
      </Box>
      <Typography variant="body2" fontWeight={600} color="text.secondary">
        {uploading ? 'Uploading...' : 'Click to upload Aadhar document'}
      </Typography>
      <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
        JPEG, PNG, WebP or PDF, max 10 MB
      </Typography>
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
      />
    </Box>
  );
};

// ── Page body ────────────────────────────────────────────────────────────────
const AddVendorPageBody = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const leadId = params.get('leadId');
  const [form, setForm]         = useState<VendorForm>(() => ({
    ...EMPTY,
    businessName: params.get('businessName') ?? '',
    fullName:     params.get('fullName') ?? '',
    email:        params.get('email') ?? '',
    phone:        params.get('phone') ?? '',
    contactPhone: params.get('phone') ?? '',
  }));
  const [showPwd, setShowPwd]   = useState(false);
  const [errors, setErrors]     = useState<Partial<Record<keyof VendorForm, string>>>({});
  const [aadharFile, setAadharFile] = useState<File | null>(null);
  const [aadharDocUrl, setAadharDocUrl] = useState<string | null>(null);
  const [uploadErr, setUploadErr]   = useState('');

  const set = (key: keyof VendorForm) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const setPhone = (key: keyof VendorForm) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value.replace(/\D/g, '').slice(0, 10) }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const uploadDoc = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post<{ url: string }>('/uploads/documents', fd).then((r) => r.data.url);
    },
    onSuccess: (url) => { setAadharDocUrl(url); setUploadErr(''); },
    onError: () => setUploadErr('Upload failed. Please try again.'),
  });

  const handleFile = (file: File) => {
    setAadharFile(file);
    setAadharDocUrl(null);
    uploadDoc.mutate(file);
  };

  const clearDoc = () => {
    setAadharFile(null);
    setAadharDocUrl(null);
    setUploadErr('');
  };

  const validate = (): boolean => {
    const e: Partial<Record<keyof VendorForm, string>> = {};
    if (!form.businessName.trim())                e.businessName = 'Business name is required';
    if (!form.contactPhone.trim())                e.contactPhone = 'Contact phone is required';
    else if (form.contactPhone.trim().length < 7) e.contactPhone = 'Must be at least 7 digits';
    if (!form.address.trim())                     e.address      = 'Address is required';
    if (!form.fullName.trim())                    e.fullName     = 'Owner name is required';
    if (!form.email.trim())                       e.email        = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Invalid email address';
    if (!form.tempPassword)                       e.tempPassword = 'Password is required';
    else if (form.tempPassword.length < 8)        e.tempPassword = 'Must be at least 8 characters';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const create = useMutation({
    mutationFn: (body: VendorForm & { aadharDocUrl?: string }) =>
      api.post('/admin/vendors', {
        businessName: body.businessName.trim(),
        contactPhone: body.contactPhone.trim(),
        address:      body.address.trim(),
        fullName:     body.fullName.trim(),
        email:        body.email.trim(),
        phone:        body.phone.trim() || undefined,
        aadharNumber: body.aadharNumber.trim() || undefined,
        aadharDocUrl: body.aadharDocUrl || undefined,
        tempPassword: body.tempPassword,
      }),
    onSuccess: () => {
      if (leadId) api.patch(`/admin/vendor-leads/${leadId}`, { status: 'APPROVED' }).catch(() => {});
      setTimeout(() => navigate(leadId ? '/requests' : '/vendors'), 1500);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (aadharFile && !aadharDocUrl) { setUploadErr('Please wait for the document to finish uploading.'); return; }
    create.mutate({ ...form, aadharDocUrl: aadharDocUrl ?? undefined });
  };

  return (
    <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/vendors')}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back to Vendors
      </DsButton>

      <PageHeader
        title="Add Vendor"
        subtitle="Create a vendor account directly; it will be marked approved immediately."
      />

      {/* Success */}
      {create.isSuccess && (
        <Stack
          direction="row" alignItems="center" spacing={1.5}
          sx={{
            mb: 2.5, px: 2, py: 1.5, borderRadius: 2,
            bgcolor: 'rgba(34,197,94,0.1)', color: 'success.dark',
          }}
        >
          <CheckCircle2 size={18} />
          <Box>
            <Typography variant="body2" fontWeight={700}>Vendor created successfully!</Typography>
            <Typography variant="caption" sx={{ opacity: 0.8 }}>Redirecting to vendors list...</Typography>
          </Box>
        </Stack>
      )}

      {/* API error */}
      {create.isError && (
        <Box sx={{
          mb: 2.5, px: 2, py: 1.5, borderRadius: 2,
          bgcolor: 'rgba(225,29,72,0.08)', color: 'error.dark',
        }}>
          <Typography variant="body2">
            {(create.error as any)?.response?.data?.message ?? (create.error as Error).message}
          </Typography>
        </Box>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        {/* Business Details */}
        <Section icon={Building2} title="Business Details">
          <FormRow label="Business Name" required error={errors.businessName}>
            <TextField
              fullWidth
              placeholder="e.g. City Park Pvt. Ltd."
              value={form.businessName}
              onChange={(e) => set('businessName')(e.target.value)}
              error={Boolean(errors.businessName)}
            />
          </FormRow>

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <FormRow label="Business Contact Phone" required error={errors.contactPhone}>
                <TextField
                  fullWidth
                  type="tel"
                  inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Phone size={14} />
                      </InputAdornment>
                    ),
                  }}
                  placeholder="10-digit mobile"
                  value={form.contactPhone}
                  onChange={(e) => setPhone('contactPhone')(e.target.value)}
                  error={Boolean(errors.contactPhone)}
                />
              </FormRow>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormRow label="Business Address" required error={errors.address}>
                <TextField
                  fullWidth
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <MapPin size={14} />
                      </InputAdornment>
                    ),
                  }}
                  placeholder="Business address"
                  value={form.address}
                  onChange={(e) => set('address')(e.target.value)}
                  error={Boolean(errors.address)}
                />
              </FormRow>
            </Grid>
          </Grid>
        </Section>

        {/* Owner / Login Account */}
        <Section icon={User} title="Owner Account">
          <Typography variant="caption" color="text.secondary">
            These details create the login account for the vendor.
          </Typography>

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <FormRow label="Full Name" required error={errors.fullName}>
                <TextField
                  fullWidth
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <User size={14} />
                      </InputAdornment>
                    ),
                  }}
                  placeholder="Owner's full name"
                  value={form.fullName}
                  onChange={(e) => set('fullName')(e.target.value)}
                  error={Boolean(errors.fullName)}
                />
              </FormRow>
            </Grid>

            <Grid item xs={12} sm={6}>
              <FormRow label="Personal Phone" hint="Optional, personal contact number">
                <TextField
                  fullWidth
                  type="tel"
                  inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Phone size={14} />
                      </InputAdornment>
                    ),
                  }}
                  placeholder="Personal phone (optional)"
                  value={form.phone}
                  onChange={(e) => setPhone('phone')(e.target.value)}
                />
              </FormRow>
            </Grid>
          </Grid>

          <FormRow label="Email" required hint="Used to log in to the vendor portal" error={errors.email}>
            <TextField
              fullWidth
              type="email"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Mail size={14} />
                  </InputAdornment>
                ),
              }}
              placeholder="vendor@example.com"
              value={form.email}
              onChange={(e) => set('email')(e.target.value)}
              error={Boolean(errors.email)}
            />
          </FormRow>

          <FormRow
            label="Temporary Password"
            required
            hint="Share this with the vendor; they should change it on first login."
            error={errors.tempPassword}
          >
            <TextField
              fullWidth
              type={showPwd ? 'text' : 'password'}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Lock size={14} />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton size="small" tabIndex={-1} onClick={() => setShowPwd((v) => !v)} aria-label="Toggle password visibility">
                      {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              placeholder="Min. 8 characters"
              value={form.tempPassword}
              onChange={(e) => set('tempPassword')(e.target.value)}
              error={Boolean(errors.tempPassword)}
            />
          </FormRow>
        </Section>

        {/* KYC */}
        <Section icon={ShieldCheck} title="KYC Details">
          <FormRow label="Aadhar Card Number" hint="12-digit Aadhar number (optional)">
            <TextField
              fullWidth
              placeholder="XXXX XXXX XXXX"
              inputProps={{ maxLength: 14 }}
              value={form.aadharNumber}
              onChange={(e) => set('aadharNumber')(e.target.value)}
            />
          </FormRow>

          <FormRow
            label="Aadhar Card Document"
            hint="Upload a photo or PDF of the Aadhar card (optional)"
            error={uploadErr || undefined}
          >
            <DocPicker
              file={aadharFile}
              uploading={uploadDoc.isPending}
              url={aadharDocUrl}
              onFile={handleFile}
              onClear={clearDoc}
            />
          </FormRow>
        </Section>

        {/* Submit */}
        <Stack direction="row" spacing={1.5}>
          <DsButton
            type="button"
            variant="outline"
            tone="neutral"
            fullWidth
            onClick={() => navigate('/vendors')}
            disabled={create.isPending}
          >
            Cancel
          </DsButton>
          <DsButton
            type="submit"
            fullWidth
            loading={create.isPending}
            disabled={create.isSuccess || uploadDoc.isPending}
          >
            {create.isPending ? 'Creating Vendor...' : 'Create Vendor'}
          </DsButton>
        </Stack>
      </Box>
    </Box>
  );
};

export const AddVendorPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AddVendorPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
