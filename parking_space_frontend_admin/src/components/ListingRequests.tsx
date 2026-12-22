import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserPlus, XCircle, CheckCircle2, Rocket,
  Mail, Phone, MapPin, Building2, User, Hash, FileText, Wrench,
  Image as ImageIcon, Shield, Bike, Car, Truck, ExternalLink, IndianRupee, Loader2,
  Pencil, X, Upload, Trash2, Plus,
} from 'lucide-react';
import {
  Stack, Box, IconButton,
  DataTable, StatusChip, Typography, Avatar, Chip,
  type ColumnDef,
} from '@ps/ui/mui';
import { TextField as MuiTextField, InputAdornment } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/esm/SearchRounded';
import CloseRoundedIcon  from '@mui/icons-material/esm/CloseRounded';
import { api } from '@/lib/api';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

type VehicleType = 'TWO_WHEELER' | 'FOUR_WHEELER' | 'HEAVY';

interface SpaceDetails {
  totalSlots?: number;
  hourlyPrice?: number;
  dailyPrice?: number;
  monthlyPrice?: number;
}

interface SlotGroup { vehicleType: VehicleType; count: number; hourly?: number; daily?: number; monthly?: number }
interface Photo { url: string; width?: number; height?: number }

type Lead = {
  id: string; leadType?: string; serviceCategory?: string | null;
  businessName: string; fullName: string; email: string; phone: string;
  city: string; slotsApprox?: number | null; notes?: string | null; status: string;
  rejectionNote?: string | null;
  createdAt: string; reviewedAt?: string | null;
  pincode?: string | null; state?: string | null; district?: string | null;
  area?: string | null; addressLine?: string | null;
  spaceDetails?: SpaceDetails | null;
  businessPhone?: string | null; businessAddress?: string | null;
  aadharNumber?: string | null; aadharDocUrl?: string | null;
  spaceName?: string | null; landmark?: string | null; description?: string | null;
  mapsUrl?: string | null; latitude?: number | string | null; longitude?: number | string | null;
  photos?: Photo[] | null;
  amenityIds?: string[] | null;
  slotGroups?: SlotGroup[] | null;
  user?: {
    id: string; fullName: string; email: string; phone: string | null;
    kyc?: { aadharNumber?: string | null; aadharDocUrl?: string | null; verifiedAt?: string | null } | null;
    vendor?: {
      id: string;
      kyc?: {
        aadharNumber?: string | null; aadharDocUrl?: string | null;
        status?: 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED' | null;
        verifiedAt?: string | null;
      } | null;
    } | null;
  } | null;
};

interface Amenity { id: string; name: string }

const VEHICLE_META: Record<VehicleType, { label: string; icon: typeof Car }> = {
  TWO_WHEELER:  { label: '2-wheeler', icon: Bike },
  FOUR_WHEELER: { label: '4-wheeler', icon: Car },
  HEAVY:        { label: 'Heavy',     icon: Truck },
};
const inr = (n?: number | null) => (n == null || n === 0) ? null : `₹${Number(n).toLocaleString('en-IN')}`;
const priceList = (s: SpaceDetails) =>
  [[inr(s.hourlyPrice), '/hour'], [inr(s.dailyPrice), '/day'], [inr(s.monthlyPrice), '/month']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || '-';
const groupPrice = (g: SlotGroup) =>
  [[inr(g.hourly), '/hr'], [inr(g.daily), '/day'], [inr(g.monthly), '/mo']]
    .filter(([v]) => v).map(([v, u]) => `${v}${u}`).join(' · ') || 'No price set';

const isFullSubmission = (l: Lead) => !!(l.spaceName && Array.isArray(l.slotGroups) && l.slotGroups.length > 0);

type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

// PARKING leads: no ALL tab — Approved goes to the Vendor table, not lead table.
const PARKING_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'PENDING',  label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];
const SERVICE_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL',      label: 'All' },
  { value: 'PENDING',  label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

type VendorLocation = {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
  area?: string | null;
  addressLine?: string | null;
  landmark?: string | null;
  approvalStatus?: string | null;
  images?: { url: string }[];
  slots?: {
    vehicleType: string;
    hourlyPrice?: number | string | null;
    dailyPrice?: number | string | null;
    monthlyPrice?: number | string | null;
    status?: string | null;
  }[];
};

type VendorRow = {
  id: string;
  displayId?: string | null;
  businessName: string;
  status: string;
  createdAt: string;
  contactPhone?: string | null;
  user?: { fullName?: string | null; email?: string | null; phone?: string | null } | null;
  locations?: VendorLocation[];
};

/** Extract lat/lng from a Google Maps URL inline (no network). */
const parseMapsLatLng = (raw: string): { lat: number; lng: number } | null => {
  if (!raw) return null;
  const m = raw.match(/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/);
  if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  const q = raw.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (q) return { lat: Number(q[1]), lng: Number(q[2]) };
  return null;
};

const STATUS_TONE_LEAD: Record<string, React.ComponentProps<typeof StatusChip>['tone']> = {
  PENDING:  'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

// ─────────────────────────────────────────────────────────────────────────────

export const ListingRequests = ({ leadType }: { leadType: 'PARKING' | 'SERVICE' }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isService = leadType === 'SERVICE';
  const statusTabs = isService ? SERVICE_TABS : PARKING_TABS;

  const [filter, setFilter]               = useState<StatusFilter>('PENDING');
  const [search, setSearch]               = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedLead, setSelectedLead]   = useState<Lead | null>(null);
  const [selectedVendor, setSelectedVendor] = useState<VendorRow | null>(null);
  const [actionError, setActionError]     = useState<{ id: string; message: string } | null>(null);
  const [rejectingLead, setRejectingLead] = useState<Lead | null>(null);
  const [rejectReason, setRejectReason]   = useState('');
  const [editingLead, setEditingLead]     = useState<Lead | null>(null);
  // Pagination — leads
  const [leadPage, setLeadPage]           = useState(0);   // 0-indexed (MUI)
  const [leadPageSize, setLeadPageSize]   = useState(15);
  // Pagination — vendors (approved tab)
  const [vendorPage, setVendorPage]       = useState(0);
  const [vendorPageSize, setVendorPageSize] = useState(15);

  // PARKING + APPROVED → show vendor table (live data), not stale lead snapshot.
  const isVendorView = !isService && filter === 'APPROVED';

  // Reset pages on filter / search change
  useEffect(() => { setLeadPage(0); setVendorPage(0); }, [filter, debouncedSearch]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setDebouncedSearch(val), 300);
  };

  const makeVendor = (lead: Lead) => {
    const q = new URLSearchParams({
      leadId: lead.id,
      businessName: lead.businessName,
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone,
    });
    navigate(`/vendors/add?${q.toString()}`);
  };

  // Lead query — PENDING / REJECTED (and ALL for SERVICE), paginated
  const { data } = useQuery({
    queryKey: ['vendor-leads', leadType, filter, leadPage, leadPageSize],
    queryFn: async () =>
      (await api.get('/admin/vendor-leads', {
        params: {
          type: leadType,
          ...(filter !== 'ALL' ? { status: filter } : {}),
          page: leadPage + 1,  // backend is 1-indexed
          pageSize: leadPageSize,
        },
      })).data,
    enabled: !isVendorView,
  });

  // Keep the open drawer in sync after mutations (e.g. KYC save) refetch the list
  useEffect(() => {
    if (!selectedLead || !data?.items) return;
    const fresh = (data.items as Lead[]).find((l) => l.id === selectedLead.id);
    if (fresh) setSelectedLead(fresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Vendor query — PARKING + APPROVED tab, paginated
  const { data: vendorsData } = useQuery({
    queryKey: ['vendors', 'requests-approved', debouncedSearch, vendorPage, vendorPageSize],
    queryFn: async () =>
      (await api.get('/admin/vendors', {
        params: {
          ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          page: vendorPage + 1,
          pageSize: vendorPageSize,
        },
      })).data,
    enabled: isVendorView,
  });

  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    enabled: !isService,
    queryKey: ['admin-amenities-ref'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status, rejectionNote }: { id: string; status: 'APPROVED' | 'REJECTED'; rejectionNote?: string }) =>
      api.patch(`/admin/vendor-leads/${id}`, { status, rejectionNote }),
    onSuccess: (_r, vars) => {
      setActionError((cur) => (cur?.id === vars.id ? null : cur));
      qc.invalidateQueries({ queryKey: ['vendor-leads'] });
      if (vars.status === 'REJECTED') {
        setRejectingLead(null);
        setRejectReason('');
      }
      // Refresh selectedLead from cache after status change
      setSelectedLead((cur) => cur?.id === vars.id ? { ...cur, status: vars.status } : cur);
    },
    onError: (e, vars) => {
      const resp = (e as { response?: { data?: { error?: { message?: string } } } }).response;
      setActionError({ id: vars.id, message: resp?.data?.error?.message ?? 'Could not update the request.' });
    },
  });

  const rejectReasonTrimmed = rejectReason.trim();
  const canSubmitReject = rejectReasonTrimmed.length >= 5;

  // Lead rows — server already filtered by status + paginated; client filters by search
  const allLeads: Lead[] = data?.items ?? [];
  const leadMeta = data?.meta ?? { total: 0, page: 1, pageSize: leadPageSize };
  const leads: Lead[] = debouncedSearch.trim()
    ? allLeads.filter((l) => {
        const q = debouncedSearch.toLowerCase();
        return (
          (l.spaceName ?? '').toLowerCase().includes(q) ||
          l.businessName.toLowerCase().includes(q) ||
          l.fullName.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.phone.includes(q) ||
          l.city.toLowerCase().includes(q)
        );
      })
    : allLeads;

  // Vendor rows — search is server-side (passed as query param); pagination is server-side
  const vendors: VendorRow[] = vendorsData?.items ?? [];
  const vendorMeta = vendorsData?.meta ?? { total: 0, page: 1, pageSize: vendorPageSize };

  const emptyCopy = debouncedSearch.trim()
    ? 'No results match your search.'
    : filter === 'PENDING'  ? (isService ? 'No pending service requests.'  : 'No pending listing requests.')
    : filter === 'APPROVED' ? (isService ? 'No approved service requests.' : 'No approved vendors yet.')
    : filter === 'REJECTED' ? (isService ? 'No rejected service requests.' : 'No rejected listing requests.')
    :                         (isService ? 'No service requests.'          : 'No listing requests.');

  const filterIdx = statusTabs.findIndex((t) => t.value === filter);

  const columns: ColumnDef<Lead>[] = useMemo(() => [
    {
      key: 'request',
      header: isService ? 'Service Request' : 'Space Request',
      width: '30%',
      render: (l) => (
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.dark', width: 32, height: 32, fontSize: '0.8125rem', fontWeight: 700 }}>
            {((l.spaceName || l.businessName)?.[0] ?? '?').toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} alignItems="center" useFlexGap flexWrap="wrap">
              <Typography variant="body2" fontWeight={600} noWrap>
                {l.spaceName || l.businessName}
              </Typography>
              {!isService && isFullSubmission(l) && (
                <Chip label="Full" size="small" color="success" variant="outlined"
                  sx={{ height: 18, fontSize: '0.65rem', borderRadius: 1 }} />
              )}
              {isService && l.serviceCategory && (
                <Chip label={l.serviceCategory} size="small" color="primary" variant="outlined"
                  sx={{ height: 18, fontSize: '0.65rem', borderRadius: 1 }} />
              )}
            </Stack>
            {l.spaceName && l.businessName && l.spaceName !== l.businessName && (
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {l.businessName}
              </Typography>
            )}
          </Box>
        </Stack>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (l) => (
        <Box>
          <Typography variant="body2" noWrap>{l.fullName}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap display="block">{l.email}</Typography>
          {l.phone && (
            <Typography variant="caption" color="text.secondary" noWrap display="block">{l.phone}</Typography>
          )}
        </Box>
      ),
    },
    {
      key: 'city',
      header: 'City',
      width: '14%',
      render: (l) => (
        <Typography variant="body2" color="text.secondary" noWrap>{l.city || '-'}</Typography>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '12%',
      render: (l) => <StatusChip tone={STATUS_TONE_LEAD[l.status] ?? 'neutral'} label={l.status} />,
    },
    {
      key: 'submitted',
      header: 'Submitted',
      width: '15%',
      render: (l) => (
        <Typography variant="caption" color="text.secondary">{fmtDate(l.createdAt)}</Typography>
      ),
    },
  ], [isService]);

  // Columns for the APPROVED vendor view (PARKING only)
  const vendorColumns: ColumnDef<VendorRow>[] = useMemo(() => [
    {
      key: 'business',
      header: 'Business',
      width: '30%',
      render: (v) => (
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.dark', width: 32, height: 32, fontSize: '0.8125rem', fontWeight: 700 }}>
            {(v.businessName?.[0] ?? '?').toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={600} noWrap>{v.businessName}</Typography>
            {v.displayId && (
              <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ fontFamily: 'monospace' }}>
                {v.displayId}
              </Typography>
            )}
          </Box>
        </Stack>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (v) => (
        <Box>
          <Typography variant="body2" noWrap>{v.user?.fullName ?? '-'}</Typography>
          {v.user?.email && (
            <Typography variant="caption" color="text.secondary" noWrap display="block">{v.user.email}</Typography>
          )}
          {v.contactPhone && (
            <Typography variant="caption" color="text.secondary" noWrap display="block">{v.contactPhone}</Typography>
          )}
        </Box>
      ),
    },
    {
      key: 'locations',
      header: 'Locations',
      render: (v) => {
        const labels = [...new Set(
          (v.locations ?? []).map((l) => [l.city, l.state].filter(Boolean).join(', ')).filter(Boolean),
        )];
        if (!labels.length) return <Typography variant="caption" color="text.disabled">-</Typography>;
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {labels.slice(0, 2).map((lb) => (
              <Chip key={lb} label={lb} size="small" sx={{ height: 20, fontSize: '0.65rem' }} />
            ))}
            {labels.length > 2 && (
              <Chip label={`+${labels.length - 2}`} size="small" sx={{ height: 20, fontSize: '0.65rem' }} />
            )}
          </Box>
        );
      },
    },
    {
      key: 'joined',
      header: 'Joined',
      width: '15%',
      render: (v) => (
        <Typography variant="caption" color="text.secondary">{fmtDate(v.createdAt)}</Typography>
      ),
    },
  ], []);

  return (
    <div className="card overflow-hidden">
      {/* Filters row — same pattern as VendorsPage */}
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
          {statusTabs.map((t, i) => (
            <Box
              key={t.value}
              component="button"
              onClick={() => setFilter(t.value)}
              sx={{
                px: 1.5, py: 0.75, border: 0, borderRadius: 1.5,
                fontSize: '0.75rem', fontWeight: 500, cursor: 'pointer',
                bgcolor: filterIdx === i ? 'background.paper' : 'transparent',
                color: filterIdx === i ? 'text.primary' : 'text.secondary',
                boxShadow: filterIdx === i ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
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
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search name, email, phone, city..."
          sx={{ width: { xs: '100%', md: 360 }, ml: { md: 'auto' } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" sx={{ color: 'text.disabled' }} />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => { setSearch(''); setDebouncedSearch(''); }}>
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
      </Stack>

      {isVendorView ? (
        <DataTable
          rows={vendors}
          columns={vendorColumns}
          rowKey={(v) => v.id}
          onRowClick={(v) => setSelectedVendor(v)}
          flush
          emptyText={emptyCopy}
          pagination={{
            page:     vendorPage,
            pageSize: vendorPageSize,
            total:    vendorMeta.total,
            onPageChange: setVendorPage,
            onPageSizeChange: (s) => { setVendorPageSize(s); setVendorPage(0); },
            pageSizeOptions: [15, 25, 50],
          }}
        />
      ) : (
        <DataTable
          rows={leads}
          columns={columns}
          rowKey={(l) => l.id}
          onRowClick={(l) => setSelectedLead(l)}
          flush
          emptyText={emptyCopy}
          pagination={{
            page:     leadPage,
            pageSize: leadPageSize,
            total:    leadMeta.total,
            onPageChange: setLeadPage,
            onPageSizeChange: (s) => { setLeadPageSize(s); setLeadPage(0); },
            pageSizeOptions: [15, 25, 50],
          }}
        />
      )}

      {/* Vendor preview panel (PARKING approved tab) */}
      {selectedVendor && (
        <VendorPreviewDrawer
          vendor={selectedVendor}
          onClose={() => setSelectedVendor(null)}
          onViewFull={() => { setSelectedVendor(null); navigate(`/vendors/${selectedVendor.id}`); }}
        />
      )}

      {/* Detail slide-over */}
      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          amenities={amenityData?.items ?? []}
          isService={isService}
          actionError={actionError?.id === selectedLead.id ? actionError.message : null}
          isPending={setStatus.isPending}
          onClose={() => setSelectedLead(null)}
          onApprove={(id) => setStatus.mutate({ id, status: 'APPROVED' })}
          onRejectClick={(lead) => { setRejectingLead(lead); setRejectReason(''); }}
          onMakeVendor={makeVendor}
          onEdit={(lead) => setEditingLead(lead)}
        />
      )}

      {/* Edit drawer */}
      {editingLead && (
        <LeadEditDrawer
          lead={editingLead}
          amenities={amenityData?.items ?? []}
          onClose={() => setEditingLead(null)}
          onSaved={() => {
            setEditingLead(null);
            qc.invalidateQueries({ queryKey: ['vendor-leads'] });
          }}
        />
      )}

      {/* Reject reason modal */}
      {rejectingLead && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => !setStatus.isPending && setRejectingLead(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="card w-full max-w-md overflow-hidden"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300">
                <XCircle className="h-4 w-4" />
              </div>
              <div>
                <h3 id="reject-dialog-title" className="text-sm font-semibold">Reject request</h3>
                <p className="text-xs text-slate-500">
                  {rejectingLead.spaceName || rejectingLead.businessName}
                </p>
              </div>
            </div>
            <div className="space-y-3 px-5 py-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Reason (shown to the vendor)
                </span>
                <textarea
                  autoFocus
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Space photos are too dark to assess. Please re-upload clearer daylight shots."
                  rows={4}
                  maxLength={1000}
                  className="input mt-1.5"
                />
                <span className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{rejectReasonTrimmed.length < 5 ? 'At least 5 characters' : 'Looks good'}</span>
                  <span>{rejectReason.length}/1000</span>
                </span>
              </label>
              {actionError?.id === rejectingLead.id && (
                <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  {actionError.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRejectingLead(null)}
                disabled={setStatus.isPending}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canSubmitReject || setStatus.isPending}
                onClick={() => setStatus.mutate({
                  id: rejectingLead.id,
                  status: 'REJECTED',
                  rejectionNote: rejectReasonTrimmed,
                })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {setStatus.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                Reject request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// LeadDetailDrawer — slide-over showing full lead detail + approve/reject
// ─────────────────────────────────────────────────────────────────────────────

type LeadDetailDrawerProps = {
  lead: Lead;
  amenities: Amenity[];
  isService: boolean;
  actionError: string | null;
  isPending: boolean;
  onClose: () => void;
  onApprove: (id: string) => void;
  onRejectClick: (lead: Lead) => void;
  onMakeVendor: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
};

// ─── Vendor Preview Drawer (PARKING approved tab) ─────────────────────────────

const VENDOR_STATUS_TONE: Record<string, React.ComponentProps<typeof StatusChip>['tone']> = {
  APPROVED: 'success',
  INACTIVE: 'neutral',
  PENDING:  'warning',
  REJECTED: 'danger',
};

const SPACE_STATUS_TONE: Record<string, React.ComponentProps<typeof StatusChip>['tone']> = {
  APPROVED:       'success',
  PENDING_REVIEW: 'warning',
  REJECTED:       'danger',
};

const VT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  TWO_WHEELER:  Bike,
  FOUR_WHEELER: Car,
  HEAVY:        Truck,
  CAR:          Car,
};

const VendorPreviewDrawer = ({
  vendor, onClose, onViewFull,
}: {
  vendor: VendorRow;
  onClose: () => void;
  onViewFull: () => void;
}) => {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const locations = vendor.locations ?? [];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl dark:bg-slate-950">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {vendor.businessName}
            </h3>
            {vendor.displayId && (
              <span className="font-mono text-xs text-slate-400">{vendor.displayId}</span>
            )}
          </div>
          <button onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

          {/* Status + joined */}
          <div className="flex items-center gap-2">
            <StatusChip tone={VENDOR_STATUS_TONE[vendor.status] ?? 'neutral'} label={vendor.status} />
            <span className="text-xs text-slate-400">Joined {fmtDate(vendor.createdAt)}</span>
          </div>

          {/* Owner */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Owner</p>
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 space-y-1.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-sm">
                <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="font-medium text-slate-700 dark:text-slate-200">{vendor.user?.fullName ?? '-'}</span>
              </div>
              {vendor.user?.email && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {vendor.user.email}
                </div>
              )}
              {(vendor.contactPhone || vendor.user?.phone) && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {vendor.contactPhone || vendor.user?.phone}
                </div>
              )}
            </div>
          </div>

          {/* Spaces */}
          {locations.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Spaces ({locations.length})
              </p>
              <div className="space-y-3">
                {locations.map((loc) => {
                  const activeSlots = (loc.slots ?? []).filter((s) => s.status !== 'INACTIVE');
                  // Group by vehicle type for display
                  const vtGroups: Record<string, typeof activeSlots> = {};
                  for (const s of activeSlots) {
                    if (!vtGroups[s.vehicleType]) vtGroups[s.vehicleType] = [];
                    vtGroups[s.vehicleType].push(s);
                  }
                  const thumb = loc.images?.[0]?.url;

                  return (
                    <div key={loc.id} className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden dark:border-slate-700 dark:bg-slate-900">
                      {/* Thumbnail */}
                      {thumb && (
                        <img
                          src={thumb}
                          alt={loc.name}
                          className="h-28 w-full object-cover"
                        />
                      )}
                      <div className="px-3.5 py-3 space-y-2">
                        {/* Space name + status */}
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                            {loc.name}
                          </span>
                          <StatusChip
                            tone={SPACE_STATUS_TONE[loc.approvalStatus ?? ''] ?? 'neutral'}
                            label={(loc.approvalStatus ?? '').replace('_', ' ')}
                          />
                        </div>

                        {/* Address */}
                        {(loc.city || loc.area) && (
                          <div className="flex items-start gap-1.5 text-xs text-slate-500">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{[loc.area, loc.city, loc.state].filter(Boolean).join(', ')}</span>
                          </div>
                        )}
                        {loc.addressLine && (
                          <p className="text-xs text-slate-400 pl-4.5">{loc.addressLine}</p>
                        )}
                        {loc.landmark && (
                          <p className="text-xs text-slate-400 pl-4.5">Near: {loc.landmark}</p>
                        )}

                        {/* Vehicle type groups */}
                        {Object.entries(vtGroups).map(([vt, slots]) => {
                          const VtIcon = VT_ICONS[vt] ?? Car;
                          const hourly  = slots[0]?.hourlyPrice;
                          const daily   = slots[0]?.dailyPrice;
                          const monthly = slots[0]?.monthlyPrice;
                          return (
                            <div key={vt} className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                                  <VtIcon className="h-3.5 w-3.5" />
                                  {vt === 'TWO_WHEELER' ? '2-Wheeler' : vt === 'FOUR_WHEELER' ? '4-Wheeler' : 'Heavy'}
                                  <span className="text-slate-400">× {slots.length}</span>
                                </div>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                                {hourly  != null && <span>{inr(Number(hourly))}/hr</span>}
                                {daily   != null && <span>{inr(Number(daily))}/day</span>}
                                {monthly != null && <span>{inr(Number(monthly))}/mo</span>}
                              </div>
                            </div>
                          );
                        })}

                        {activeSlots.length === 0 && (
                          <p className="text-xs text-slate-400 italic">No active slots</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onViewFull}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <ExternalLink className="h-4 w-4" />
            View Full Vendor Details
          </button>
        </div>
      </div>
    </>
  );
};

const LeadDetailDrawer = ({
  lead, amenities, isService, actionError, isPending,
  onClose, onApprove, onRejectClick, onMakeVendor, onEdit,
}: LeadDetailDrawerProps) => {
  const fullSubmission = !isService && isFullSubmission(lead);
  const amenityNameById = new Map(amenities.map((a) => [a.id, a.name]));

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/50" onClick={onClose} />
      <div
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-slate-50 shadow-2xl dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{lead.spaceName || lead.businessName}</h3>
            <p className="truncate text-xs text-slate-500">
              {lead.fullName} · {lead.city} · {fmtDate(lead.createdAt)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {/* Hero */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lead.spaceName || lead.businessName}
                </h3>
                {lead.spaceName && lead.businessName && lead.spaceName !== lead.businessName && (
                  <p className="mt-0.5 text-xs text-slate-500">by {lead.businessName}</p>
                )}
                {(lead.addressLine || lead.area || lead.city || lead.pincode) && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{[lead.addressLine, lead.area, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ')}</span>
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Submitted</p>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{fmtDate(lead.createdAt)}</p>
                {lead.reviewedAt && (
                  <>
                    <p className="mt-1.5 text-[11px] uppercase tracking-wider text-slate-400">Reviewed</p>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{fmtDate(lead.reviewedAt)}</p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Owner + Business */}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Panel title="Owner" icon={<User className="h-3.5 w-3.5" />}>
              <InfoRow icon={<User className="h-4 w-4" />} primary={lead.fullName} secondary="Point of contact" />
              <InfoRow
                icon={<Mail className="h-4 w-4" />}
                primary={<a href={`mailto:${lead.email}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.email}</a>}
                secondary="Email"
              />
              <InfoRow
                icon={<Phone className="h-4 w-4" />}
                primary={<a href={`tel:${lead.phone}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.phone}</a>}
                secondary="Personal phone"
              />
              {lead.user && (lead.user.email !== lead.email || lead.user.fullName !== lead.fullName) && (
                <InfoRow
                  icon={<User className="h-4 w-4" />}
                  primary={`${lead.user.fullName} · ${lead.user.email}`}
                  secondary="Signed-in account"
                />
              )}
              {!lead.user && (
                <InfoRow
                  icon={<User className="h-4 w-4" />}
                  primary={<span className="italic text-slate-500">No linked account</span>}
                  secondary="Submitted as guest"
                />
              )}
            </Panel>

            <Panel title="Business" icon={<Building2 className="h-3.5 w-3.5" />}>
              <InfoRow icon={<Building2 className="h-4 w-4" />} primary={lead.businessName} secondary="Business / property name" />
              {lead.businessPhone && (
                <InfoRow
                  icon={<Phone className="h-4 w-4" />}
                  primary={<a href={`tel:${lead.businessPhone}`} className="text-brand-600 hover:underline dark:text-brand-400">{lead.businessPhone}</a>}
                  secondary="Business phone · shown to customers"
                />
              )}
              {lead.businessAddress && (
                <InfoRow icon={<MapPin className="h-4 w-4" />} primary={lead.businessAddress} secondary="Business address" />
              )}
            </Panel>
          </div>

          {/* KYC */}
          <div className="mt-4">
            <LeadKycPanel lead={lead} />
          </div>

          {/* The space (parking only) */}
          {!isService && (lead.spaceName || lead.landmark || lead.description || lead.mapsUrl || lead.latitude != null) && (
            <div className="mt-4">
              <Panel title="The space" icon={<MapPin className="h-3.5 w-3.5" />}>
                {lead.landmark && (
                  <InfoRow icon={<MapPin className="h-4 w-4" />} primary={lead.landmark} secondary="Landmark" />
                )}
                {lead.description && (
                  <InfoRow icon={<FileText className="h-4 w-4" />} primary={lead.description} secondary="Description" />
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(lead.latitude != null && lead.longitude != null) && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900/60">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <code className="font-mono text-slate-700 dark:text-slate-200">
                        {Number(lead.latitude).toFixed(5)}, {Number(lead.longitude).toFixed(5)}
                      </code>
                    </div>
                  )}
                  {lead.mapsUrl && (
                    <a href={lead.mapsUrl} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
                    >
                      <MapPin className="h-3.5 w-3.5" /> Open in Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </Panel>
            </div>
          )}

          {/* Slots & pricing */}
          {!isService && (
            <div className="mt-4">
              <Panel
                title="Slots & pricing"
                icon={<Hash className="h-3.5 w-3.5" />}
                rightMeta={Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0
                  ? `${lead.slotGroups.reduce((s, g) => s + Number(g.count || 0), 0)} total`
                  : undefined}
              >
                {Array.isArray(lead.slotGroups) && lead.slotGroups.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {lead.slotGroups.map((g, i) => {
                      const meta = VEHICLE_META[g.vehicleType];
                      const Icon = meta?.icon ?? Car;
                      return (
                        <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                              <Icon className="h-4 w-4 text-brand-600" /> {meta?.label ?? g.vehicleType}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                              {g.count} slots
                            </span>
                          </div>
                          <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                            <IndianRupee className="h-3 w-3" /> {groupPrice(g)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3 text-sm">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-900/60">
                      <Hash className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-semibold">{lead.spaceDetails?.totalSlots ?? lead.slotsApprox ?? '-'}</span>
                      <span className="text-slate-500">slots</span>
                    </span>
                    {lead.spaceDetails && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                        {priceList(lead.spaceDetails)}
                      </span>
                    )}
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* Amenities */}
          {!isService && Array.isArray(lead.amenityIds) && lead.amenityIds.length > 0 && (
            <div className="mt-4">
              <Panel title="Amenities" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                <div className="flex flex-wrap gap-1.5">
                  {lead.amenityIds.map((id) => (
                    <span key={id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                      {amenityNameById.get(id) ?? id}
                    </span>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* Photos */}
          {!isService && Array.isArray(lead.photos) && lead.photos.length > 0 && (
            <div className="mt-4">
              <Panel
                title="Photos"
                icon={<ImageIcon className="h-3.5 w-3.5" />}
                rightMeta={`${lead.photos.length} image${lead.photos.length === 1 ? '' : 's'}`}
              >
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {lead.photos.map((p) => (
                    <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer"
                      className="group relative block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60"
                    >
                      <img src={p.url} alt="Space" className="h-24 w-full object-cover transition group-hover:scale-105" loading="lazy" />
                      <span className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">Open</span>
                    </a>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          {/* Service extras */}
          {isService && lead.serviceCategory && (
            <div className="mt-4">
              <Panel title="Service" icon={<Wrench className="h-3.5 w-3.5" />}>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  {lead.serviceCategory}
                </span>
              </Panel>
            </div>
          )}

          {/* Notes */}
          {lead.notes && (
            <div className="mt-4">
              <Panel title="Notes from applicant" icon={<FileText className="h-3.5 w-3.5" />}>
                <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{lead.notes}</p>
              </Panel>
            </div>
          )}

          {/* Rejection reason */}
          {lead.status === 'REJECTED' && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-800/50 dark:bg-red-900/20">
              <div className="flex items-start gap-2">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">Rejection reason</p>
                  <p className="mt-1 text-sm text-red-800 dark:text-red-200">
                    {lead.rejectionNote || <span className="italic text-red-500/80">No reason recorded (legacy rejection).</span>}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Action error */}
          {actionError && (
            <p role="alert" className="mt-4 rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              {actionError}
            </p>
          )}
        </div>

        {/* Footer — action bar */}
        <div className="border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          {lead.status === 'APPROVED' ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              {isService ? 'Approved.' : fullSubmission ? 'Approved · listing is live.' : 'Converted to vendor.'}
            </p>
          ) : lead.status === 'REJECTED' ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <XCircle className="h-4 w-4 text-red-500" />
                Rejected · vendor can edit &amp; resubmit.
              </p>
              <button
                onClick={() => onEdit(lead)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit on vendor's behalf
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onEdit(lead)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                {isService ? (
                  <button
                    onClick={() => onApprove(lead.id)}
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                ) : fullSubmission ? (
                  <>
                    <button
                      onClick={() => onApprove(lead.id)}
                      disabled={isPending}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
                      Approve &amp; publish
                    </button>
                    <span className="text-[11px] text-slate-500">Creates the vendor &amp; live listing in one step.</span>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => onMakeVendor(lead)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Make as Vendor
                    </button>
                    <span className="text-[11px] text-slate-500">Legacy request · create the vendor manually.</span>
                  </>
                )}
              </div>
              <button
                onClick={() => onRejectClick(lead)}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-800/50 dark:hover:bg-red-900/20"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// LeadKycPanel — KYC display + inline edit for the detail drawer
// Reads from VendorKyc (approved vendors) → UserKyc → lead intake snapshot.
// ─────────────────────────────────────────────────────────────────────────────

const LeadKycPanel = ({ lead }: { lead: Lead }) => {
  const qc       = useQueryClient();
  const fileRef  = useRef<HTMLInputElement>(null);
  const [editing, setEditing]     = useState(false);
  const [numDraft, setNumDraft]   = useState('');
  const [pickedFile, setFile]     = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr]             = useState('');

  const vendorObj = lead.user?.vendor ?? null;

  // Best available KYC: VendorKyc (approved) → UserKyc (pre-approval) → lead snapshot
  const kycData = vendorObj?.kyc
    ?? (lead.user?.kyc
        ? { aadharNumber: lead.user.kyc.aadharNumber, aadharDocUrl: lead.user.kyc.aadharDocUrl,
            status: lead.user.kyc.verifiedAt ? 'VERIFIED' as const : 'PENDING_REVIEW' as const,
            verifiedAt: lead.user.kyc.verifiedAt ?? null }
        : null)
    ?? ((lead.aadharNumber || lead.aadharDocUrl)
        ? { aadharNumber: lead.aadharNumber ?? null, aadharDocUrl: lead.aadharDocUrl ?? null,
            status: 'PENDING_REVIEW' as const, verifiedAt: null }
        : null);

  const hasNumber  = Boolean((kycData?.aadharNumber ?? '').trim());
  const hasDoc     = Boolean(kycData?.aadharDocUrl);
  const bothFilled = hasNumber && hasDoc;
  const isVerified = kycData?.status === 'VERIFIED';
  const canApprove = Boolean(vendorObj) && bothFilled && !isVerified;

  const badge = !hasNumber && !hasDoc
    ? { label: 'Not submitted',       cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' }
    : !bothFilled
    ? { label: 'Partially submitted', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
    : isVerified
    ? { label: 'KYC Verified',        cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' }
    : { label: 'Pending verification',cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };

  const refresh = () => qc.invalidateQueries({ queryKey: ['vendor-leads'] });

  const saveKyc = useMutation({
    mutationFn: async () => {
      let docUrl = kycData?.aadharDocUrl ?? null;
      if (pickedFile) {
        setUploading(true);
        const fd = new FormData();
        fd.append('file', pickedFile);
        const { data } = await api.post<{ url: string }>('/uploads/documents', fd);
        docUrl = data.url;
        setUploading(false);
      }
      if (vendorObj) {
        await api.patch(`/admin/vendors/${vendorObj.id}`, {
          aadharNumber: numDraft.trim() || null,
          aadharDocUrl: docUrl,
        });
      } else {
        await api.put(`/admin/vendor-leads/${lead.id}/edit`, {
          aadharNumber: numDraft.trim() || null,
          aadharDocUrl: docUrl,
        });
      }
    },
    onSuccess: () => { refresh(); setEditing(false); setFile(null); setErr(''); },
    onError: (e: any) => { setUploading(false); setErr(e?.response?.data?.error?.message ?? 'Could not save.'); },
  });

  const approve = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendorObj!.id}/aadhaar/approve`),
    onSuccess: refresh,
    onError: (e: any) => setErr(e?.response?.data?.error?.message ?? 'Could not approve.'),
  });

  const reject = useMutation({
    mutationFn: () => api.post(`/admin/vendors/${vendorObj!.id}/aadhaar/reject`),
    onSuccess: refresh,
    onError: (e: any) => setErr(e?.response?.data?.error?.message ?? 'Could not reject.'),
  });

  const openEdit = () => {
    setNumDraft(kycData?.aadharNumber ?? '');
    setFile(null);
    setErr('');
    setEditing(true);
  };

  return (
    <Panel
      title="KYC (Aadhaar)"
      icon={<Shield className="h-3.5 w-3.5" />}
      rightMeta={
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${badge.cls}`}>
            {badge.label}
          </span>
          {!editing && (
            <button
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
              onClick={openEdit}
            >
              <Pencil className="h-3 w-3" />
              {hasNumber || hasDoc ? 'Update' : 'Add'}
            </button>
          )}
        </div>
      }
    >
      {!editing && (
        <div className="flex flex-wrap items-center gap-3">
          {hasNumber ? (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900/60">
              <Shield className="h-3.5 w-3.5 text-slate-400" />
              <code className="font-mono text-xs font-semibold tracking-wider text-slate-800 dark:text-slate-100">
                {kycData!.aadharNumber}
              </code>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
              No Aadhaar number
            </div>
          )}
          {hasDoc ? (
            <a href={kycData!.aadharDocUrl!} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
            >
              <FileText className="h-3.5 w-3.5" /> View document <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
              <FileText className="h-3.5 w-3.5" /> No document uploaded
            </div>
          )}
        </div>
      )}

      {/* Approve / Reject — only when vendor exists and both fields are present but not yet verified */}
      {!editing && canApprove && (
        <div className="mt-2 flex items-center gap-2">
          <button
            disabled={approve.isPending || reject.isPending}
            onClick={() => approve.mutate()}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {approve.isPending ? 'Approving…' : 'Approve KYC'}
          </button>
          <button
            disabled={approve.isPending || reject.isPending}
            onClick={() => reject.mutate()}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-400"
          >
            <XCircle className="h-3.5 w-3.5" />
            {reject.isPending ? 'Rejecting…' : 'Reject'}
          </button>
        </div>
      )}

      {/* Inline edit form */}
      {editing && (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Aadhar Number
            </label>
            <input
              type="text"
              maxLength={20}
              value={numDraft}
              onChange={(e) => setNumDraft(e.target.value.replace(/\s/g, ''))}
              placeholder="12-digit Aadhar number"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Aadhar Document
            </label>
            {pickedFile ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/60">
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                <span className="min-w-0 flex-1 truncate text-xs text-slate-700 dark:text-slate-200">{pickedFile.name}</span>
                <button onClick={() => setFile(null)} className="text-xs text-slate-400 hover:text-slate-600">Remove</button>
              </div>
            ) : hasDoc ? (
              <a href={kycData!.aadharDocUrl!} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
                <ExternalLink className="h-3 w-3" /> View current document
              </a>
            ) : (
              <p className="text-xs text-slate-400">No document uploaded yet.</p>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ''; }}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={saveKyc.isPending || uploading}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              <Upload className="h-3 w-3" />
              {pickedFile || hasDoc ? 'Choose different file' : 'Upload document (image or PDF)'}
            </button>
            {hasDoc && !pickedFile && (
              <p className="mt-1 text-[11px] text-slate-400">Picking a new file will replace the existing one and reset verification.</p>
            )}
          </div>
          {err && <p className="text-xs text-red-600 dark:text-red-400">{err}</p>}
          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => { setEditing(false); setFile(null); setErr(''); }}
              disabled={saveKyc.isPending || uploading}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              onClick={() => { setErr(''); saveKyc.mutate(); }}
              disabled={saveKyc.isPending || uploading}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saveKyc.isPending || uploading
                ? <><Loader2 className="h-3 w-3 animate-spin" /> Saving…</>
                : 'Save KYC'}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Panel & InfoRow — layout primitives for the detail drawer
// ─────────────────────────────────────────────────────────────────────────────

const Panel = ({
  title, icon, rightMeta, children,
}: {
  title: string;
  icon?: React.ReactNode;
  rightMeta?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
      <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        {icon && <span className="text-slate-400">{icon}</span>}
        {title}
      </h4>
      {rightMeta && (
        <span className="text-[11px] font-medium text-slate-500">{rightMeta}</span>
      )}
    </div>
    <div className="space-y-3 px-4 py-3">{children}</div>
  </div>
);

const InfoRow = ({
  icon, primary, secondary,
}: {
  icon: React.ReactNode;
  primary: React.ReactNode;
  secondary?: React.ReactNode;
}) => (
  <div className="flex items-start gap-2.5">
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <div className="break-words text-sm font-medium text-slate-800 dark:text-slate-100">{primary}</div>
      {secondary && (
        <div className="mt-0.5 text-[11px] text-slate-500">{secondary}</div>
      )}
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// LeadEditDrawer — right-side slide-over for admin to tweak a lead's fields
// ─────────────────────────────────────────────────────────────────────────────

type EditForm = {
  businessName:    string;
  businessPhone:   string;
  businessAddress: string;
  spaceName:       string;
  pincode:         string;
  state:           string;
  city:            string;
  district:        string;
  area:            string;
  addressLine:     string;
  landmark:        string;
  mapsUrl:         string;
  latitude:        string;
  longitude:       string;
  description:     string;
  notes:           string;
  slotGroups:      SlotGroup[];
  amenityIds:      string[];
  photos:          Photo[];
};

const emptyForm = (lead: Lead): EditForm => ({
  businessName:    lead.businessName    ?? '',
  businessPhone:   lead.businessPhone   ?? '',
  businessAddress: lead.businessAddress ?? '',
  spaceName:       lead.spaceName       ?? '',
  pincode:         lead.pincode         ?? '',
  state:           lead.state           ?? '',
  city:            lead.city            ?? '',
  district:        lead.district        ?? '',
  area:            lead.area            ?? '',
  addressLine:     lead.addressLine     ?? '',
  landmark:        lead.landmark        ?? '',
  mapsUrl:         lead.mapsUrl         ?? '',
  latitude:        lead.latitude  != null ? String(lead.latitude)  : '',
  longitude:       lead.longitude != null ? String(lead.longitude) : '',
  description:     lead.description     ?? '',
  notes:           lead.notes           ?? '',
  slotGroups:      Array.isArray(lead.slotGroups) && lead.slotGroups.length
    ? lead.slotGroups.map((g) => ({ ...g }))
    : [],
  amenityIds:      Array.isArray(lead.amenityIds) ? [...lead.amenityIds] : [],
  photos:          Array.isArray(lead.photos)     ? [...lead.photos]     : [],
});

const LeadEditDrawer = ({
  lead, amenities, onClose, onSaved,
}: {
  lead: Lead;
  amenities: Amenity[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const [form, setForm]   = useState<EditForm>(() => emptyForm(lead));
  const [error, setError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Pincode lookup
  const [pincodeState, setPincodeState] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const [areaOptions, setAreaOptions]   = useState<string[]>([]);
  const lastLookedUp = useRef('');

  useEffect(() => {
    const p = form.pincode.replace(/\D/g, '');
    if (p.length !== 6) { if (p.length === 0) lastLookedUp.current = ''; return; }
    if (p === lastLookedUp.current) return;
    lastLookedUp.current = p;
    setPincodeState('loading');
    api.get<{ state: string; city: string; district: string; area: string; places: { name: string }[] }>(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (!data?.state) throw new Error('not found');
        const places = Array.isArray(data.places) ? data.places : [];
        const names: string[] = places.length ? places.map((pl) => pl.name) : (data.area ? [data.area] : []);
        setForm((f) => ({
          ...f,
          city:     data.city     ?? f.city,
          state:    data.state    ?? f.state,
          district: data.district ?? f.district,
          area:     f.area || (names[0] ?? ''),
        }));
        setAreaOptions(names);
        setPincodeState('found');
      })
      .catch(() => setPincodeState('error'));
  }, [form.pincode]);

  // Maps URL → lat/lng (manual Apply, not auto)
  const [mapsApplying, setMapsApplying]   = useState(false);
  const [mapsApplyError, setMapsApplyError] = useState<string | null>(null);
  const [mapsApplied, setMapsApplied]     = useState(false);

  const applyMapsUrl = async () => {
    const raw = form.mapsUrl.trim();
    if (!raw) return;
    setMapsApplyError(null);
    const inline = parseMapsLatLng(raw);
    if (inline) {
      setForm((f) => ({ ...f, latitude: String(inline.lat), longitude: String(inline.lng) }));
      setMapsApplied(true);
      return;
    }
    if (!/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl|maps\.google\.com|(?:www\.)?google\.com)\b/i.test(raw)) {
      setMapsApplyError("No coordinates found. Paste a full Google Maps URL containing '@lat,lng', or a maps.app.goo.gl short link.");
      return;
    }
    setMapsApplying(true);
    try {
      const { data } = await api.get<{ lat: number; lng: number }>('/util/resolve-maps', { params: { url: raw } });
      setForm((f) => ({ ...f, latitude: String(data.lat), longitude: String(data.lng) }));
      setMapsApplied(true);
    } catch {
      setMapsApplyError('Could not resolve coordinates from this link. Try a full URL from the browser address bar.');
    } finally {
      setMapsApplying(false);
    }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        businessName:    form.businessName.trim()    || undefined,
        businessPhone:   form.businessPhone.trim()   || null,
        businessAddress: form.businessAddress.trim() || null,
        spaceName:       form.spaceName.trim()       || null,
        city:            form.city.trim()            || undefined,
        pincode:         form.pincode.trim()         || null,
        state:           form.state.trim()           || null,
        district:        form.district.trim()        || null,
        area:            form.area.trim()            || null,
        addressLine:     form.addressLine.trim()     || null,
        landmark:        form.landmark.trim()        || null,
        description:     form.description.trim()     || null,
        mapsUrl:         form.mapsUrl.trim()         || null,
        latitude:        form.latitude  !== '' ? Number(form.latitude)  : null,
        longitude:       form.longitude !== '' ? Number(form.longitude) : null,
        notes:           form.notes.trim()           || null,
        amenityIds:      form.amenityIds,
        photos:          form.photos,
        slotGroups:      form.slotGroups
          .filter((g) => g.count && Number(g.count) > 0)
          .map((g) => ({
            vehicleType: g.vehicleType,
            count:       Number(g.count),
            hourly:      g.hourly  != null && String(g.hourly)  !== '' ? Number(g.hourly)  : null,
            daily:       g.daily   != null && String(g.daily)   !== '' ? Number(g.daily)   : null,
            monthly:     g.monthly != null && String(g.monthly) !== '' ? Number(g.monthly) : null,
          })),
      };
      return api.put(`/admin/vendor-leads/${lead.id}/edit`, payload);
    },
    onSuccess: () => onSaved(),
    onError: (e) => {
      const resp = (e as { response?: { data?: { error?: { message?: string } } } }).response;
      setError(resp?.data?.error?.message ?? 'Could not save the changes.');
    },
  });

  const uploadPhoto = async (file: File) => {
    setError(null);
    if (form.photos.length >= 10) { setError('Up to 10 photos only.'); return; }
    setUploadingPhoto(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post<{ url: string; width: number; height: number }>('/util/lead-uploads/image', body);
      setForm((f) => ({ ...f, photos: [...f.photos, { url: data.url, width: data.width, height: data.height }] }));
    } catch {
      setError('Could not upload the photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const ALL_VEHICLE_TYPES = Object.keys(VEHICLE_META) as VehicleType[];

  const addSlotGroup = () => setForm((f) => {
    const used = new Set(f.slotGroups.map((g) => g.vehicleType));
    const next = ALL_VEHICLE_TYPES.find((vt) => !used.has(vt)) ?? 'FOUR_WHEELER';
    return { ...f, slotGroups: [...f.slotGroups, { vehicleType: next, count: 1 }] };
  });

  const updateSlotGroup = (i: number, patch: Partial<SlotGroup>) => setForm((f) => ({
    ...f,
    slotGroups: f.slotGroups.map((g, idx) => idx === i ? { ...g, ...patch } : g),
  }));

  const removeSlotGroup = (i: number) => setForm((f) => ({
    ...f,
    slotGroups: f.slotGroups.filter((_, idx) => idx !== i),
  }));

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit listing request"
        className="fixed inset-0 z-50 bg-slate-900/50"
        onClick={() => !save.isPending && onClose()}
      />
      <div
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-slate-50 shadow-2xl dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">Edit request</h3>
            <p className="truncate text-xs text-slate-500">{lead.spaceName || lead.businessName}</p>
          </div>
          <button onClick={onClose} disabled={save.isPending}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body (scrollable) */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-5">
            {/* Business */}
            <EditSection title="Business" icon={<Building2 className="h-3.5 w-3.5" />}>
              <EditField label="Business name" value={form.businessName} onChange={(v) => setForm((f) => ({ ...f, businessName: v }))} />
              <EditField label="Business phone" value={form.businessPhone} onChange={(v) => setForm((f) => ({ ...f, businessPhone: v.replace(/\D/g, '').slice(0, 10) }))} />
              <EditField label="Business address" value={form.businessAddress} onChange={(v) => setForm((f) => ({ ...f, businessAddress: v }))} multiline />
            </EditSection>

            {/* Space & address */}
            <EditSection title="The space" icon={<MapPin className="h-3.5 w-3.5" />}>
              <EditField label="Space name" value={form.spaceName} onChange={(v) => setForm((f) => ({ ...f, spaceName: v }))} />
              <div className="grid grid-cols-2 gap-3">
                {/* Pincode with lookup hint */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Pincode
                    {pincodeState === 'loading' && <span className="ml-1.5 text-[10px] font-normal text-slate-400">Looking up…</span>}
                    {pincodeState === 'found'   && <span className="ml-1.5 text-[10px] font-normal text-emerald-600">Auto-filled</span>}
                    {pincodeState === 'error'   && <span className="ml-1.5 text-[10px] font-normal text-rose-500">Not found</span>}
                  </label>
                  <input
                    type="tel" inputMode="numeric" maxLength={6}
                    value={form.pincode}
                    onChange={(e) => { setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })); setMapsApplied(false); }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-brand-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                {/* City — read-only, from pincode */}
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    City <span className="text-[10px] font-normal text-slate-400">From pincode</span>
                  </label>
                  <input
                    type="text" value={form.city} readOnly disabled
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    State <span className="text-[10px] font-normal text-slate-400">From pincode</span>
                  </label>
                  <input
                    type="text" value={form.state} readOnly disabled
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    District <span className="text-[10px] font-normal text-slate-400">From pincode</span>
                  </label>
                  <input
                    type="text" value={form.district} readOnly disabled
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />
                </div>
              </div>
              {/* Area — always a dropdown once pincode options load, free text otherwise */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Area / locality
                  {areaOptions.length > 0 && <span className="ml-1 font-normal text-slate-400">({areaOptions.length} found)</span>}
                </label>
                {areaOptions.length > 0 ? (
                  <select
                    value={form.area}
                    onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-brand-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Select locality…</option>
                    {areaOptions.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                ) : (
                  <input
                    type="text" value={form.area}
                    onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-brand-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
              </div>
              <EditField label="Full address" value={form.addressLine} onChange={(v) => setForm((f) => ({ ...f, addressLine: v }))} multiline />
              <EditField label="Landmark" value={form.landmark} onChange={(v) => setForm((f) => ({ ...f, landmark: v }))} />
              <EditField label="Description" value={form.description} onChange={(v) => setForm((f) => ({ ...f, description: v }))} multiline />
              {/* Maps URL — paste URL and click Apply to extract lat/lng */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Google Maps URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="url" value={form.mapsUrl}
                    onChange={(e) => { setForm((f) => ({ ...f, mapsUrl: e.target.value })); setMapsApplied(false); setMapsApplyError(null); }}
                    placeholder="https://maps.app.goo.gl/… or full URL"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-brand-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={applyMapsUrl}
                    disabled={!form.mapsUrl.trim() || mapsApplying}
                    className="shrink-0 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                  >
                    {mapsApplying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Apply'}
                  </button>
                </div>
                {mapsApplied && !mapsApplyError && (
                  <p className="mt-1 text-[11px] text-emerald-600">Coordinates extracted — lat/lng updated below.</p>
                )}
                {mapsApplyError && (
                  <p className="mt-1 text-[11px] text-rose-500">{mapsApplyError}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <EditField label="Latitude"  value={form.latitude}  onChange={(v) => setForm((f) => ({ ...f, latitude:  v }))} />
                <EditField label="Longitude" value={form.longitude} onChange={(v) => setForm((f) => ({ ...f, longitude: v }))} />
              </div>
            </EditSection>

            {/* Slot groups */}
            <EditSection title="Slots & pricing" icon={<Hash className="h-3.5 w-3.5" />}
              right={
                <button type="button" onClick={addSlotGroup}
                  disabled={form.slotGroups.length >= ALL_VEHICLE_TYPES.length}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" /> Add group
                </button>
              }
            >
              {form.slotGroups.length === 0 ? (
                <p className="text-xs italic text-slate-500">No slot groups. Click "Add group" above.</p>
              ) : form.slotGroups.map((g, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-2">
                    <select
                      value={g.vehicleType}
                      onChange={(e) => updateSlotGroup(i, { vehicleType: e.target.value as VehicleType })}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    >
                      {ALL_VEHICLE_TYPES.map((vt) => {
                        const usedByOther = form.slotGroups.some((sg, j) => j !== i && sg.vehicleType === vt);
                        return (
                          <option key={vt} value={vt} disabled={usedByOther}>
                            {VEHICLE_META[vt].label}
                          </option>
                        );
                      })}
                    </select>
                    <input
                      type="number" min={1}
                      value={g.count}
                      onChange={(e) => updateSlotGroup(i, { count: Number(e.target.value) || 1 })}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                      placeholder="Slots"
                    />
                    <button type="button" onClick={() => removeSlotGroup(i)}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <PriceInput label="₹/hr"  value={g.hourly}  onChange={(v) => updateSlotGroup(i, { hourly:  v })} />
                    <PriceInput label="₹/day" value={g.daily}   onChange={(v) => updateSlotGroup(i, { daily:   v })} />
                    <PriceInput label="₹/mo"  value={g.monthly} onChange={(v) => updateSlotGroup(i, { monthly: v })} />
                  </div>
                </div>
              ))}
            </EditSection>

            {/* Amenities */}
            {amenities.length > 0 && (
              <EditSection title="Amenities" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                <div className="flex flex-wrap gap-1.5">
                  {amenities.map((a) => {
                    const on = form.amenityIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setForm((f) => ({
                          ...f,
                          amenityIds: on ? f.amenityIds.filter((x) => x !== a.id) : [...f.amenityIds, a.id],
                        }))}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          on
                            ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {on && <CheckCircle2 className="h-3 w-3" />}
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </EditSection>
            )}

            {/* Photos */}
            <EditSection title="Photos" icon={<ImageIcon className="h-3.5 w-3.5" />}
              right={<span className="text-[11px] text-slate-500">{form.photos.length}/10</span>}
            >
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {form.photos.map((p) => (
                  <div key={p.url} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60">
                    <img src={p.url} alt="" className="h-20 w-full object-cover" loading="lazy" />
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, photos: f.photos.filter((x) => x.url !== p.url) }))}
                      className="absolute right-1 top-1 rounded-full bg-slate-900/80 p-1 text-white opacity-0 transition group-hover:opacity-100"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {form.photos.length < 10 && (
                  <label className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white text-xs text-slate-500 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900">
                    {uploadingPhoto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>{uploadingPhoto ? 'Uploading...' : 'Add photo'}</span>
                    <input type="file" accept="image/*" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(f); e.target.value = ''; }}
                    />
                  </label>
                )}
              </div>
            </EditSection>

            {/* Notes */}
            <EditSection title="Notes" icon={<FileText className="h-3.5 w-3.5" />}>
              <EditField label="Internal notes" value={form.notes} onChange={(v) => setForm((f) => ({ ...f, notes: v }))} multiline />
            </EditSection>

            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-50 p-2.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            disabled={save.isPending}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            Save changes
          </button>
        </div>
      </div>
    </>
  );
};

const EditSection = ({
  title, icon, right, children,
}: {
  title: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
      <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
        {icon && <span className="text-slate-400">{icon}</span>}
        {title}
      </h4>
      {right}
    </div>
    <div className="space-y-3 px-4 py-3">{children}</div>
  </div>
);

const EditField = ({
  label, value, onChange, placeholder, multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) => (
  <div>
    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</label>
    {multiline ? (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    ) : (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    )}
  </div>
);

const PriceInput = ({
  label, value, onChange,
}: {
  label: string;
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
}) => (
  <label className="block">
    <span className="mb-0.5 block text-[11px] font-semibold text-slate-500">{label}</span>
    <input
      type="number"
      min={0}
      value={value ?? ''}
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === '' ? undefined : Number(v));
      }}
      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
    />
  </label>
);
