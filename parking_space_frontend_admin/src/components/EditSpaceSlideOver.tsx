/**
 * EditSpaceSlideOver — quick-edit panel for parking space basic fields.
 * Slides in from the right; closes on backdrop click, Esc, or Cancel.
 *
 * Edits: name, description, addressLine, area, city, state, pincode.
 * For image/amenity/map-coordinate editing, link to the full SpaceEditPage.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, ExternalLink } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  SidePanel, Button as DsButton, FormRow, TextField,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';

interface SpaceShape {
  id: string;
  name?: string;
  description?: string;
  addressLine?: string;
  landmark?: string;
  area?: string;
  district?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

interface Props {
  space: SpaceShape;
  onClose: () => void;
  onSaved?: () => void;
}

const EditSpaceSlideOverBody = ({ space, onClose, onSaved }: Props) => {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name:        space.name        ?? '',
    description: space.description ?? '',
    addressLine: space.addressLine ?? '',
    landmark:    space.landmark    ?? '',
    area:        space.area        ?? '',
    district:    space.district    ?? '',
    city:        space.city        ?? '',
    state:       space.state       ?? '',
    pincode:     space.pincode     ?? '',
  });

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/spaces/${space.id}`, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendor-details'] });
      qc.invalidateQueries({ queryKey: ['admin-spaces'] });
      qc.invalidateQueries({ queryKey: ['admin-space', space.id] });
      onSaved?.();
      onClose();
    },
  });

  const set = <K extends keyof typeof form>(key: K) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  return (
    <SidePanel
      open
      onClose={onClose}
      width={460}
      title="Edit Parking Space"
      subtitle={space.name}
      footer={
        <Stack direction="row" spacing={1.5} justifyContent="flex-end">
          <DsButton variant="text" tone="neutral" onClick={onClose} disabled={save.isPending}>
            Cancel
          </DsButton>
          <DsButton
            startIcon={<Save size={14} />}
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save Changes
          </DsButton>
        </Stack>
      }
    >
      <Stack spacing={2}>
        <FormRow label="Space Name" required>
          <TextField fullWidth value={form.name} onChange={(e) => set('name')(e.target.value)}
            placeholder="e.g. Brigade Road Parking" />
        </FormRow>

        <FormRow label="Description">
          <TextField
            fullWidth multiline rows={3}
            value={form.description}
            onChange={(e) => set('description')(e.target.value)}
            placeholder="Optional, visible to customers"
          />
        </FormRow>

        <FormRow label="Address Line" required>
          <TextField fullWidth value={form.addressLine}
            onChange={(e) => set('addressLine')(e.target.value)}
            placeholder="Street, building" />
        </FormRow>

        <FormRow label="Landmark">
          <TextField fullWidth value={form.landmark}
            onChange={(e) => set('landmark')(e.target.value)}
            placeholder="e.g. Near City Mall" />
        </FormRow>

        <FormRow label="Area / Locality">
          <TextField fullWidth value={form.area}
            onChange={(e) => set('area')(e.target.value)}
            placeholder="e.g. Indiranagar" />
        </FormRow>

        <Grid container spacing={2}>
          <Grid item xs={6}>
            <FormRow label="City / Town" required>
              <TextField fullWidth value={form.city}
                onChange={(e) => set('city')(e.target.value)}
                placeholder="e.g. Rajahmundry" />
            </FormRow>
          </Grid>
          <Grid item xs={6}>
            <FormRow label="District">
              <TextField fullWidth value={form.district}
                onChange={(e) => set('district')(e.target.value)}
                placeholder="e.g. East Godavari" />
            </FormRow>
          </Grid>
        </Grid>

        <FormRow label="State" required>
          <TextField fullWidth value={form.state}
            onChange={(e) => set('state')(e.target.value)} />
        </FormRow>

        <FormRow label="Pincode" required>
          <TextField
            sx={{ width: 160 }}
            value={form.pincode}
            onChange={(e) => set('pincode')(e.target.value)}
          />
        </FormRow>

        {save.isError && (
          <Box sx={{
            border: '1px solid', borderColor: 'error.light',
            bgcolor: 'rgba(225,29,72,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
          }}>
            <Typography variant="caption" color="error.dark">
              Failed to save changes. Check the fields and try again.
            </Typography>
          </Box>
        )}

        {/* Advanced editor link */}
        <Box sx={{
          border: '1px solid', borderColor: 'divider',
          bgcolor: 'action.hover', borderRadius: 1.5, px: 1.5, py: 1.25,
        }}>
          <Typography variant="caption" fontWeight={600} color="text.secondary" display="block">
            Need to edit images, amenities, or map coordinates?
          </Typography>
          <Typography
            component="a"
            href={`/spaces/${space.id}/edit`}
            target="_blank"
            rel="noreferrer"
            variant="caption"
            color="primary.main"
            sx={{ mt: 0.5, display: 'inline-flex', alignItems: 'center', gap: 0.5, '&:hover': { textDecoration: 'underline' } }}
          >
            Open full editor in new tab <ExternalLink size={12} />
          </Typography>
        </Box>
      </Stack>
    </SidePanel>
  );
};

export const EditSpaceSlideOver = (props: Props) => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <EditSpaceSlideOverBody {...props} />
    </ToastProvider>
  </DesignSystemProvider>
);
