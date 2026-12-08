import type { ReactNode } from 'react';
import { Pencil, PlusCircle, MinusCircle } from 'lucide-react';
import {
  StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography,
} from '@ps/ui/mui';

/**
 * Shared current-vs-requested change view, used for both space edits
 * (pendingData) and vendor profile edits (pendingProfileData).
 */
type Kind = 'added' | 'removed' | 'updated';
export type ChangeRow = { key: string; label: string; current: unknown; requested: unknown; kind: Kind };

const norm = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

/** Build the list of changed fields from a pending-JSON blob + a current-value resolver. */
export const computeChanges = (
  pendingJson: string | null | undefined,
  current: (key: string) => unknown,
  labels: Record<string, string>,
): ChangeRow[] => {
  if (!pendingJson) return [];
  let pending: Record<string, unknown>;
  try { pending = JSON.parse(pendingJson); } catch { return []; }
  return Object.keys(pending)
    .filter((k) => norm(current(k)) !== norm(pending[k]))
    .map((k) => {
      const cur = current(k);
      const req = pending[k];
      const kind: Kind = norm(cur) === '' ? 'added' : norm(req) === '' ? 'removed' : 'updated';
      return { key: k, label: labels[k] ?? k, current: cur, requested: req, kind };
    });
};

/** Diff two field snapshots (prev → next), returning only the changed fields. */
export const diffObjects = (
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
  labels: Record<string, string>,
): ChangeRow[] =>
  Object.keys(next)
    .filter((k) => k in labels && norm(prev[k]) !== norm(next[k]))
    .map((k) => {
      const cur = prev[k];
      const req = next[k];
      const kind: Kind = norm(cur) === '' ? 'added' : norm(req) === '' ? 'removed' : 'updated';
      return { key: k, label: labels[k] ?? k, current: cur, requested: req, kind };
    });

const KIND_META: Record<Kind, { label: string; tone: 'success' | 'danger' | 'warning'; Icon: typeof Pencil }> = {
  added:   { label: 'Added',   tone: 'success', Icon: PlusCircle },
  removed: { label: 'Removed', tone: 'danger',  Icon: MinusCircle },
  updated: { label: 'Updated', tone: 'warning', Icon: Pencil },
};

const KindBadge = ({ kind }: { kind: Kind }) => {
  const m = KIND_META[kind];
  return (
    <StatusChip
      tone={m.tone}
      label={
        <Stack direction="row" alignItems="center" spacing={0.5} component="span">
          <m.Icon size={10} /> {m.label}
        </Stack>
      }
    />
  );
};

export const ChangeTable = ({
  rows,
  title,
  submittedAt,
  footerNote,
  formatValue,
}: {
  rows: ChangeRow[];
  title: string;
  submittedAt?: string | null;
  footerNote?: string;
  formatValue?: (key: string, value: unknown) => ReactNode | undefined;
}) => {
  const show = (key: string, v: unknown): ReactNode => {
    const f = formatValue?.(key, v);
    if (f !== undefined) return f;
    const s = norm(v);
    return s === '' ? '-' : s;
  };
  const submitted = submittedAt
    ? new Date(submittedAt).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      })
    : null;

  const columns: readonly ColumnDef<ChangeRow>[] = [
    {
      key: 'field', header: 'Field',
      render: (r) => <Typography variant="body2" fontWeight={600}>{r.label}</Typography>,
    },
    {
      key: 'current', header: 'Current value',
      render: (r) => <Typography variant="body2" color="text.secondary">{show(r.key, r.current)}</Typography>,
    },
    {
      key: 'requested', header: 'Requested value',
      render: (r) => (
        <Typography variant="body2" fontWeight={700} color="primary.dark">
          {show(r.key, r.requested)}
        </Typography>
      ),
    },
    {
      key: 'kind', header: '',
      render: (r) => <KindBadge kind={r.kind} />,
    },
  ];

  return (
    <Box sx={{
      borderTop: '1px solid',
      borderColor: 'primary.light',
      bgcolor: 'rgba(47,102,255,0.04)',
      px: 2, py: 1.5,
    }}>
      <Stack direction="row" flexWrap="wrap" alignItems="center" spacing={1} sx={{ mb: 1 }}>
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <Pencil size={14} color="var(--mui-palette-primary-dark, #1e40af)" />
          <Typography variant="caption" fontWeight={700} color="primary.dark">
            {title} ({rows.length} field{rows.length === 1 ? '' : 's'})
          </Typography>
        </Stack>
        {submitted && (
          <Typography variant="caption" color="primary.dark" sx={{ opacity: 0.7 }}>
            · submitted {submitted}
          </Typography>
        )}
      </Stack>

      {rows.length === 0 ? (
        <Typography variant="caption" color="text.secondary">Resubmitted with no field changes.</Typography>
      ) : (
        <Box sx={{ borderRadius: 1.5, border: '1px solid', borderColor: 'primary.light', bgcolor: 'background.paper', overflow: 'hidden' }}>
          <DataTable
            rows={rows}
            rowKey={(r) => r.key}
            columns={columns}
            flush
          />
        </Box>
      )}

      {footerNote && (
        <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
          {footerNote}
        </Typography>
      )}
    </Box>
  );
};
