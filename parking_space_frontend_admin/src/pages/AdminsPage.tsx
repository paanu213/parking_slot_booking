import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Plus, ShieldCheck, Shield, User, LayoutList,
  ToggleLeft, ToggleRight,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Card as DsCard, Button as DsButton,
  StatusChip, Modal, FormRow, TextField, Select,
  Stack, Box, Typography, Tabs, Tab, Avatar, Skeleton,
} from '@ps/ui/mui';
import { KebabMenu, MenuItem } from '@/components/KebabMenu';
import { api } from '@/lib/api';

type Role   = 'SUPER_ADMIN' | 'ADMIN' | 'SUB_ADMIN';
type Status = 'ACTIVE' | 'INACTIVE';

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: Status;
  createdAt: string;
}

interface CreateForm {
  email: string;
  fullName: string;
  password: string;
  role: 'ADMIN' | 'SUB_ADMIN';
}

const ROLE_META: Record<Role, { label: string; tone: 'primary' | 'info' | 'neutral'; Icon: typeof Shield }> = {
  SUPER_ADMIN: { label: 'Super Admin', tone: 'primary', Icon: ShieldCheck },
  ADMIN:       { label: 'Admin',       tone: 'info',    Icon: Shield },
  SUB_ADMIN:   { label: 'Sub-Admin',   tone: 'neutral', Icon: User },
};

type TabValue = 'ALL' | 'ADMIN' | 'SUB_ADMIN';

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

const initials = (name: string) =>
  name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// ── Create Admin Modal ────────────────────────────────────────────────────────
const CreateAdminModal = ({
  open, onClose, onCreated,
}: {
  open: boolean; onClose: () => void; onCreated: () => void;
}) => {
  const { register, handleSubmit, reset, formState, watch, setValue } = useForm<CreateForm>({
    defaultValues: { role: 'SUB_ADMIN' },
  });
  const role = watch('role');

  const create = useMutation({
    mutationFn: (v: CreateForm) => api.post('/admin/admins', v).then((r) => r.data),
    onSuccess: () => { reset(); onCreated(); },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add New Admin"
      subtitle="Create an Admin or Sub-Admin account."
      maxWidth="sm"
      footer={
        <>
          <DsButton variant="text" tone="neutral" onClick={onClose} disabled={create.isPending}>
            Cancel
          </DsButton>
          <DsButton
            type="submit"
            form="create-admin-form"
            loading={formState.isSubmitting || create.isPending}
          >
            Create Admin
          </DsButton>
        </>
      }
    >
      <Box component="form" id="create-admin-form" onSubmit={handleSubmit((v) => create.mutate(v))}>
        <Stack spacing={2}>
          <FormRow label="Full Name" required>
            <TextField fullWidth placeholder="Jane Doe" required {...register('fullName')} />
          </FormRow>
          <FormRow label="Email" required>
            <TextField fullWidth type="email" placeholder="jane@autosahay.com" required {...register('email')} />
          </FormRow>
          <FormRow label="Temporary Password" required hint="At least 8 characters.">
            <TextField fullWidth type="text" placeholder="Min. 8 characters" required inputProps={{ minLength: 8 }} {...register('password')} />
          </FormRow>
          <FormRow label="Role" required>
            <Select
              value={role}
              onChange={(v) => setValue('role', v as 'ADMIN' | 'SUB_ADMIN')}
              options={[
                { value: 'SUB_ADMIN', label: 'Sub-Admin' },
                { value: 'ADMIN',     label: 'Admin' },
              ]}
            />
          </FormRow>
          {create.isError && (
            <Box sx={{
              borderRadius: 1.5, px: 1.5, py: 1,
              bgcolor: 'rgba(225,29,72,0.08)', color: 'error.dark',
            }}>
              <Typography variant="caption">{(create.error as Error).message}</Typography>
            </Box>
          )}
        </Stack>
      </Box>
    </Modal>
  );
};

const AdminsPageBody = () => {
  const qc = useQueryClient();
  const [tab, setTab]               = useState<TabValue>('ALL');
  const [showCreate, setShowCreate] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/admins')).data,
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) =>
      api.patch(`/admin/admins/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const allUsers: AdminUser[] = data?.items ?? [];
  const filtered = tab === 'ALL' ? allUsers : allUsers.filter((u) => u.role === tab);

  const superAdmins = filtered.filter((u) => u.role === 'SUPER_ADMIN');
  const admins      = filtered.filter((u) => u.role === 'ADMIN');
  const subAdmins   = filtered.filter((u) => u.role === 'SUB_ADMIN');

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Admins"
        subtitle="Manage admin and sub-admin accounts. Only Super Admin can create or remove accounts."
        actions={
          <DsButton
            startIcon={<Plus size={14} />}
            size="small"
            onClick={() => setShowCreate(true)}
          >
            Add Admin
          </DsButton>
        }
      />

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v as TabValue)} variant="scrollable" scrollButtons="auto">
          <Tab value="ALL" label={<Stack direction="row" alignItems="center" spacing={0.75}><LayoutList size={15} /><span>All</span></Stack>} />
          <Tab value="ADMIN" label={<Stack direction="row" alignItems="center" spacing={0.75}><Shield size={15} /><span>Admins ({allUsers.filter((u) => u.role === 'ADMIN').length})</span></Stack>} />
          <Tab value="SUB_ADMIN" label={<Stack direction="row" alignItems="center" spacing={0.75}><User size={15} /><span>Sub-Admins ({allUsers.filter((u) => u.role === 'SUB_ADMIN').length})</span></Stack>} />
        </Tabs>
      </Box>

      {isLoading ? (
        <Stack spacing={1.5}>
          {[1, 2, 3].map((i) => <Skeleton key={i} variant="rectangular" height={64} />)}
        </Stack>
      ) : filtered.length === 0 ? (
        <DsCard sx={{ textAlign: 'center' }}>
          <Typography color="text.secondary">No admins found for this filter.</Typography>
        </DsCard>
      ) : (
        <Stack spacing={3}>
          {superAdmins.length > 0 && tab === 'ALL' && (
            <AdminGroup title="Super Admins" users={superAdmins}
              onToggleStatus={(u) => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
              isPending={toggleStatus.isPending} />
          )}
          {admins.length > 0 && (
            <AdminGroup title="Admins" users={admins}
              onToggleStatus={(u) => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
              isPending={toggleStatus.isPending} />
          )}
          {subAdmins.length > 0 && (
            <AdminGroup title="Sub-Admins" users={subAdmins}
              onToggleStatus={(u) => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
              isPending={toggleStatus.isPending} />
          )}
        </Stack>
      )}

      <CreateAdminModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); qc.invalidateQueries({ queryKey: ['admin-users'] }); }}
      />
    </Box>
  );
};

const AdminGroup = ({
  title, users, onToggleStatus, isPending,
}: {
  title: string;
  users: AdminUser[];
  onToggleStatus: (u: AdminUser) => void;
  isPending: boolean;
}) => (
  <Box>
    <Typography variant="caption" fontWeight={700} color="text.disabled"
      sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}
    >
      {title}
    </Typography>
    <DsCard disableContentPadding>
      {users.map((u, i) => {
        const rm = ROLE_META[u.role];
        return (
          <Stack
            key={u.id}
            direction="row" alignItems="center" spacing={2}
            sx={{
              px: 2, py: 1.5,
              borderTop: i === 0 ? 'none' : '1px solid',
              borderColor: 'divider',
            }}
          >
            <Avatar sx={{
              width: 40, height: 40, fontSize: 13, fontWeight: 700,
              background: 'linear-gradient(135deg, #2f66ff 0%, #1e40af 100%)', color: '#fff',
            }}>
              {initials(u.fullName)}
            </Avatar>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="body2" fontWeight={700} noWrap>{u.fullName}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">{u.email}</Typography>
            </Box>

            <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
              <StatusChip
                tone={rm.tone}
                label={
                  <Stack component="span" direction="row" alignItems="center" spacing={0.5}>
                    <rm.Icon size={12} /> {rm.label}
                  </Stack>
                }
              />
            </Box>

            <StatusChip
              tone={u.status === 'ACTIVE' ? 'success' : 'neutral'}
              label={u.status === 'ACTIVE' ? 'Active' : 'Inactive'}
            />

            <Typography variant="caption" color="text.disabled"
              sx={{ display: { xs: 'none', lg: 'block' }, flexShrink: 0 }}
            >
              Joined {fmtDate(u.createdAt)}
            </Typography>

            {u.role !== 'SUPER_ADMIN' && (
              <KebabMenu>
                <MenuItem
                  disabled={isPending}
                  icon={u.status === 'ACTIVE'
                    ? <ToggleLeft size={16} className="text-slate-400" />
                    : <ToggleRight size={16} className="text-emerald-500" />}
                  onClick={() => onToggleStatus(u)}
                >
                  {u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                </MenuItem>
              </KebabMenu>
            )}
          </Stack>
        );
      })}
    </DsCard>
  </Box>
);

export const AdminsPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <AdminsPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
