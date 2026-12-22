import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, User, Mail, Phone, ShieldCheck, Save, Settings, ChevronRight } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  FormRow, TextField,
  Stack, Box, Typography, Avatar,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';

const ProfilePageBody = () => {
  const navigate = useNavigate();
  const { user, setSession } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone,    setPhone]    = useState(user?.phone ?? '');
  const [saved,    setSaved]    = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const { data } = await api.patch('/auth/me', {
        fullName: fullName.trim(),
        phone:    phone.trim() || null,
      });
      return data.user;
    },
    onSuccess: (updated) => {
      setSession(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
    onError: (err: any) => {
      alert(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to update profile.');
    },
  });

  const dirty =
    fullName.trim() !== (user?.fullName ?? '') ||
    (phone.trim() || '') !== (user?.phone ?? '');

  return (
    <Box sx={{ p: 3, maxWidth: 720, mx: 'auto' }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate(-1)}
        sx={{ mb: 1.5, ml: -1 }}
      >
        Back
      </DsButton>

      <PageHeader
        title="My Profile"
        subtitle="View and update your personal details."
      />

      {/* Identity card */}
      <DsCard sx={{ mb: 2.5 }}>
        <Stack direction="row" alignItems="center" spacing={2}>
          <Avatar sx={{ width: 56, height: 56, bgcolor: 'primary.light', color: 'primary.dark', fontSize: 20, fontWeight: 700 }}>
            {(user?.fullName?.[0] ?? 'A').toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h4" fontWeight={700}>{user?.fullName ?? 'Admin'}</Typography>
            <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'text.secondary' }}>
              <ShieldCheck size={12} color="var(--mui-palette-success-main, #16a34a)" />
              <Typography variant="caption">{user?.role?.replace('_', ' ') ?? 'Admin'}</Typography>
            </Stack>
          </Box>
        </Stack>
      </DsCard>

      {/* Editable details */}
      <DsCard title="Personal Details" sx={{ mb: 2.5 }}>
        <Stack spacing={2}>
          <FormRow label="Full Name">
            <TextField
              fullWidth
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              InputProps={{
                startAdornment: <InputAdornment position="start"><User size={14} /></InputAdornment>,
              }}
            />
          </FormRow>

          <FormRow label="Email" hint="Email can't be changed here. Contact a Super Admin if needed.">
            <TextField
              fullWidth
              value={user?.email ?? ''}
              disabled
              InputProps={{
                startAdornment: <InputAdornment position="start"><Mail size={14} /></InputAdornment>,
              }}
            />
          </FormRow>

          <FormRow label="Phone">
            <TextField
              fullWidth
              type="tel"
              inputProps={{ inputMode: 'numeric', maxLength: 10 }}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="10-digit mobile"
              InputProps={{
                startAdornment: <InputAdornment position="start"><Phone size={14} /></InputAdornment>,
              }}
            />
          </FormRow>

          <Stack direction="row" alignItems="center" spacing={1.5}>
            <DsButton
              startIcon={<Save size={14} />}
              onClick={() => save.mutate()}
              loading={save.isPending}
              disabled={!dirty}
            >
              Save Changes
            </DsButton>
            {saved && <Typography variant="caption" color="success.main" fontWeight={600}>Profile updated</Typography>}
          </Stack>
        </Stack>
      </DsCard>

      {/* Quick link to account settings */}
      <DsCard
        onClick={() => navigate('/account')}
        sx={{ cursor: 'pointer', '&:hover': { boxShadow: 3 } }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" alignItems="center" spacing={1}>
            <Settings size={16} color="var(--mui-palette-text-disabled, #94a3b8)" />
            <Typography variant="body2" fontWeight={600}>Account Settings, change password</Typography>
          </Stack>
          <Box sx={{ color: 'text.disabled', display: 'flex' }}>
            <ChevronRight size={16} />
          </Box>
        </Stack>
      </DsCard>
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
