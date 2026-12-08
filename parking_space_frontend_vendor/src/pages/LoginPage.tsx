import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  DesignSystemProvider, ToastProvider,
  Box, Stack, Typography, TextField, Button,
} from '@ps/ui/mui';
import { Alert, IconButton, InputAdornment, Link as MuiLink, Divider } from '@mui/material';
import VisibilityRoundedIcon from '@mui/icons-material/esm/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/esm/VisibilityOffRounded';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { BRAND_NAME, LOGO_URL } from '@/lib/config';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api';

const OAUTH_ERRORS: Record<string, string> = {
  not_registered: 'No vendor account exists for that Google email. Register as a vendor first, then sign in with Google.',
  wrong_portal:   'That Google account is registered but not as a vendor. Use the matching portal instead.',
  inactive:       'Your vendor account is inactive or suspended. Contact support.',
  no_listing:     'No listing request found for that account. Submit your parking space on autosahay.com first.',
};

interface Form {
  email: string;
  password: string;
}

const GoogleIcon = () => (
  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 16, height: 16 }} aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.66 4.1-5.5 4.1-3.31 0-6.01-2.74-6.01-6.12s2.7-6.12 6.01-6.12c1.88 0 3.14.8 3.86 1.49l2.63-2.53C16.83 3.36 14.65 2.4 12 2.4 6.85 2.4 2.7 6.55 2.7 11.7s4.15 9.3 9.3 9.3c5.37 0 8.93-3.78 8.93-9.1 0-.62-.07-1.08-.15-1.55H12z" />
  </Box>
);

const LoginBody = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const { user, loading } = useAuth();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Form>();
  const [error, setError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? (OAUTH_ERRORS[code] ?? 'Sign-in failed. Please try again.') : null;
  });
  const [showPassword, setShowPassword] = useState(false);

  // Where to send the user after a successful sign-in. Honour ?returnTo if it
  // points to a same-origin path; fall back to "/" otherwise. Reject `/login`
  // and `/login?...` themselves so we never loop the user back here.
  const safeReturnTo = (() => {
    const raw = params.get('returnTo');
    // Backslashes are rejected too: browsers treat "/\evil.com" like "//evil.com" (open redirect).
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
    if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login#')) return '/';
    return raw;
  })();

  useEffect(() => {
    if (loading || !user) return;
    const canAccess = user.canAccessVendorPortal ?? (user.role === 'VENDOR');
    if (!canAccess) return;
    const dest = user.role === 'VENDOR' ? safeReturnTo : '/my-requests';
    nav(dest, { replace: true });
  }, [user, loading, safeReturnTo, nav]);

  const onSubmit = async (values: Form) => {
    setError(null);
    try {
      const res = await api.post('/auth/login', values);
      const u = res.data.user;
      const canAccess = u.canAccessVendorPortal ?? (u.role === 'VENDOR');
      if (!canAccess) {
        setError('No listing request found for that account. Submit your parking space on autosahay.com first, then you can sign in here.');
        return;
      }
      setSession(u);
      nav(u.role === 'VENDOR' ? safeReturnTo : '/my-requests', { replace: true });
    } catch (e: any) {
      if (!e?.response) {
        setError('Cannot reach the server. Please check your connection and try again.');
      } else if (e.response.status === 401) {
        setError('Invalid email or password.');
      } else {
        setError(
          e.response.data?.error?.message ??
          e.response.data?.message ??
          `Sign-in failed (HTTP ${e.response.status}). Please try again.`,
        );
      }
    }
  };

  const signInWithGoogle = () => {
    setError(null);
    const returnTo = encodeURIComponent(safeReturnTo);
    const origin = encodeURIComponent(window.location.origin);
    window.location.href = `${API_BASE}/auth/google?portal=vendor&returnTo=${returnTo}&origin=${origin}`;
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        bgcolor: 'background.default',
        px: 2,
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 400 }}>
        <Stack alignItems="center" spacing={1.5} sx={{ mb: 4 }}>
          <Box
            component="img"
            src={LOGO_URL}
            alt={BRAND_NAME}
            sx={{ height: 48, width: 'auto', objectFit: 'contain' }}
            loading="eager"
          />
          <Typography variant="h5" fontWeight={700}>Vendor Portal</Typography>
          <Typography variant="body2" color="text.secondary">
            Sign in to manage your parking spaces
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
              label="Email"
              type="email"
              size="small"
              fullWidth
              required
              autoComplete="email"
              {...register('email')}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              size="small"
              fullWidth
              required
              autoComplete="current-password"
              {...register('password')}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      tabIndex={-1}
                      size="small"
                      edge="end"
                    >
                      {showPassword ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}

            <Button type="submit" fullWidth loading={isSubmitting} tone="primary" variant="solid">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>

            <Divider sx={{ my: 1 }}>
              <Typography variant="caption" color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                or
              </Typography>
            </Divider>

            <Button
              type="button"
              onClick={signInWithGoogle}
              fullWidth
              tone="neutral"
              variant="outline"
              startIcon={<GoogleIcon />}
            >
              Continue with Google
            </Button>
          </Stack>
        </Box>

        <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 2.5 }}>
          New vendor?{' '}
          <MuiLink component={RouterLink} to="/register" fontWeight={600} underline="hover">
            Create account
          </MuiLink>
        </Typography>
      </Box>
    </Box>
  );
};

export const LoginPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <LoginBody />
    </ToastProvider>
  </DesignSystemProvider>
);
