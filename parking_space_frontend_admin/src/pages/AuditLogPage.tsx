import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { usePage, type PageInfo } from '@/components/Pagination';
import { History, Search } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  TextField, Select, StatusChip, DataTable, type ColumnDef,
  Stack, Box, Typography, Modal,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';

interface AuditLogRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: string | null;
  createdAt: string;
  actor: { fullName: string; email: string } | null;
}

const fmtDateTime = (d: string) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const humanizeAction = (action: string) =>
  action.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Every admin action across the app writes a row to AuditLog. This is the one
 * place to read them back.
 */
const AuditLogPageBody = () => {
  const [q, setQ] = useState('');
  const [qInput, setQInput] = useState('');
  const [entity, setEntity] = useState('');
  const [metadataRow, setMetadataRow] = useState<AuditLogRow | null>(null);

  const { data: entities } = useQuery<{ items: string[] }>({
    queryKey: ['admin-audit-entities'],
    queryFn: async () => (await api.get('/admin/audit-logs/entities')).data,
  });

  const [page, setPage] = usePage([q, entity]);
  const [pageSize, setPageSize] = useState(15);
  const { data, isLoading } = useQuery<{ items: AuditLogRow[] } & PageInfo>({
    queryKey: ['admin-audit-logs', q, entity, page, pageSize],
    queryFn: async () => (await api.get('/admin/audit-logs', {
      params: { page, pageSize, q: q || undefined, entity: entity || undefined },
    })).data,
    placeholderData: keepPreviousData,
  });
  const items = data?.items ?? [];

  const columns: readonly ColumnDef<AuditLogRow>[] = [
    {
      key: 'when', header: 'When',
      render: (r) => (
        <Typography variant="caption" color="text.disabled" sx={{ whiteSpace: 'nowrap' }}>
          {fmtDateTime(r.createdAt)}
        </Typography>
      ),
    },
    {
      key: 'actor', header: 'Actor',
      render: (r) =>
        r.actor ? (
          <Box>
            <Typography variant="body2" fontWeight={600}>{r.actor.fullName}</Typography>
            <Typography variant="caption" color="text.disabled">{r.actor.email}</Typography>
          </Box>
        ) : (
          <Typography variant="caption" color="text.disabled">System</Typography>
        ),
    },
    {
      key: 'action', header: 'Action',
      render: (r) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{humanizeAction(r.action)}</Typography>
          <Typography variant="caption" color="text.disabled" sx={{ fontFamily: 'monospace' }}>
            {r.action}
          </Typography>
        </Box>
      ),
    },
    {
      key: 'entity', header: 'Entity',
      render: (r) => (
        <Box>
          <StatusChip tone="neutral" label={r.entity} />
          {r.entityId && (
            <Typography variant="caption" color="text.disabled" sx={{ fontFamily: 'monospace', display: 'block', mt: 0.25 }}>
              {r.entityId}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      key: 'metadata', header: '', align: 'right',
      render: (r) => r.metadata ? (
        <DsButton
          size="small" variant="text" tone="neutral"
          onClick={(e) => { e.stopPropagation(); setMetadataRow(r); }}
        >
          View data
        </DsButton>
      ) : null,
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
        <Box sx={{
          width: 40, height: 40, borderRadius: 1.5,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: 'action.hover', color: 'text.secondary',
        }}>
          <History size={18} />
        </Box>
        <PageHeader
          title="Audit Log"
          subtitle="Every admin action, who did it, and when."
        />
      </Stack>

      <DsCard sx={{ mb: 2.5 }}>
        <Stack direction="row" spacing={1.5} flexWrap="wrap" alignItems="center">
          <Box component="form" onSubmit={(e) => { e.preventDefault(); setQ(qInput.trim()); }}
            sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
          >
            <TextField
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search actor, action, entity id..."
              sx={{ width: 288 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
              }}
            />
            <DsButton type="submit" variant="outline" tone="neutral" size="small">Search</DsButton>
            {q && (
              <DsButton
                type="button" variant="text" tone="neutral" size="small"
                onClick={() => { setQ(''); setQInput(''); }}
              >
                Clear
              </DsButton>
            )}
          </Box>

          <Select
            value={entity}
            onChange={(v) => setEntity(String(v))}
            sx={{ width: 192 }}
            options={[
              { value: '', label: 'All entities' },
              ...(entities?.items ?? []).map((e) => ({ value: e, label: e })),
            ]}
          />
        </Stack>
      </DsCard>

      <DsCard disableContentPadding>
        <DataTable
          rows={items}
          rowKey={(r) => r.id}
          columns={columns}
          loading={isLoading}
          emptyText="No matching audit log entries."
          flush
          pagination={{
            page: page - 1,
            pageSize,
            total: data?.total ?? 0,
            onPageChange: (p) => setPage(p + 1),
            onPageSizeChange: (s) => setPageSize(s),
          }}
        />
      </DsCard>

      <Modal
        open={!!metadataRow}
        onClose={() => setMetadataRow(null)}
        title="Audit entry details"
        subtitle={metadataRow ? humanizeAction(metadataRow.action) : undefined}
        maxWidth="md"
      >
        {metadataRow?.metadata && (
          <Box
            component="pre"
            sx={{
              bgcolor: 'action.hover',
              borderRadius: 1.5,
              p: 1.5,
              fontSize: '0.75rem',
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              overflow: 'auto',
              maxHeight: 480,
            }}
          >
            {(() => {
              try { return JSON.stringify(JSON.parse(metadataRow.metadata!), null, 2); }
              catch { return metadataRow.metadata; }
            })()}
          </Box>
        )}
      </Modal>
    </Box>
  );
};

export const AuditLogPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AuditLogPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
