import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, IndianRupee, SlidersHorizontal } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  FormRow, TextField,
  Stack, Box, Typography,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';
import { errMsg } from '@/lib/qrCallingFormat';
import { CallLimitsSetting } from '@/pages/QrCallingPage';

/** Shared admin hook: current QR sticker price in rupees (pack of 2). */
export const useAdminQrPrice = () =>
  useQuery<{ stickerPricePaise: number }, unknown, number>({
    queryKey: ['admin-qr-pricing'],
    queryFn: async () => (await api.get('/admin/qr/settings/pricing')).data,
    select: (d) => d.stickerPricePaise / 100,
  });

/**
 * Sticker price (pack of 2). A change applies to orders placed from then on;
 * every order stores the price it was bought at, so existing orders, payments
 * and revenue figures keep their original amounts.
 */
const StickerPriceSetting = () => {
  const qc = useQueryClient();
  const { data: current, isLoading } = useAdminQrPrice();
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (current !== undefined) setDraft(String(current)); }, [current]);

  const save = useMutation({
    mutationFn: async () => (await api.patch('/admin/qr/settings/pricing', { stickerPrice: Number(draft) })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-qr-pricing'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const value = Number(draft);
  const valid = Number.isInteger(value) && value >= 1 && value <= 100000;
  const changed = current !== undefined && value !== current;

  return (
    <DsCard sx={{ mb: 2.5 }}>
      <Stack direction="row" spacing={1.5} alignItems="flex-start">
        <Box sx={{
          width: 40, height: 40, borderRadius: 1.5, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: 'rgba(34,197,94,0.1)', color: 'success.dark',
        }}>
          <IndianRupee size={18} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="h5" fontWeight={700}>Sticker price</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Price of one order (pack of 2 identical stickers). Shown on the website and charged at checkout.
          </Typography>
        </Box>
      </Stack>

      {isLoading ? (
        <Typography variant="body2" color="text.disabled" sx={{ mt: 2 }}>Loading...</Typography>
      ) : (
        <>
          <Stack direction="row" spacing={1.5} alignItems="flex-end" flexWrap="wrap" sx={{ mt: 2.5 }}>
            <FormRow label="Price (₹)">
              <TextField
                type="number"
                inputProps={{ min: 1, step: 1 }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                sx={{ width: 160, '& input': { fontSize: '1.1rem', fontWeight: 700 } }}
                InputProps={{
                  startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                }}
              />
            </FormRow>
            <DsButton
              onClick={() => save.mutate()}
              disabled={!valid || !changed}
              loading={save.isPending}
            >
              Save price
            </DsButton>
            {saved && (
              <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'success.dark' }}>
                <CheckCircle2 size={14} />
                <Typography variant="body2" fontWeight={600} color="success.dark">Saved</Typography>
              </Stack>
            )}
          </Stack>
          {!valid && draft !== '' && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
              Enter a whole rupee amount between ₹1 and ₹1,00,000.
            </Typography>
          )}
          {save.isError && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
              {errMsg(save.error, 'Could not save the price')}
            </Typography>
          )}

          <Box sx={{ mt: 2, borderRadius: 1.5, bgcolor: 'action.hover', px: 1.5, py: 1.25 }}>
            <Typography variant="caption" color="text.secondary">
              Current price: <Box component="b">₹{current}</Box>. A new price applies to orders placed after you save.
              Orders already placed keep the amount they were bought at, in admin and in the customer&apos;s account.
            </Typography>
          </Box>
        </>
      )}
    </DsCard>
  );
};

/** QR Config: sticker price and call limits for the QR Calling product. */
const QrSettingsPageBody = () => (
  <Box sx={{ p: 3 }}>
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
      <Box sx={{
        width: 40, height: 40, borderRadius: 1.5,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        bgcolor: 'action.hover', color: 'text.secondary',
      }}>
        <SlidersHorizontal size={18} />
      </Box>
      <PageHeader
        title="QR Config"
        subtitle="Sticker price and scan-to-call limits. Changes apply from the next order or call."
      />
    </Stack>
    <Box sx={{ maxWidth: 960 }}>
      <StickerPriceSetting />
      <CallLimitsSetting />
    </Box>
  </Box>
);

export default function QrSettingsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <QrSettingsPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
