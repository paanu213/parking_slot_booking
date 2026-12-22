import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search, UserRound, ToggleLeft, ToggleRight,
  CalendarCheck, Car, MapPin, ArrowUpDown, Pencil, Save,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, DataTable, type ColumnDef,
  Modal, FormRow, TextField, Select,
  Stack, Box, Typography, Grid, Avatar as MuiAvatar, Skeleton, IconButton, Tooltip,
} from '@ps/ui/mui';
import { InputAdornment } from '@mui/material';
import { api } from '@/lib/api';

interface RegisteredCustomer {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  _count: { bookings: number };
}

interface GuestCustomer {
  phone: string;
  name: string;
  vehicleNumber: string | null;
  vehicleModel: string | null;
  bookingCount: number;
  lastSeen: string;
  locations: string[];
}

type CustomerFilter = 'ALL' | 'GUESTS' | 'REGISTERED';
type SortKey        = 'newest' | 'oldest' | 'most_bookings' | 'fewest_bookings' | 'name_az';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'newest',          label: 'Newest first' },
  { key: 'oldest',          label: 'Oldest first' },
  { key: 'most_bookings',   label: 'Most bookings / visits' },
  { key: 'fewest_bookings', label: 'Fewest bookings / visits' },
  { key: 'name_az',         label: 'Name A-Z' },
];

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

let _debounceTimer: ReturnType<typeof setTimeout>;
const debounce = (fn: () => void, ms: number) => {
  clearTimeout(_debounceTimer);
  _debounceTimer = setTimeout(fn, ms);
};

const CustomerAvatar = ({ name, guest }: { name: string; guest?: boolean }) => (
  <MuiAvatar
    sx={{
      width: 32, height: 32, fontSize: 12, fontWeight: 700,
      bgcolor: guest ? 'warning.light' : 'primary.light',
      color: guest ? 'warning.dark' : 'primary.dark',
    }}
  >
    {(name?.[0] ?? '?').toUpperCase()}
  </MuiAvatar>
);

// ── Edit Customer Modal ──────────────────────────────────────────────────────
type EditTarget =
  | { kind: 'registered'; data: RegisteredCustomer }
  | { kind: 'guest';      data: GuestCustomer };

const EditCustomerModal = ({
  target, onClose, onSaved,
}: {
  target:  EditTarget;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const qc = useQueryClient();
  const isReg = target.kind === 'registered';

  const [form, setForm] = useState(() =>
    isReg
      ? {
          fullName: (target.data as RegisteredCustomer).fullName ?? '',
          email:    (target.data as RegisteredCustomer).email    ?? '',
          phone:    (target.data as RegisteredCustomer).phone    ?? '',
        }
      : {
          guestName:          (target.data as GuestCustomer).name          ?? '',
          guestPhone:         (target.data as GuestCustomer).phone         ?? '',
          guestVehicleNumber: (target.data as GuestCustomer).vehicleNumber ?? '',
          guestVehicleModel:  (target.data as GuestCustomer).vehicleModel  ?? '',
        },
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = useMutation({
    mutationFn: async () => {
      if (isReg) {
        const reg = target.data as RegisteredCustomer;
        const payload: Record<string, unknown> = {
          fullName: (form as any).fullName?.trim(),
          email:    (form as any).email?.trim(),
          phone:    (form as any).phone?.trim() || null,
        };
        return (await api.patch(`/admin/customers/${reg.id}`, payload)).data;
      } else {
        const g = target.data as GuestCustomer;
        const payload: Record<string, unknown> = {
          currentPhone:       g.phone,
          guestName:          (form as any).guestName?.trim(),
          guestPhone:         (form as any).guestPhone?.trim(),
          guestVehicleNumber: (form as any).guestVehicleNumber?.trim() || null,
          guestVehicleModel:  (form as any).guestVehicleModel?.trim()  || null,
        };
        return (await api.patch(`/admin/customers/guest`, payload)).data;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-customers'] });
      qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      onSaved();
      onClose();
    },
  });

  const set = (key: string, val: string) => setForm((f) => ({ ...f, [key]: val } as any));

  const errorMsg =
    (save.error as any)?.response?.data?.error?.message ??
    (save.error as any)?.response?.data?.message ??
    (save.isError ? 'Failed to save changes' : null);

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth="sm"
      title={`Edit ${isReg ? 'Registered Customer' : 'Walk-in Guest'}`}
      subtitle={isReg
        ? "Update the customer's account details."
        : "Updates apply to all of this guest's past direct bookings."}
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose} disabled={save.isPending}>
            Cancel
          </DsButton>
          <DsButton startIcon={<Save size={14} />} loading={save.isPending} onClick={() => save.mutate()}>
            Save Changes
          </DsButton>
        </>
      }
    >
      <Stack spacing={2}>
        {isReg ? (
          <>
            <FormRow label="Full Name" required>
              <TextField fullWidth value={(form as any).fullName} onChange={(e) => set('fullName', e.target.value)} />
            </FormRow>
            <FormRow label="Email" required>
              <TextField fullWidth type="email" value={(form as any).email} onChange={(e) => set('email', e.target.value)} />
            </FormRow>
            <FormRow label="Phone">
              <TextField
                fullWidth type="tel"
                inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                placeholder="10-digit mobile"
                value={(form as any).phone}
                onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
            </FormRow>
          </>
        ) : (
          <>
            <FormRow label="Guest Name" required>
              <TextField fullWidth value={(form as any).guestName} onChange={(e) => set('guestName', e.target.value)} />
            </FormRow>
            <FormRow label="Phone" required>
              <TextField
                fullWidth type="tel"
                inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                placeholder="10-digit mobile"
                value={(form as any).guestPhone}
                onChange={(e) => set('guestPhone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
            </FormRow>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <FormRow label="Vehicle Number">
                  <TextField fullWidth placeholder="e.g. TS09AB1234"
                    value={(form as any).guestVehicleNumber}
                    onChange={(e) => set('guestVehicleNumber', e.target.value)} />
                </FormRow>
              </Grid>
              <Grid item xs={6}>
                <FormRow label="Vehicle Model">
                  <TextField fullWidth placeholder="e.g. Honda City"
                    value={(form as any).guestVehicleModel}
                    onChange={(e) => set('guestVehicleModel', e.target.value)} />
                </FormRow>
              </Grid>
            </Grid>
            <Box sx={{
              border: '1px solid', borderColor: 'warning.light',
              bgcolor: 'rgba(245,158,11,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
            }}>
              <Typography variant="caption" color="warning.dark">
                Changes apply to every direct booking that currently has this guest's phone number ({(target.data as GuestCustomer).phone}).
              </Typography>
            </Box>
          </>
        )}

        {errorMsg && (
          <Box sx={{
            border: '1px solid', borderColor: 'error.light',
            bgcolor: 'rgba(225,29,72,0.08)', borderRadius: 1.5, px: 1.5, py: 1,
          }}>
            <Typography variant="caption" color="error.dark">{errorMsg}</Typography>
          </Box>
        )}
      </Stack>
    </Modal>
  );
};

const CustomersPageBody = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [search,    setSearch]    = useState('');
  const [apiSearch, setApiSearch] = useState('');
  const [filter,    setFilter]    = useState<CustomerFilter>('ALL');
  const [sort,      setSort]      = useState<SortKey>('newest');
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);

  const handleSearch = (val: string) => {
    setSearch(val);
    debounce(() => setApiSearch(val), 400);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['admin-customers', apiSearch],
    queryFn: async () =>
      (await api.get('/admin/customers', {
        params: apiSearch ? { search: apiSearch } : {},
      })).data as { registered: RegisteredCustomer[]; guests: GuestCustomer[] },
  });

  const toggleStatus = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/customers/${id}/status`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  const allRegistered: RegisteredCustomer[] = data?.registered ?? [];
  const allGuests: GuestCustomer[]          = data?.guests ?? [];

  type Row =
    | { kind: 'registered'; data: RegisteredCustomer; sortDate: number; sortBookings: number; sortName: string }
    | { kind: 'guest';      data: GuestCustomer;      sortDate: number; sortBookings: number; sortName: string };

  const rows = useMemo<Row[]>(() => {
    const regRows: Row[] = allRegistered.map((c) => ({
      kind: 'registered', data: c,
      sortDate: new Date(c.createdAt).getTime(),
      sortBookings: c._count.bookings,
      sortName: (c.fullName ?? '').toLowerCase(),
    }));

    const guestRows: Row[] = allGuests.map((g) => ({
      kind: 'guest', data: g,
      sortDate: new Date(g.lastSeen).getTime(),
      sortBookings: g.bookingCount,
      sortName: (g.name ?? '').toLowerCase(),
    }));

    let list: Row[] =
      filter === 'REGISTERED' ? regRows :
      filter === 'GUESTS'     ? guestRows :
      [...regRows, ...guestRows];

    switch (sort) {
      case 'newest':          list.sort((a, b) => b.sortDate     - a.sortDate);     break;
      case 'oldest':          list.sort((a, b) => a.sortDate     - b.sortDate);     break;
      case 'most_bookings':   list.sort((a, b) => b.sortBookings - a.sortBookings); break;
      case 'fewest_bookings': list.sort((a, b) => a.sortBookings - b.sortBookings); break;
      case 'name_az':         list.sort((a, b) => a.sortName.localeCompare(b.sortName)); break;
    }

    return list;
  }, [allRegistered, allGuests, filter, sort]);

  const counts: Record<CustomerFilter, number> = useMemo(() => ({
    ALL:        allRegistered.length + allGuests.length,
    REGISTERED: allRegistered.length,
    GUESTS:     allGuests.length,
  }), [allRegistered, allGuests]);

  const columns: readonly ColumnDef<Row>[] = [
    {
      key: 'customer', header: 'Customer',
      render: (row) => {
        if (row.kind === 'registered') {
          const c = row.data;
          return (
            <Stack
              component="button" type="button"
              direction="row" alignItems="center" spacing={1.5}
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/customers/${c.id}?name=${encodeURIComponent(c.fullName ?? '')}`);
              }}
              sx={{ background: 'none', border: 0, p: 0, cursor: 'pointer', textAlign: 'left' }}
            >
              <CustomerAvatar name={c.fullName} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} sx={{ '&:hover': { color: 'primary.main', textDecoration: 'underline' } }}>
                  {c.fullName || '-'}
                </Typography>
                <Typography variant="caption" color="text.disabled">{c.email}</Typography>
              </Box>
            </Stack>
          );
        }
        const g = row.data;
        return (
          <Stack
            component="button" type="button"
            direction="row" alignItems="center" spacing={1.5}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/customers/guest/${encodeURIComponent(g.phone)}?name=${encodeURIComponent(g.name ?? '')}`);
            }}
            sx={{ background: 'none', border: 0, p: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <CustomerAvatar name={g.name} guest />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600} sx={{ '&:hover': { color: 'primary.main', textDecoration: 'underline' } }}>
                {g.name || '-'}
              </Typography>
            </Box>
          </Stack>
        );
      },
    },
    {
      key: 'type', header: 'Type',
      render: (row) => row.kind === 'registered'
        ? <StatusChip tone="primary" label="Registered" />
        : <StatusChip tone="warning" label="Walk-in" />,
    },
    {
      key: 'phone', header: 'Phone',
      render: (row) => (
        <Typography variant="body2" color="text.secondary">
          {row.kind === 'registered' ? (row.data.phone ?? '-') : row.data.phone}
        </Typography>
      ),
    },
    {
      key: 'vehicle', header: 'Vehicle',
      render: (row) => {
        if (row.kind !== 'guest' || !row.data.vehicleNumber) {
          return <Typography variant="caption" color="text.disabled">-</Typography>;
        }
        return (
          <Stack direction="row" alignItems="center" spacing={0.75}>
            <Car size={14} color="var(--mui-palette-text-disabled, #94a3b8)" />
            <Box>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                {row.data.vehicleNumber}
              </Typography>
              {row.data.vehicleModel && (
                <Typography variant="caption" color="text.disabled" display="block">
                  {row.data.vehicleModel}
                </Typography>
              )}
            </Box>
          </Stack>
        );
      },
    },
    {
      key: 'bookings', header: 'Bookings',
      render: (row) => (
        <Stack direction="row" alignItems="center" spacing={0.75}>
          <CalendarCheck size={14} color="var(--mui-palette-text-disabled, #94a3b8)" />
          <Typography variant="body2" fontWeight={700}>
            {row.kind === 'registered' ? row.data._count.bookings : row.data.bookingCount}
          </Typography>
          {row.kind === 'guest' && (
            <Typography variant="caption" color="text.disabled">
              {row.data.bookingCount === 1 ? 'visit' : 'visits'}
            </Typography>
          )}
        </Stack>
      ),
    },
    {
      key: 'spaces', header: 'Spaces visited',
      render: (row) => {
        if (row.kind !== 'guest' || row.data.locations.length === 0) {
          return <Typography variant="caption" color="text.disabled">-</Typography>;
        }
        return (
          <Stack direction="row" spacing={0.5} flexWrap="wrap">
            {row.data.locations.slice(0, 2).map((loc) => (
              <StatusChip key={loc} tone="neutral"
                label={<Stack component="span" direction="row" alignItems="center" spacing={0.5}><MapPin size={10} />{loc}</Stack>}
              />
            ))}
            {row.data.locations.length > 2 && (
              <StatusChip tone="neutral" label={`+${row.data.locations.length - 2} more`} />
            )}
          </Stack>
        );
      },
    },
    {
      key: 'date', header: 'Date',
      render: (row) => (
        <Typography variant="caption" color="text.secondary">
          {fmtDate(row.kind === 'registered' ? row.data.createdAt : row.data.lastSeen)}
        </Typography>
      ),
    },
    {
      key: 'status', header: 'Status',
      render: (row) => row.kind === 'registered'
        ? <StatusChip tone={row.data.status === 'ACTIVE' ? 'success' : 'neutral'}
            label={row.data.status === 'ACTIVE' ? 'Active' : 'Inactive'} />
        : <Typography variant="caption" color="text.disabled">-</Typography>,
    },
    {
      key: 'actions', header: '', align: 'right',
      render: (row) => (
        <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="flex-end">
          <Tooltip title="Edit">
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); setEditTarget({ kind: row.kind, data: row.data } as EditTarget); }}>
              <Pencil size={14} />
            </IconButton>
          </Tooltip>
          {row.kind === 'registered' && (
            <Tooltip title={row.data.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}>
              <IconButton
                size="small"
                disabled={toggleStatus.isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`${row.data.status === 'ACTIVE' ? 'Deactivate' : 'Activate'} account for ${row.data.fullName}?`)) {
                    toggleStatus.mutate(row.data.id);
                  }
                }}
              >
                {row.data.status === 'ACTIVE'
                  ? <ToggleRight size={16} color="var(--mui-palette-success-main, #16a34a)" />
                  : <ToggleLeft size={16} />}
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Customers"
        subtitle="Registered accounts and walk-in guests across all vendors."
        actions={
          <TextField
            placeholder="Search name, phone, email, vehicle..."
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            sx={{ width: 320 }}
            InputProps={{
              startAdornment: <InputAdornment position="start"><Search size={14} /></InputAdornment>,
            }}
          />
        }
      />

      {/* Filters + sort */}
      <Stack
        direction="row" alignItems="center" justifyContent="space-between" spacing={1.5}
        flexWrap="wrap" sx={{ mb: 2 }}
      >
        <Stack direction="row" spacing={0.5} flexWrap="wrap">
          {(['ALL', 'GUESTS', 'REGISTERED'] as CustomerFilter[]).map((key) => (
            <DsButton
              key={key}
              variant={filter === key ? 'solid' : 'text'}
              tone={filter === key ? 'primary' : 'neutral'}
              size="small"
              onClick={() => setFilter(key)}
            >
              {key === 'ALL' ? 'All' : key === 'GUESTS' ? 'Walk-in Guests' : 'Registered Accounts'}
              <Box component="span" sx={{ ml: 0.75, fontWeight: 700, opacity: 0.8 }}>
                ({counts[key]})
              </Box>
            </DsButton>
          ))}
        </Stack>

        <Stack direction="row" alignItems="center" spacing={1}>
          <ArrowUpDown size={14} color="var(--mui-palette-text-disabled, #94a3b8)" />
          <Select
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            size="small"
            options={SORT_OPTIONS.map((o) => ({ value: o.key, label: o.label }))}
            sx={{ minWidth: 220 }}
          />
        </Stack>
      </Stack>

      {!isLoading && (
        <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 1 }}>
          Showing{' '}
          <Box component="span" fontWeight={700} color="text.secondary">{rows.length}</Box>
          {rows.length !== counts[filter] && (
            <> of <Box component="span" fontWeight={700} color="text.secondary">{counts[filter]}</Box></>
          )}
          {' '}customer{counts[filter] !== 1 ? 's' : ''}
        </Typography>
      )}

      {isLoading ? (
        <Stack spacing={1.5}>
          {[...Array(5)].map((_, i) => <Skeleton key={i} variant="rectangular" height={56} />)}
        </Stack>
      ) : rows.length === 0 ? (
        <DsCard sx={{ textAlign: 'center', py: 6 }}>
          <Stack alignItems="center" spacing={1.5}>
            <UserRound size={32} color="var(--mui-palette-text-disabled, #cbd5e1)" />
            <Typography variant="body2" color="text.disabled">
              {apiSearch ? 'No customers match your search.' : 'No customers yet.'}
            </Typography>
            <Typography variant="caption" color="text.disabled">
              Registered accounts and walk-in guests appear here.
            </Typography>
          </Stack>
        </DsCard>
      ) : (
        <DsCard disableContentPadding>
          <DataTable
            rows={rows}
            rowKey={(r) => r.kind === 'registered' ? `reg-${r.data.id}` : `guest-${r.data.phone}`}
            columns={columns}
            flush
          />
        </DsCard>
      )}

      {editTarget && (
        <EditCustomerModal
          target={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => setEditTarget(null)}
        />
      )}
    </Box>
  );
};

export const CustomersPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <CustomersPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
