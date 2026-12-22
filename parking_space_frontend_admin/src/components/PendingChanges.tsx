import { ChangeTable, diffObjects } from '@/components/ChangeTable';
import { Stack, Box, Typography, StatusChip } from '@ps/ui/mui';

/**
 * Current-vs-requested diff for a space's pending edits. Edits are stored as a
 * LIST on `space.pendingData` (each entry = the full field snapshot the vendor
 * submitted), so multiple un-approved requests accumulate. We render one diff
 * section per request so the admin sees every submission, not just the latest.
 *
 * Note: amenities and photos are applied live (not queued), so they aren't part
 * of this approval diff.
 */
const FIELD_LABELS: Record<string, string> = {
  name:        'Space Name',
  description: 'Description',
  addressLine: 'Street Address',
  landmark:    'Landmark',
  area:        'Area / Locality',
  district:    'District',
  city:        'City',
  state:       'State',
  pincode:     'Pincode',
  latitude:    'Latitude',
  longitude:   'Longitude',
};

type EditRequest = { data: Record<string, unknown>; submittedAt: string };

const parseRequests = (pendingData: unknown): EditRequest[] => {
  if (!pendingData || typeof pendingData !== 'string') return [];
  try {
    const parsed = JSON.parse(pendingData);
    if (Array.isArray(parsed)) return parsed.filter((e) => e && typeof e === 'object' && e.data);
    if (parsed && typeof parsed === 'object') return [{ data: parsed, submittedAt: '' }];
  } catch { /* ignore */ }
  return [];
};

export const PendingChanges = ({ space, requestedBy }: { space: any; requestedBy?: string }) => {
  const requests = parseRequests(space?.pendingData);
  if (requests.length === 0) return null;

  const live: Record<string, unknown> = Object.fromEntries(
    Object.keys(FIELD_LABELS).map((k) => [k, space[k]]),
  );
  const multiple = requests.length > 1;

  return (
    <Box sx={{ p: 2 }}>
      <Stack
        direction="row" flexWrap="wrap" alignItems="center"
        useFlexGap
        gap={1.5}
        sx={{
          borderRadius: 1.5,
          border: '1px solid', borderColor: 'warning.light',
          bgcolor: 'rgba(245,158,11,0.08)',
          px: 2, py: 1.25,
          mb: 2,
        }}
      >
        <Box sx={{
          borderRadius: 999,
          bgcolor: 'warning.main', color: '#fff',
          px: 1.25, py: 0.5, fontSize: '0.75rem', fontWeight: 700,
          lineHeight: 1.2,
        }}>
          {requests.length} Pending Change{requests.length === 1 ? '' : 's'}
        </Box>
        {requestedBy && (
          <Typography variant="caption" color="warning.dark" sx={{ fontSize: '0.8rem' }}>
            Requested by <Box component="span" sx={{ fontWeight: 700 }}>{requestedBy}</Box>
          </Typography>
        )}
        <Box sx={{ ml: 'auto' }}>
          <StatusChip tone="warning" label="Awaiting review" />
        </Box>
      </Stack>

      {requests.map((req, i) => {
        const prev = i === 0 ? live : requests[i - 1].data;
        const rows = diffObjects(prev, req.data, FIELD_LABELS);
        if (rows.length === 0) return null;
        return (
          <ChangeTable
            key={i}
            rows={rows}
            title={multiple ? `Change request #${i + 1}` : 'Requested changes, review before approving'}
            submittedAt={req.submittedAt || space.updatedAt}
            footerNote={
              i === requests.length - 1
                ? "Amenities and photos are applied immediately and aren't part of this approval."
                : undefined
            }
          />
        );
      })}
    </Box>
  );
};
