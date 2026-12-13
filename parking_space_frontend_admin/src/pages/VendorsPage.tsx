import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card, Button, StatusChip, Modal, FormRow, TextField, DataTable,
  Stack, Grid, Box, Typography, Chip, IconButton, Divider, Avatar,
  Menu, MenuItem,
  type ColumnDef,
} from '@ps/ui/mui';
import { TextField as MuiTextField, InputAdornment } from '@mui/material';
import AddRoundedIcon            from '@mui/icons-material/esm/AddRounded';
import SearchRoundedIcon         from '@mui/icons-material/esm/SearchRounded';
import CloseRoundedIcon          from '@mui/icons-material/esm/CloseRounded';
import VerifiedUserRoundedIcon   from '@mui/icons-material/esm/VerifiedUserRounded';
import MoreVertRoundedIcon       from '@mui/icons-material/esm/MoreVertRounded';
import InfoOutlinedIcon          from '@mui/icons-material/esm/InfoOutlined';
import DescriptionRoundedIcon    from '@mui/icons-material/esm/DescriptionRounded';
import CheckCircleRoundedIcon    from '@mui/icons-material/esm/CheckCircleRounded';
import UploadFileRoundedIcon     from '@mui/icons-material/esm/UploadFileRounded';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────
const VENDOR_TABS = [
  { value: 'ALL',      label: 'All' },
  { value: 'PENDING',  label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
] as const;
type VendorTab = typeof VENDOR_TABS[number]['value'];

const STATUS_TONE: Record<string, React.ComponentProps<typeof StatusChip>['tone']> = {
  PENDING:  'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  INACTIVE: 'neutral',
};

/** Debounces a value so onChange doesn't fire a network request per keystroke. */
function useDebounced<T>(value: T, delay = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

// ─── Doc upload (shared by edit modal) ────────────────────────────────────────
const DocUploadField = ({
  currentUrl, onUploaded,
}: {
  currentUrl: string | null;
  onUploaded: (url: string | null) => void;
}) => {
  const ref = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post<{ url: string }>('/uploads/documents', fd).then((r) => r.data.url);
    },
    onSuccess: onUploaded,
  });

  const isPdf = currentUrl?.endsWith('.pdf');
  const fileInput = (
    <input
      ref={ref}
      type="file"
      accept="image/jpeg,image/png,image/webp,application/pdf"
      style={{ display: 'none' }}
      onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }}
    />
  );

  if (currentUrl) {
    return (
      <Box sx={{
        border: '1px solid', borderColor: 'success.light', bgcolor: 'rgba(34,197,94,0.08)',
        borderRadius: 2, overflow: 'hidden',
      }}>
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 1.5, py: 1.25 }}>
          {isPdf
            ? <DescriptionRoundedIcon fontSize="small" color="success" />
            : <CheckCircleRoundedIcon fontSize="small" color="success" />}
          <Typography
            component="a" href={currentUrl} target="_blank" rel="noreferrer"
            variant="caption" sx={{ flex: 1, color: 'success.dark', textDecoration: 'underline' }} noWrap
          >
            {upload.isPending ? 'Uploading new document...' : 'View current document'}
          </Typography>
          <IconButton size="small" onClick={() => onUploaded(null)} title="Remove document">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
        <Divider />
        <Box sx={{ px: 1.5, py: 1 }}>
          <Button
            variant="text" size="small"
            startIcon={<UploadFileRoundedIcon fontSize="small" />}
            disabled={upload.isPending}
            onClick={() => ref.current?.click()}
          >
            {upload.isPending ? 'Uploading...' : 'Replace with a new document'}
          </Button>
        </Box>
        {fileInput}
      </Box>
    );
  }

  return (
    <Box
      onClick={() => !upload.isPending && ref.current?.click()}
      sx={{
        cursor: upload.isPending ? 'default' : 'pointer',
        opacity: upload.isPending ? 0.6 : 1,
        border: '1.5px dashed', borderColor: 'divider', borderRadius: 2,
        px: 1.5, py: 1.25,
        display: 'flex', alignItems: 'center', gap: 1.5,
        '&:hover': { borderColor: upload.isPending ? 'divider' : 'primary.main' },
      }}
    >
      <UploadFileRoundedIcon fontSize="small" color="disabled" />
      <Typography variant="caption" color="text.secondary">
        {upload.isPending ? 'Uploading...' : 'Upload Aadhar document (image or PDF)'}
      </Typography>
      {fileInput}
      {upload.isError && <Typography variant="caption" color="error">Upload failed.</Typography>}
    </Box>
  );
};

// ─── Edit Vendor Modal ────────────────────────────────────────────────────────
const EditVendorModal = ({
  vendor, onClose, onSaved,
}: { vendor: any; onClose: () => void; onSaved: () => void }) => {
  const [form, setForm] = useState({
    businessName: vendor.businessName        ?? '',
    contactPhone: vendor.contactPhone        ?? '',
    address:      vendor.address             ?? '',
    fullName:     vendor.user?.fullName      ?? '',
    phone:        vendor.user?.phone         ?? '',
    email:        vendor.user?.email         ?? '',
    aadharNumber: vendor.aadharNumber        ?? '',
  });
  const [aadharDocUrl, setAadharDocUrl] = useState<string | null>(vendor.aadharDocUrl ?? null);
  const [err, setErr] = useState('');

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/vendors/${vendor.id}`, {
      businessName: form.businessName.trim() || undefined,
      contactPhone: form.contactPhone.trim() || undefined,
      address:      form.address.trim()      || undefined,
      fullName:     form.fullName.trim()     || undefined,
      phone:        form.phone.trim()        || undefined,
      email:        form.email.trim()        || undefined,
      aadharNumber: form.aadharNumber.trim() || undefined,
      aadharDocUrl: aadharDocUrl             || undefined,
    }),
    onSuccess:  onSaved,
    onError:    (e: any) => setErr(e?.response?.data?.message ?? 'Failed to save changes'),
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErr('');
  };
  const setPhone = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 10) }));
    setErr('');
  };

  const SectionLabel = ({ children }: { children: ReactNode }) => (
    <Typography
      variant="overline" color="text.secondary" fontWeight={700}
      sx={{ pb: 1, mb: 1.5, display: 'block', borderBottom: '1px solid', borderColor: 'divider' }}
    >
      {children}
    </Typography>
  );

  return (
    <Modal
      open onClose={onClose}
      title="Edit Vendor" subtitle={vendor.businessName} maxWidth="sm"
      footer={
        <>
          <Button variant="text" tone="neutral" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>Save Changes</Button>
        </>
      }
    >
      <Stack spacing={3}>
        <Box>
          <SectionLabel>Business Details</SectionLabel>
          <Stack spacing={1.5}>
            <FormRow label="Business Name">
              <TextField placeholder="e.g. City Park Pvt. Ltd." value={form.businessName} onChange={set('businessName')} />
            </FormRow>
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>
                <FormRow label="Business Contact Phone">
                  <TextField type="tel" inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                    placeholder="10-digit mobile" value={form.contactPhone} onChange={setPhone('contactPhone')} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="Business Address">
                  <TextField placeholder="Business address" value={form.address} onChange={set('address')} />
                </FormRow>
              </Grid>
            </Grid>
          </Stack>
        </Box>

        <Box>
          <SectionLabel>Owner Account</SectionLabel>
          <Stack spacing={1.5}>
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>
                <FormRow label="Full Name">
                  <TextField placeholder="Owner's full name" value={form.fullName} onChange={set('fullName')} />
                </FormRow>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormRow label="Personal Phone">
                  <TextField type="tel" inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                    placeholder="Personal phone (optional)" value={form.phone} onChange={setPhone('phone')} />
                </FormRow>
              </Grid>
            </Grid>
            <FormRow label="Email">
              <TextField type="email" placeholder="vendor@example.com" value={form.email} onChange={set('email')} />
            </FormRow>
          </Stack>
        </Box>

        <Box>
          <SectionLabel>
            <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
              <VerifiedUserRoundedIcon fontSize="small" color="primary" sx={{ fontSize: 14 }} />
              <span>KYC Details</span>
            </Stack>
          </SectionLabel>
          <Stack spacing={1.5}>
            <FormRow label="Aadhar Number">
              <TextField placeholder="XXXX XXXX XXXX" inputProps={{ maxLength: 14 }}
                value={form.aadharNumber} onChange={set('aadharNumber')} />
            </FormRow>
            <FormRow label="Aadhar Document">
              <DocUploadField currentUrl={aadharDocUrl} onUploaded={setAadharDocUrl} />
            </FormRow>
          </Stack>
        </Box>

        {err && (
          <Box sx={{ bgcolor: 'rgba(225,29,72,0.08)', color: 'error.main', px: 1.5, py: 1, borderRadius: 1.5 }}>
            <Typography variant="body2">{err}</Typography>
          </Box>
        )}
      </Stack>
    </Modal>
  );
};


// ─── Main page ────────────────────────────────────────────────────────────────
const VendorsInner = () => {
  const client = useQueryClient();
  const navigate = useNavigate();

  const [tab, setTab] = useState<VendorTab>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);         // zero-indexed for MUI
  const [pageSize, setPageSize] = useState(15);
  const [editId, setEditId] = useState<string | null>(null);

  const debouncedSearch = useDebounced(search, 350);

  // Reset to first page whenever the filter/search changes
  useEffect(() => { setPage(0); }, [tab, debouncedSearch]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['vendors', tab, debouncedSearch, page, pageSize],
    queryFn: async () => (await api.get('/admin/vendors', {
      params: {
        ...(tab !== 'ALL' ? { status: tab } : {}),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        page: page + 1, // backend is 1-indexed
        pageSize,
      },
    })).data,
    placeholderData: (prev) => prev,
  });

  const invalidate = () => {
    client.invalidateQueries({ queryKey: ['vendors'] });
    client.invalidateQueries({ queryKey: ['admin-stats'] });
  };

  const items: any[] = data?.items ?? [];
  const total: number = data?.total ?? 0;
  const editing  = items.find((v) => v.id === editId) ?? null;
  const tabIndex = VENDOR_TABS.findIndex((t) => t.value === tab);

  const columns: ColumnDef<any>[] = useMemo(() => [
    {
      key: 'vendor', header: 'Vendor', width: '28%',
      render: (v) => (
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.dark', width: 32, height: 32, fontSize: '0.8125rem', fontWeight: 700 }}>
            {(v.businessName?.[0] ?? '?').toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              {v.displayId && (
                <Typography variant="caption" fontWeight={700}
                  sx={{ px: 0.5, py: 0.1, borderRadius: 0.75, bgcolor: 'action.hover',
                        color: 'text.secondary', fontFamily: 'monospace' }}>
                  {v.displayId}
                </Typography>
              )}
              <Typography variant="body2" fontWeight={600} noWrap>{v.businessName}</Typography>
            </Stack>
            {v.contactPhone && (
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {v.contactPhone}
              </Typography>
            )}
          </Box>
        </Stack>
      ),
    },
    {
      key: 'owner', header: 'Owner',
      render: (v) => (
        <Box>
          <Typography variant="body2" noWrap>{v.user?.fullName ?? '-'}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap display="block">
            {v.user?.email}
          </Typography>
        </Box>
      ),
    },
    {
      key: 'locations', header: 'Locations',
      render: (v) => {
        const labels = [...new Set(
          (v.locations ?? []).map((l: any) => [l.city, l.state].filter(Boolean).join(', ')).filter(Boolean),
        )];
        if (labels.length === 0) return <Typography variant="caption" color="text.disabled">·</Typography>;
        return (
          <Typography variant="caption" color="text.secondary" noWrap>
            {labels.slice(0, 2).join(' · ')}
            {labels.length > 2 && <> + {labels.length - 2}</>}
          </Typography>
        );
      },
    },
    {
      key: 'status', header: 'Status', width: '12%',
      render: (v) => (
        <Stack direction="row" spacing={0.5} alignItems="center">
          <StatusChip tone={STATUS_TONE[v.status] ?? 'neutral'} label={v.status} />
          {v.pendingProfileData && (
            <Chip
              icon={<InfoOutlinedIcon sx={{ fontSize: 12 }} />}
              label="edit"
              size="small"
              color="info"
              variant="outlined"
              sx={{ height: 20 }}
            />
          )}
        </Stack>
      ),
    },
    {
      key: 'actions', header: '', width: '80px', align: 'right',
      render: (v) => (
        <RowActions v={v} onEdit={() => setEditId(v.id)} />
      ),
    },
  ], []);

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Vendors"
        subtitle="Manage vendor accounts and approvals."
        actions={
          <Button startIcon={<AddRoundedIcon />} onClick={() => navigate('/vendors/add')}>
            Add Vendor
          </Button>
        }
      />

      <Card disableContentPadding>
        {/* Filters row */}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          alignItems={{ md: 'center' }}
          sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {/* Status pill tabs */}
          <Box sx={{
            display: 'inline-flex', gap: 0.5, p: 0.5,
            bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2,
          }}>
            {VENDOR_TABS.map((t, i) => (
              <Box
                key={t.value}
                component="button"
                onClick={() => setTab(t.value)}
                sx={{
                  px: 1.5, py: 0.75, border: 0, borderRadius: 1.5,
                  fontSize: '0.75rem', fontWeight: 500, cursor: 'pointer',
                  bgcolor: tabIndex === i ? 'background.paper' : 'transparent',
                  color: tabIndex === i ? 'text.primary' : 'text.secondary',
                  boxShadow: tabIndex === i ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
                  '&:hover': { color: 'text.primary' },
                }}
              >
                {t.label}
              </Box>
            ))}
          </Box>

          {/* Search */}
          <MuiTextField
            size="small"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search business, owner, email, phone..."
            sx={{ width: { xs: '100%', md: 360 }, ml: { md: 'auto' } }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setSearch('')}>
                    <CloseRoundedIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            }}
          />
        </Stack>

        <DataTable
          rows={items}
          columns={columns}
          rowKey={(v) => v.id}
          loading={isLoading || (isFetching && items.length === 0)}
          onRowClick={(v) => navigate(`/vendors/${v.displayId ?? v.id}`)}
          flush
          emptyText={
            debouncedSearch.trim()
              ? `No vendors match "${debouncedSearch.trim()}".`
              : 'No vendors in this filter.'
          }
          pagination={{
            page,
            pageSize,
            total,
            onPageChange: setPage,
            onPageSizeChange: (s) => { setPageSize(s); setPage(0); },
            pageSizeOptions: [15, 25, 50, 100],
          }}
        />
      </Card>

      {editing && (
        <EditVendorModal
          vendor={editing}
          onClose={() => setEditId(null)}
          onSaved={() => { invalidate(); setEditId(null); }}
        />
      )}
    </Box>
  );
};

/** Compact per-row kebab — isolated so each row's Menu state stays local. */
const RowActions = ({ v, onEdit }: { v: any; onEdit: () => void }) => {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <IconButton
        size="small"
        onClick={(e) => { e.stopPropagation(); setAnchor(e.currentTarget); }}
      >
        <MoreVertRoundedIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
      >
        <MenuItem onClick={() => { setAnchor(null); onEdit(); }}>Edit Details</MenuItem>
        <MenuItem onClick={() => {
          setAnchor(null);
          navigate(`/vendors/${v.displayId ?? v.id}`);
        }}>Open full details</MenuItem>
        <MenuItem onClick={() => {
          setAnchor(null);
          navigate(`/spaces/add?vendorId=${v.id}&vendorName=${encodeURIComponent(v.businessName ?? '')}`);
        }}>Add Parking Space</MenuItem>
      </Menu>
    </>
  );
};

export default function VendorsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <VendorsInner />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
