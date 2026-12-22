import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Lock, KeyRound, Save, CheckCircle2 } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  FormRow, TextField,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';

const AccountPageBody = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [current, setCurrent] = useState('');
  const [next,    setNext]    = useState('');
  const [confirm, setConfirm] = useState('');
  const [done,    setDone]    = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const change = useMutation({
    mutationFn: () =>
      api.post('/auth/change-password', { currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setDone(true);
      setCurrent(''); setNext(''); setConfirm(''); setError(null);
      setTimeout(() => setDone(false), 3000);
    },
    onError: (err: any) => {
      setError(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Failed to change password.');
    },
  });

  const submit = () => {
    setError(null);
    if (next.length < 8)  { setError('New password must be at least 8 characters.'); return; }
    if (next !== confirm) { setError('New password and confirmation do not match.'); return; }
    if (next === current) { setError('New password must be different from the current one.'); return; }
    change.mutate();
  };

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
        title="Account Settings"
        subtitle="Manage your sign-in credentials."
      />

      {/* Account summary */}
      <DsCard title="Account" sx={{ mb: 2.5 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="caption" color="text.disabled" display="block">Name</Typography>
            <Typography variant="body2" fontWeight={600}>{user?.fullName ?? '-'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="caption" color="text.disabled" display="block">Email</Typography>
            <Typography variant="body2" fontWeight={600}>{user?.email ?? '-'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="caption" color="text.disabled" display="block">Role</Typography>
            <Typography variant="body2" fontWeight={600}>{user?.role?.replace('_', ' ') ?? '-'}</Typography>
          </Grid>
        </Grid>
      </DsCard>

      {/* Change password */}
      <DsCard
        title={
          <Stack direction="row" alignItems="center" spacing={1}>
            <KeyRound size={16} color="var(--mui-palette-text-secondary, #64748b)" />
            <Typography variant="subtitle2" fontWeight={700}>Change Password</Typography>
          </Stack>
        }
      >
        <Stack spacing={2}>
          <PasswordField label="Current Password" value={current} onChange={setCurrent} placeholder="Enter current password" />
          <PasswordField label="New Password"     value={next}    onChange={setNext}    placeholder="At least 8 characters" />
          <PasswordField label="Confirm New Password" value={confirm} onChange={setConfirm} placeholder="Re-enter new password" />

          {error && (
            <Box sx={{
              border: '1px solid', borderColor: 'error.light',
              bgcolor: 'rgba(225,29,72,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
            }}>
              <Typography variant="caption" color="error.dark">{error}</Typography>
            </Box>
          )}
          {done && (
            <Stack
              direction="row" alignItems="center" spacing={0.75}
              sx={{
                border: '1px solid', borderColor: 'success.light',
                bgcolor: 'rgba(34,197,94,0.08)',
                borderRadius: 1.5, px: 1.5, py: 1,
                color: 'success.dark',
              }}
            >
              <CheckCircle2 size={14} />
              <Typography variant="caption" color="success.dark">Password changed successfully.</Typography>
            </Stack>
          )}

          <Box>
            <DsButton
              startIcon={<Save size={14} />}
              onClick={submit}
              loading={change.isPending}
              disabled={!current || !next || !confirm}
            >
              Update Password
            </DsButton>
          </Box>
        </Stack>
      </DsCard>
    </Box>
  );
};

const PasswordField = ({
  label, value, onChange, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) => (
  <FormRow label={label}>
    <TextField
      fullWidth
      type="password"
      autoComplete="off"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <Lock size={14} />
          </InputAdornment>
        ),
      }}
    />
  </FormRow>
);

export const AccountPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AccountPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
