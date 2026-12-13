/**
 * EditSpaceSlideOver — quick-edit panel for parking space basic fields.
 * Slides in from the right; closes on backdrop click, Esc, or Cancel.
 *
 * Edits every field the Details expander displays: name, description,
 * addressLine, landmark, area, district, city, state, pincode, latitude,
 * longitude. For images, use the full-page editor link in the footer.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, ExternalLink, MapPin, CheckCircle2 } from 'lucide-react';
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
  latitude?: number | string | null;
  longitude?: number | string | null;
}

// Pull a `lat,long` pair out of whatever the admin pasted.
//
// Priority order (chosen deliberately after real-world testing):
//   1. The LAST `!3d/!4d` pair in `data=...` — this is the authoritative
//      place pin with full decimal precision. Place URLs may carry
//      several `!3d/!4d` substrings (nested references to earlier places
//      in the session); the final one is always the actual pin, so we
//      use matchAll and keep the last match. `@lat,long` gets snapped
//      to the viewport centre and is typically less precise.
//   2. `@lat,long` fallback — used when the URL has no `data=...!3d/!4d`
//      block (older / simpler Maps URLs).
//   3. `?q=`, `?query=`, `?ll=`, `?destination=`, `?origin=`, `?center=`.
//   4. A trailing `/lat,long` segment (direction / embed URLs).
//   5. Bare `17.001, 81.802` paste.
//
// Returns null when no coord-shaped pair is found. The regex requires a
// decimal point to avoid matching unrelated integer pairs in the URL.
const extractCoordsFromMapsUrl = (url: string): { lat: string; lng: string } | null => {
  const s = url.trim();
  if (!s) return null;

  // 1. LAST `!3d/!4d` — authoritative place pin.
  const all3d4d = [...s.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)];
  if (all3d4d.length > 0) {
    const last = all3d4d[all3d4d.length - 1];
    return { lat: last[1], lng: last[2] };
  }

  // 2. `@lat,long` fallback.
  const atMatch = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s);
  if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };

  // 3. Common query-string spellings.
  const qMatch = /[?&](?:q|query|ll|destination|origin|center)=(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s);
  if (qMatch) return { lat: qMatch[1], lng: qMatch[2] };

  // 4. Trailing `/lat,long` segment.
  const slashMatch = /\/(-?\d+\.\d+),(-?\d+\.\d+)(?:[/?&#]|$)/.exec(s);
  if (slashMatch) return { lat: slashMatch[1], lng: slashMatch[2] };

  // 5. Bare `lat,long` paste.
  const bare = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(s);
  if (bare) return { lat: bare[1], lng: bare[2] };

  return null;
};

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
    // Keep as strings in the form so the input can be empty / in-flight;
    // coerce to numbers in the submit payload below.
    latitude:    space.latitude  != null ? String(space.latitude)  : '',
    longitude:   space.longitude != null ? String(space.longitude) : '',
  });
  const [mapsUrlDraft, setMapsUrlDraft] = useState('');
  const [mapsUrlErr, setMapsUrlErr]     = useState<string | null>(null);
  // Snapshot of the URL that was last applied, used both to reset the
  // input and to show the admin exactly which link produced the coords.
  const [mapsUrlApplied, setMapsUrlApplied] = useState<string | null>(null);

  // Parse the pasted Maps URL and, when coords are found, push them into
  // the lat/long form fields. Apply only fills the form; Save Changes
  // actually persists to the DB.
  //
  // On success we CLEAR the draft input and remember the applied URL
  // separately. This fixes the sneaky case where the admin pastes a
  // second URL on top of the first without selecting-all first: the
  // regex would otherwise match the earliest `!3d/!4d` substring (the
  // first URL's coords) and silently "ignore" the new paste.
  const applyMapsUrl = (raw: string): boolean => {
    const coords = extractCoordsFromMapsUrl(raw);
    if (!coords) {
      setMapsUrlApplied(null);
      setMapsUrlErr(
        "Couldn't find coordinates in that link. Open the pin in Google Maps, copy the full URL from the address bar (it should contain '@lat,long' or '!3d<lat>!4d<lng>'), and paste it here — short 'maps.app.goo.gl' share links don't contain the coords.",
      );
      return false;
    }
    const { lat, lng } = coords;
    setForm((f) => ({ ...f, latitude: lat, longitude: lng }));
    setMapsUrlErr(null);
    setMapsUrlApplied(raw.trim());
    // Reset the input so the next paste starts clean and can't be
    // concatenated onto the previous URL.
    setMapsUrlDraft('');
    return true;
  };

  // Last request payload + response — surfaced in the UI so the admin
  // can see exactly what got sent/stored without needing devtools.
  const [saveInfo, setSaveInfo] = useState<{
    sentLat?: number;
    sentLng?: number;
    savedLat?: number | string | null;
    savedLng?: number | string | null;
    err?: string;
  } | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      const { latitude, longitude, ...rest } = form;
      const lat = latitude.trim();
      const lng = longitude.trim();
      const payload: Record<string, unknown> = { ...rest };
      if (lat !== '') payload.latitude  = Number(lat);
      if (lng !== '') payload.longitude = Number(lng);
      // Devtools-friendly snapshot of what we're about to send.
      // eslint-disable-next-line no-console
      console.log('[EditSpaceSlideOver] PATCH payload', payload);
      const res = await api.patch(`/admin/spaces/${space.id}`, payload);
      // eslint-disable-next-line no-console
      console.log('[EditSpaceSlideOver] server response', res.data);
      return {
        sentLat: typeof payload.latitude  === 'number' ? payload.latitude  : undefined,
        sentLng: typeof payload.longitude === 'number' ? payload.longitude : undefined,
        saved: res.data,
      };
    },
    onSuccess: ({ sentLat, sentLng, saved }) => {
      setSaveInfo({
        sentLat,
        sentLng,
        savedLat: saved?.latitude ?? null,
        savedLng: saved?.longitude ?? null,
      });
      // Invalidate by prefix only (no id). The URL carries the display ID
      // (`SP0018`) so the cache is keyed as `['space-details', 'SP0018']`,
      // while the mutation has the CUID `space.id` on hand — the two never
      // match on an exact-key invalidate and the view keeps showing the
      // old values. Prefix invalidation covers both variants.
      qc.invalidateQueries({ queryKey: ['vendor-details'] });
      qc.invalidateQueries({ queryKey: ['admin-spaces'] });
      qc.invalidateQueries({ queryKey: ['admin-space'] });
      qc.invalidateQueries({ queryKey: ['space-details'] });
      onSaved?.();
      // Stay open briefly so the admin can see the "saved" readout, then
      // close. Keep the stable close behavior under feature-parity with
      // the previous flow by using a short timeout.
      setTimeout(onClose, 1800);
    },
    onError: (e: any) => {
      setSaveInfo({
        err: e?.response?.data?.error?.message
          ?? e?.response?.data?.message
          ?? e?.message
          ?? 'Unknown error',
      });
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

        {/* ── Map location ──────────────────────────────────────────────── */}
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
          <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
            <MapPin size={14} />
            <Typography variant="caption" fontWeight={700}
              sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.65rem', color: 'text.secondary' }}
            >
              Map Location
            </Typography>
          </Stack>

          <FormRow
            label="Paste Google Maps link (optional helper)"
            hint="Paste a full Google Maps URL here and click Apply. Short 'maps.app.goo.gl' share links don't carry the coords — use the full URL from your browser address bar instead."
          >
            <Stack direction="row" spacing={1} alignItems="stretch">
              <TextField
                fullWidth
                value={mapsUrlDraft}
                onChange={(e) => {
                  setMapsUrlDraft(e.target.value);
                  setMapsUrlErr(null);
                  // Keep the previous "Applied" banner visible until the
                  // admin actually clicks Apply again — they just pasted
                  // a new URL, so dismissing it as they type would be
                  // visually jittery.
                }}
                placeholder="https://www.google.com/maps/..."
              />
              <DsButton
                type="button"
                variant="solid" tone="primary"
                disabled={mapsUrlDraft.trim() === ''}
                onClick={() => applyMapsUrl(mapsUrlDraft)}
              >
                Apply
              </DsButton>
            </Stack>
          </FormRow>

          {/* Prominent result banner — success/error rendered the same way so
              the admin can't miss which one just happened. Shows the URL
              that was parsed so the admin can confirm the right link was
              applied (vs an older one left over in the input). */}
          {mapsUrlApplied && (
            <Box sx={{
              mt: 1, borderRadius: 1.5, border: '1px solid',
              borderColor: 'success.light',
              bgcolor: 'rgba(16,185,129,0.08)', px: 1.5, py: 1,
            }}>
              <Stack direction="row" alignItems="flex-start" spacing={0.75}>
                <CheckCircle2 size={14} color="var(--mui-palette-success-main, #10b981)" style={{ marginTop: 2 }} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="caption" fontWeight={700} color="success.dark" display="block">
                    Applied: {form.latitude}, {form.longitude}
                  </Typography>
                  <Typography variant="caption" color="success.dark" display="block"
                    sx={{ wordBreak: 'break-all', opacity: 0.8 }}
                  >
                    From URL: {mapsUrlApplied.length > 90 ? `${mapsUrlApplied.slice(0, 90)}…` : mapsUrlApplied}
                  </Typography>
                  <Typography variant="caption" color="success.dark" display="block" sx={{ mt: 0.25 }}>
                    Lat/long below are updated. Click <strong>Save Changes</strong> at the bottom to persist.
                  </Typography>
                </Box>
              </Stack>
            </Box>
          )}
          {mapsUrlErr && (
            <Box sx={{
              mt: 1, borderRadius: 1.5, border: '1px solid',
              borderColor: 'error.light',
              bgcolor: 'rgba(225,29,72,0.08)', px: 1.5, py: 1,
            }}>
              <Typography variant="caption" fontWeight={600} color="error.dark" display="block">
                Couldn't find coordinates in that URL.
              </Typography>
              <Typography variant="caption" color="error.dark" display="block" sx={{ mt: 0.25 }}>
                {mapsUrlErr}
              </Typography>
            </Box>
          )}

          <Box sx={{ mt: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <FormRow label="Latitude">
                  <TextField
                    fullWidth
                    value={form.latitude}
                    onChange={(e) => set('latitude')(e.target.value)}
                    placeholder="17.0005"
                    inputProps={{ inputMode: 'decimal' }}
                  />
                </FormRow>
              </Grid>
              <Grid item xs={6}>
                <FormRow label="Longitude">
                  <TextField
                    fullWidth
                    value={form.longitude}
                    onChange={(e) => set('longitude')(e.target.value)}
                    placeholder="81.8040"
                    inputProps={{ inputMode: 'decimal' }}
                  />
                </FormRow>
              </Grid>
            </Grid>
          </Box>

          {/* Preview current coords on Maps so the admin can verify before saving. */}
          {form.latitude.trim() !== '' && form.longitude.trim() !== '' && (
            <Typography
              component="a"
              href={`https://www.google.com/maps/search/?api=1&query=${form.latitude.trim()},${form.longitude.trim()}`}
              target="_blank" rel="noreferrer"
              variant="caption"
              color="primary.main"
              sx={{ mt: 0.5, display: 'inline-flex', alignItems: 'center', gap: 0.5, '&:hover': { textDecoration: 'underline' } }}
            >
              Preview current coords on Google Maps <ExternalLink size={12} />
            </Typography>
          )}
        </Box>

        {/* Save-response readout — shows exactly what the backend stored
            (or exactly why it refused) so the admin can confirm the new
            coords actually landed in the DB. */}
        {saveInfo && !saveInfo.err && (
          <Box sx={{
            border: '1px solid', borderColor: 'success.light',
            bgcolor: 'rgba(16,185,129,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
          }}>
            <Typography variant="caption" fontWeight={700} color="success.dark" display="block">
              Saved ✓
            </Typography>
            <Typography variant="caption" color="success.dark" display="block" sx={{ mt: 0.25 }}>
              Sent to server: lat {saveInfo.sentLat ?? '(unchanged)'}, lng {saveInfo.sentLng ?? '(unchanged)'}
            </Typography>
            <Typography variant="caption" color="success.dark" display="block">
              DB now holds: lat {String(saveInfo.savedLat ?? '—')}, lng {String(saveInfo.savedLng ?? '—')}
            </Typography>
          </Box>
        )}
        {saveInfo?.err && (
          <Box sx={{
            border: '1px solid', borderColor: 'error.light',
            bgcolor: 'rgba(225,29,72,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
          }}>
            <Typography variant="caption" fontWeight={700} color="error.dark" display="block">
              Save failed
            </Typography>
            <Typography variant="caption" color="error.dark" display="block" sx={{ mt: 0.25, wordBreak: 'break-word' }}>
              {saveInfo.err}
            </Typography>
          </Box>
        )}

        {/* Advanced editor link */}
        <Box sx={{
          border: '1px solid', borderColor: 'divider',
          bgcolor: 'action.hover', borderRadius: 1.5, px: 1.5, py: 1.25,
        }}>
          <Typography variant="caption" fontWeight={600} color="text.secondary" display="block">
            Need to edit images or amenities?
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
