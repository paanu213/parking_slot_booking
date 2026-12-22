import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban, Check, Clock, Copy, Download, FileText, Layers, Plus, Printer, QrCode, Search, Unlink,
} from 'lucide-react';
import QRCodeLib from 'qrcode';
import JSZip from 'jszip';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, TextField, Select, FormRow, Modal,
  StatCard as DsStatCard, DataTable, type ColumnDef,
  Stack, Box, Typography, Grid, Tabs, Tab,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { statusTone, statusLabel, fmtDateTime, errMsg } from '@/lib/qrCallingFormat';

interface BatchRow {
  id: string; label: string; quantity: number; note: string | null;
  printedAt: string | null; createdAt: string;
  unclaimed: number; claimed: number; disabled: number;
}

interface StickerRow {
  id: string; token: string; url: string;
  status: 'UNCLAIMED' | 'CLAIMED' | 'DISABLED';
  batchLabel: string; plate: string | null; ownerEmail: string | null;
  claimedAt: string | null; disabledReason?: string | null; createdAt: string;
}

const STICKER_STATUS = ['UNCLAIMED', 'CLAIMED', 'DISABLED'] as const;

const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '');
const PREVIEW_LIMIT = 120;

type Usage = 'USED' | 'DISPATCHED' | 'UNUSED' | 'DISABLED';
interface BatchToken {
  token: string;
  url: string;
  usage: Usage;
  linkedAt: string | null;
  dispatchedAt: string | null;
  customer: { name: string; email: string; mobile: string } | null;
  vehicle: { plate: string; type: 'CAR' | 'BIKE' } | null;
}

const USAGE_META: Record<Usage, { label: string; tone: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  USED:       { label: 'Used',       tone: 'success' },
  DISPATCHED: { label: 'Dispatched', tone: 'warning' },
  UNUSED:     { label: 'Unused',     tone: 'neutral' },
  DISABLED:   { label: 'Disabled',   tone: 'danger'  },
};
const USAGE_FILTERS: ('ALL' | Usage)[] = ['ALL', 'USED', 'DISPATCHED', 'UNUSED', 'DISABLED'];

const BatchQrModal = ({ batch, onClose }: { batch: { id: string; label: string }; onClose: () => void }) => {
  const [usageFilter, setUsageFilter] = useState<'ALL' | Usage>('ALL');
  const { data, isLoading } = useQuery<{ items: BatchToken[]; counts: Partial<Record<Usage, number>> }>({
    queryKey: ['admin-qr-batch-tokens', batch.id],
    queryFn: async () => (await api.get(`/admin/qr/batches/${batch.id}/tokens`)).data,
  });
  const items = data?.items ?? [];
  const counts = data?.counts ?? {};
  const shownItems = usageFilter === 'ALL' ? items : items.filter((it) => it.usage === usageFilter);

  const [pngByToken, setPngByToken] = useState<Map<string, string>>(new Map());
  const [rendered, setRendered] = useState(0);
  const [busy, setBusy] = useState<null | string>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const copyToken = (token: string) => {
    navigator.clipboard.writeText(token).then(() => {
      setCopiedToken(token);
      setTimeout(() => setCopiedToken((t) => (t === token ? null : t)), 1500);
    });
  };

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    (async () => {
      const map = new Map<string, string>();
      for (let i = 0; i < items.length; i++) {
        if (cancelled) return;
        map.set(items[i].token, await QRCodeLib.toDataURL(items[i].url, { width: 260, margin: 1 }));
        if (i % 25 === 0) { setRendered(i); await new Promise((r) => setTimeout(r, 0)); }
      }
      if (!cancelled) { setPngByToken(map); setRendered(items.length); }
    })();
    return () => { cancelled = true; };
  }, [items]);

  const allReady = pngByToken.size === items.length && items.length > 0;

  const downloadZip = async () => {
    setBusy('zip');
    const zip = new JSZip();
    for (const [token, dataUrl] of pngByToken) zip.file(`${token}.png`, dataUrl.split(',')[1], { base64: true });
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `qr-${slug(batch.label) || batch.id}.zip`; a.click();
    URL.revokeObjectURL(url);
    setBusy(null);
  };

  const printSheet = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const cells = items
      .map((it) => `<figure><img src="${pngByToken.get(it.token) ?? ''}" /><figcaption>${it.token}</figcaption></figure>`)
      .join('');
    w.document.write(`<!doctype html><title>QR, ${batch.label}</title><style>
      body{font-family:system-ui,sans-serif;margin:16px}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
      figure{margin:0;text-align:center;break-inside:avoid}
      img{width:100%;max-width:180px}
      figcaption{font:11px/1.3 ui-monospace,monospace;word-break:break-all;margin-top:4px}
      @media print{@page{margin:10mm}}
    </style><h3>${batch.label}, ${items.length} codes</h3><div class="grid">${cells}</div>
    <script>window.onload=()=>{window.focus();window.print()}</script>`);
    w.document.close();
  };

  return (
    <Modal
      open onClose={onClose}
      maxWidth="md"
      title={
        <Box>
          <Typography variant="subtitle2" fontWeight={700}>QR codes, {batch.label}</Typography>
          <Typography variant="caption" color="text.disabled">
            {isLoading ? 'Loading...' : `${items.length} codes`}
            {!isLoading && !allReady && items.length > 0 && ` · rendering ${rendered}/${items.length}`}
          </Typography>
        </Box>
      }
      footer={
        <Stack direction="row" spacing={1} justifyContent="flex-end" width="100%">
          <DsButton
            size="small"
            startIcon={<Download size={14} />}
            disabled={!allReady || busy === 'zip'}
            onClick={downloadZip}
          >
            {busy === 'zip' ? 'Zipping...' : 'Download all (PNG ZIP)'}
          </DsButton>
          <DsButton
            variant="outline" tone="neutral" size="small"
            startIcon={<Printer size={14} />}
            disabled={!allReady}
            onClick={printSheet}
          >
            Print sheet
          </DsButton>
        </Stack>
      }
    >
      <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ mb: 2 }}>
        {USAGE_FILTERS.map((f) => {
          const n = f === 'ALL' ? items.length : counts[f] ?? 0;
          const active = usageFilter === f;
          return (
            <DsButton
              key={f}
              size="small"
              variant={active ? 'solid' : 'outline'}
              tone={active ? 'primary' : 'neutral'}
              onClick={() => setUsageFilter(f)}
            >
              {f === 'ALL' ? 'All' : USAGE_META[f].label} · {n}
            </DsButton>
          );
        })}
      </Stack>

      {shownItems.length === 0 && !isLoading && (
        <Typography variant="body2" color="text.disabled" align="center" sx={{ py: 4 }}>
          No codes in this group.
        </Typography>
      )}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' } }}>
        {shownItems.slice(0, PREVIEW_LIMIT).map((it) => {
          const png = pngByToken.get(it.token);
          return (
            <Box key={it.token}
              sx={{
                borderRadius: 1.5, p: 1, textAlign: 'center',
                border: '1px solid',
                borderColor: it.usage === 'USED' ? 'success.light' : 'divider',
              }}
            >
              <StatusChip tone={USAGE_META[it.usage].tone} label={USAGE_META[it.usage].label} />
              {png
                ? <Box component="img" src={png} alt={it.token} sx={{ display: 'block', mx: 'auto', mt: 1, aspectRatio: '1', width: '100%', maxWidth: 150 }} />
                : <Box sx={{ mx: 'auto', mt: 1, aspectRatio: '1', width: '100%', maxWidth: 150, bgcolor: 'action.hover', borderRadius: 0.5 }} />
              }
              <Stack direction="row" alignItems="center" justifyContent="center" spacing={0.5} sx={{ mt: 0.5 }}>
                <Typography variant="caption" sx={{ fontFamily: 'monospace', fontSize: '0.625rem', color: 'text.disabled', wordBreak: 'break-all' }}>
                  {it.token}
                </Typography>
                <DsButton variant="text" tone="neutral" size="small"
                  onClick={() => copyToken(it.token)}
                  title="Copy QR code ID"
                  sx={{ minWidth: 0, p: 0.25 }}
                >
                  {copiedToken === it.token
                    ? <Check size={12} color="var(--mui-palette-success-main, #10b981)" />
                    : <Copy size={12} />}
                </DsButton>
              </Stack>
              {it.customer && (
                <Box sx={{ mt: 1, bgcolor: 'action.hover', px: 1, py: 0.75, borderRadius: 1, textAlign: 'left' }}>
                  {it.vehicle && (
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 700, display: 'block' }}>
                      {it.vehicle.plate}{' '}
                      <Typography component="span" variant="caption" color="text.disabled">
                        · {it.vehicle.type === 'BIKE' ? 'Bike' : 'Car'}
                      </Typography>
                    </Typography>
                  )}
                  <Typography variant="caption" color="text.secondary" display="block" noWrap title={it.customer.email}>
                    {it.customer.email}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block">{it.customer.mobile}</Typography>
                  <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.25 }}>
                    {it.usage === 'USED'
                      ? `Linked ${it.linkedAt ? fmtDateTime(it.linkedAt) : ''}`
                      : `Dispatched ${it.dispatchedAt ? fmtDateTime(it.dispatchedAt) : ''}, not set up yet`}
                  </Typography>
                </Box>
              )}
              {png && (
                <Box component="a" href={png} download={`${it.token}.png`}
                  sx={{ display: 'inline-block', mt: 0.25, color: 'primary.main', fontSize: '0.6875rem', fontWeight: 700, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                >
                  PNG
                </Box>
              )}
            </Box>
          );
        })}
      </Box>
      {shownItems.length > PREVIEW_LIMIT && (
        <Typography variant="caption" color="text.disabled" align="center" display="block" sx={{ mt: 2 }}>
          Showing the first {PREVIEW_LIMIT} of {shownItems.length}. Use "Download all" or "Print sheet" for the complete set.
        </Typography>
      )}
    </Modal>
  );
};

const QrBatchesPageBody = () => {
  const qc = useQueryClient();
  const [label, setLabel] = useState('');
  const [quantity, setQuantity] = useState(100);
  const [note, setNote] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [qrBatch, setQrBatch] = useState<{ id: string; label: string } | null>(null);
  const [tab, setTab] = useState<'batches' | 'lookup'>('batches');
  const [batchPage, setBatchPage] = useState(0);
  const [batchPageSize, setBatchPageSize] = useState(15);
  const [stickerPage, setStickerPage] = useState(0);
  const [stickerPageSize, setStickerPageSize] = useState(15);

  const batches = useQuery<{ items: BatchRow[] }>({
    queryKey: ['admin-qr-batches'],
    queryFn: async () => (await api.get('/admin/qr/batches')).data,
  });

  const stickers = useQuery<{ items: StickerRow[] }>({
    queryKey: ['admin-qr-stickers', q, status],
    queryFn: async () => (await api.get('/admin/qr/stickers', { params: { q: q || undefined, status: status || undefined } })).data,
    enabled: q.trim().length > 0 || status !== '',
  });

  const generate = useMutation({
    mutationFn: () => api.post('/admin/qr/batches', { label: label.trim(), quantity, note: note.trim() || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-qr-batches'] });
      setLabel(''); setNote(''); setQuantity(100);
    },
  });

  const markPrinted = useMutation({
    mutationFn: ({ id, printed }: { id: string; printed: boolean }) =>
      api.patch(`/admin/qr/batches/${id}`, { markPrinted: printed }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-qr-batches'] }),
  });

  const unbind = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => api.post(`/admin/qr/stickers/${id}/unbind`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-qr-stickers'] }),
    onError: (e) => alert(errMsg(e, 'Could not unbind this sticker')),
  });

  const toggleDisabled = useMutation({
    mutationFn: ({ id, disabled, reason }: { id: string; disabled: boolean; reason?: string }) =>
      api.patch(`/admin/qr/stickers/${id}/disable`, { disabled, reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-qr-stickers'] }),
    onError: (e) => alert(errMsg(e, 'Could not change this sticker')),
  });

  const exportCsv = async (id: string, batchLabel: string) => {
    const res = await api.get(`/admin/qr/batches/${id}/export`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qr-batch-${batchLabel.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const downloadStickerPdf = async (id: string, batchLabel: string) => {
    setPdfBusyId(id);
    try {
      const res = await api.get(`/admin/qr/batches/${id}/sticker-pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qr-stickers-${batchLabel.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setPdfBusyId(null);
    }
  };

  const batchColumns: ColumnDef<BatchRow>[] = [
    { key: 'label', header: 'Label',
      render: (b) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{b.label}</Typography>
          {b.note && <Typography variant="caption" color="text.disabled" display="block">{b.note}</Typography>}
        </Box>
      ),
    },
    { key: 'qty', header: 'Qty', render: (b) => b.quantity },
    { key: 'unclaimed', header: 'Unclaimed', render: (b) => b.unclaimed },
    { key: 'claimed', header: 'Claimed', render: (b) => b.claimed },
    { key: 'disabled', header: 'Disabled', render: (b) => b.disabled },
    { key: 'created', header: 'Created', render: (b) => <Typography variant="caption" color="text.disabled">{fmtDateTime(b.createdAt)}</Typography> },
    { key: 'printed', header: 'Printed',
      render: (b) => b.printedAt
        ? <Typography variant="caption" color="success.main">{fmtDateTime(b.printedAt)}</Typography>
        : <Typography variant="caption" color="text.disabled">-</Typography>,
    },
    { key: 'actions', header: '', align: 'right',
      render: (b) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap">
          <DsButton variant="text" tone="primary" size="small"
            startIcon={<QrCode size={12} />}
            onClick={() => setQrBatch({ id: b.id, label: b.label })}
          >
            QR codes
          </DsButton>
          <DsButton variant="text" tone="neutral" size="small"
            startIcon={<Download size={12} />}
            onClick={() => exportCsv(b.id, b.label)}
          >
            CSV
          </DsButton>
          <DsButton variant="text" tone="neutral" size="small"
            startIcon={<FileText size={12} />}
            disabled={pdfBusyId === b.id}
            onClick={() => downloadStickerPdf(b.id, b.label)}
          >
            {pdfBusyId === b.id ? 'Generating...' : 'Sticker PDF'}
          </DsButton>
          <DsButton variant="text" tone="neutral" size="small"
            startIcon={<Printer size={12} />}
            disabled={markPrinted.isPending}
            onClick={() => markPrinted.mutate({ id: b.id, printed: !b.printedAt })}
          >
            {b.printedAt ? 'Unmark' : 'Mark printed'}
          </DsButton>
        </Stack>
      ),
    },
  ];

  const stickerColumns: ColumnDef<StickerRow>[] = [
    { key: 'token', header: 'Token', render: (s) => <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{s.token}</Typography> },
    { key: 'batch', header: 'Batch', render: (s) => <Typography variant="caption" color="text.secondary">{s.batchLabel}</Typography> },
    { key: 'status', header: 'Status',
      render: (s) => (
        <Box>
          <StatusChip tone={statusTone(s.status)} label={statusLabel(s.status)} />
          {s.status === 'DISABLED' && s.disabledReason && (
            <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.25, maxWidth: 220 }}>
              {s.disabledReason}
            </Typography>
          )}
        </Box>
      ),
    },
    { key: 'bound', header: 'Bound to',
      render: (s) => s.plate
        ? <Box>
            <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>{s.plate}</Typography>
            <Typography variant="caption" color="text.disabled" display="block">{s.ownerEmail}</Typography>
          </Box>
        : <Typography color="text.disabled">-</Typography>,
    },
    { key: 'claimed', header: 'Claimed',
      render: (s) => <Typography variant="caption" color="text.disabled">{s.claimedAt ? fmtDateTime(s.claimedAt) : '-'}</Typography>,
    },
    { key: 'actions', header: '', align: 'right',
      render: (s) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          {s.status === 'CLAIMED' && (
            <DsButton variant="text" tone="danger" size="small"
              startIcon={<Unlink size={12} />}
              disabled={unbind.isPending}
              onClick={() => {
                const reason = prompt(`Unbind ${s.token} from ${s.plate}? Scans stop reaching this car until it's set up again (only by the customer of its order). Reason:`);
                if (reason !== null) unbind.mutate({ id: s.id, reason: reason.trim() || undefined });
              }}
            >
              Unbind
            </DsButton>
          )}
          <DsButton variant="text" tone="danger" size="small"
            startIcon={<Ban size={12} />}
            disabled={toggleDisabled.isPending}
            onClick={() => {
              if (s.status === 'DISABLED') { toggleDisabled.mutate({ id: s.id, disabled: false }); return; }
              const reason = prompt(s.status === 'CLAIMED'
                ? `Disable ${s.token}? ${s.plate} stops answering scans of this code. Reason:`
                : `Disable ${s.token}? It can't be set up while disabled. Reason:`);
              if (reason !== null) toggleDisabled.mutate({ id: s.id, disabled: true, reason: reason.trim() || undefined });
            }}
          >
            {s.status === 'DISABLED' ? 'Enable' : 'Disable'}
          </DsButton>
        </Stack>
      ),
    },
  ];

  const allBatches = batches.data?.items ?? [];
  const totals = allBatches.reduce(
    (acc, b) => ({ codes: acc.codes + b.quantity, claimed: acc.claimed + b.claimed, unclaimed: acc.unclaimed + b.unclaimed }),
    { codes: 0, claimed: 0, unclaimed: 0 },
  );
  const batchRows = allBatches.slice(batchPage * batchPageSize, (batchPage + 1) * batchPageSize);

  const allStickers = stickers.data?.items ?? [];
  const stickerRows = allStickers.slice(stickerPage * stickerPageSize, (stickerPage + 1) * stickerPageSize);
  const searching = !!(q.trim() || status);

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="QR Batches"
        subtitle="Print runs and individual sticker lookup/lifecycle."
      />

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v as 'batches' | 'lookup')} variant="scrollable" scrollButtons="auto">
          <Tab value="batches" label={<Stack direction="row" alignItems="center" spacing={0.75}><Layers size={15} /><span>Batches</span></Stack>} />
          <Tab value="lookup" label={<Stack direction="row" alignItems="center" spacing={0.75}><Search size={15} /><span>Find a sticker</span></Stack>} />
        </Tabs>
      </Box>

      {tab === 'batches' && (
        <Stack spacing={3}>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <DsStatCard label="Batches" value={allBatches.length} icon={<Layers size={16} />} iconTone="primary" />
            </Grid>
            <Grid item xs={6} sm={3}>
              <DsStatCard label="Codes generated" value={totals.codes} icon={<QrCode size={16} />} iconTone="secondary" />
            </Grid>
            <Grid item xs={6} sm={3}>
              <DsStatCard label="Claimed" value={totals.claimed} icon={<Check size={16} />} iconTone="primary" />
            </Grid>
            <Grid item xs={6} sm={3}>
              <DsStatCard label="Unclaimed" value={totals.unclaimed} icon={<Clock size={16} />} iconTone="warning" />
            </Grid>
          </Grid>

          <DsCard title="Generate a print run">
            <Grid container spacing={2} alignItems="flex-end">
              <Grid item xs={12} sm={4}>
                <FormRow label="Label">
                  <TextField fullWidth size="small" value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g. Pilot Sept 2026"
                  />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={2}>
                <FormRow label="Quantity">
                  <TextField fullWidth size="small" type="number"
                    inputProps={{ min: 1, max: 2000 }}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Math.min(2000, Number(e.target.value) || 0)))}
                  />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={4}>
                <FormRow label="Note (optional)">
                  <TextField fullWidth size="small" value={note} onChange={(e) => setNote(e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={2}>
                <DsButton fullWidth
                  startIcon={<Plus size={14} />}
                  disabled={!label.trim() || generate.isPending}
                  onClick={() => generate.mutate()}
                >
                  {generate.isPending ? 'Generating...' : 'Generate'}
                </DsButton>
              </Grid>
            </Grid>
            {generate.isError && (
              <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
                {errMsg(generate.error, 'Could not generate the batch.')}
              </Typography>
            )}
          </DsCard>

          <DsCard disableContentPadding>
            <DataTable
              rows={batchRows}
              rowKey={(b) => b.id}
              columns={batchColumns}
              loading={batches.isLoading}
              emptyText="No batches yet."
              flush
              pagination={{
                page: batchPage, pageSize: batchPageSize, total: allBatches.length,
                onPageChange: setBatchPage,
                onPageSizeChange: (n) => { setBatchPageSize(n); setBatchPage(0); },
              }}
            />
          </DsCard>
        </Stack>
      )}

      {tab === 'lookup' && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: 'nowrap', overflowX: 'auto', py: 0.5 }}>
            <TextField size="small" value={q}
              onChange={(e) => { setQ(e.target.value); setStickerPage(0); }}
              placeholder="Token or plate number"
              sx={{ flex: '1 1 260px', minWidth: 240 }}
            />
            <Select
              size="small" value={status}
              onChange={(v) => { setStatus(String(v)); setStickerPage(0); }}
              options={[
                { value: '', label: 'All statuses' },
                ...STICKER_STATUS.map((x) => ({ value: x, label: statusLabel(x) })),
              ]}
              sx={{ flex: '0 0 170px' }}
            />
            {searching && (
              <DsButton variant="text" tone="neutral" size="small" sx={{ flexShrink: 0 }}
                onClick={() => { setQ(''); setStatus(''); setStickerPage(0); }}
              >
                Clear
              </DsButton>
            )}
          </Stack>

          <DsCard disableContentPadding>
            <DataTable
              rows={stickerRows}
              rowKey={(x) => x.id}
              columns={stickerColumns}
              loading={searching && stickers.isLoading}
              emptyText={searching ? 'No stickers match.' : 'Enter a token or plate number, or pick a status, to find stickers.'}
              flush
              pagination={{
                page: stickerPage, pageSize: stickerPageSize, total: allStickers.length,
                onPageChange: setStickerPage,
                onPageSizeChange: (n) => { setStickerPageSize(n); setStickerPage(0); },
              }}
            />
          </DsCard>
        </Stack>
      )}

      {qrBatch && <BatchQrModal batch={qrBatch} onClose={() => setQrBatch(null)} />}
    </Box>
  );
};

export default function QrBatchesPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <QrBatchesPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
