import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  ToastProvider,
  Box, Stack, Typography, TextField, Button,
} from '@ps/ui/mui';
import { DesignSystemProvider } from '@/lib/ds';
import { Alert, Link as MuiLink } from '@mui/material';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';

interface Form {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

const RegisterBody = () => {
  const nav = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Form>();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (values: Form) => {
    setError(null);
    if (values.password !== values.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      const res = await api.post('/auth/register', {
        fullName: values.fullName,
        email: values.email,
        phone: values.phone || undefined,
        password: values.password,
        role: 'VENDOR',
      });
      setSession(res.data.user);
      nav('/');
    } catch (e: any) {
      const msg = e?.response?.data?.message ?? e?.response?.data?.error ?? 'Registration failed. Please try again.';
      setError(msg);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        bgcolor: 'background.default',
        px: 2, py: 5,
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 420 }}>
        <Stack alignItems="center" spacing={1.5} sx={{ mb: 4 }}>
          <Box
            component="img"
            src={LOGO_URL}
            alt={BRAND_NAME}
            sx={{ height: 48, width: 'auto', objectFit: 'contain' }}
            loading="eager"
          />
          <Typography variant="h5" fontWeight={700}>Create Vendor Account</Typography>
          <Typography variant="body2" color="text.secondary" align="center">
            Register to list your parking spaces on the platform
          </Typography>
        </Stack>

        <Box
          component="form"
          onSubmit={handleSubmit(onSubmit)}
          sx={{
            p: 3,
            bgcolor: 'background.paper',
            border: 1, borderColor: 'divider',
            borderRadius: 2,
            boxShadow: 1,
          }}
        >
          <Stack spacing={2}>
            <TextField
              label="Full Name"
              placeholder="Your name or business name"
              size="small"
              fullWidth
              required
              {...register('fullName')}
            />
            <TextField
              label="Email"
              type="email"
              size="small"
              fullWidth
              required
              autoComplete="email"
              {...register('email')}
            />
            <TextField
              label="Phone"
              type="tel"
              placeholder="10-digit mobile"
              size="small"
              fullWidth
              helperText="Optional"
              inputProps={{ inputMode: 'numeric', maxLength: 10 }}
              {...register('phone', {
                onChange: (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); },
              })}
            />
            <TextField
              label="Password"
              type="password"
              size="small"
              fullWidth
              required
              autoComplete="new-password"
              placeholder="Min 8 chars, uppercase, lowercase, digit"
              {...register('password')}
            />
            <TextField
              label="Confirm Password"
              type="password"
              size="small"
              fullWidth
              required
              autoComplete="new-password"
              {...register('confirmPassword')}
            />

            {error && <Alert severity="error">{error}</Alert>}

            <Button type="submit" fullWidth loading={isSubmitting} tone="primary" variant="solid">
              {isSubmitting ? 'Creating account…' : 'Create Vendor Account'}
            </Button>
          </Stack>
        </Box>

        <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 2.5 }}>
          Already have an account?{' '}
          <MuiLink component={RouterLink} to="/login" fontWeight={600} underline="hover">
            Sign in
          </MuiLink>
        </Typography>
      </Box>
    </Box>
  );
};

export const RegisterPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <RegisterBody />
    </ToastProvider>
  </DesignSystemProvider>
);
