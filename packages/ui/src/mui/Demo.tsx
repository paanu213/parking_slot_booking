/**
 * Self-contained showcase of every primitive. Import and mount this once from
 * any app to preview the design system — nothing in production imports it.
 *
 *   // e.g. in parking_space_frontend_admin/src/App.tsx (temporarily):
 *   import { DesignSystemDemo } from '@ps/ui/mui/Demo';
 *   <Route path="/design-system" element={<DesignSystemDemo />} />
 */
import { useState } from 'react';
import DashboardRoundedIcon from '@mui/icons-material/esm/DashboardRounded';
import ShoppingBagRoundedIcon from '@mui/icons-material/esm/ShoppingBagRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/esm/PeopleAltRounded';
import ArticleRoundedIcon from '@mui/icons-material/esm/ArticleRounded';
import StorefrontRoundedIcon from '@mui/icons-material/esm/StorefrontRounded';
import SettingsRoundedIcon from '@mui/icons-material/esm/SettingsRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/esm/NotificationsNoneRounded';
import SearchRoundedIcon from '@mui/icons-material/esm/SearchRounded';
import VisibilityRoundedIcon from '@mui/icons-material/esm/VisibilityRounded';
import GroupsRoundedIcon from '@mui/icons-material/esm/GroupsRounded';
import AddRoundedIcon from '@mui/icons-material/esm/AddRounded';
import FileDownloadRoundedIcon from '@mui/icons-material/esm/FileDownloadRounded';
import InboxRoundedIcon from '@mui/icons-material/esm/InboxRounded';
import {
  DesignSystemProvider, AppShell, Button, Card, StatCard, DataTable,
  Modal, SidePanel, PageHeader, StatusChip, EmptyState, FormRow,
  TextField, Select, ToastProvider, useToast,
  Box, Stack, Grid, Typography, IconButton, Chip,
} from '.';

interface DemoOrder { id: string; customer: string; total: number; status: 'PAID' | 'PENDING' | 'REFUNDED' }
const DEMO_ROWS: DemoOrder[] = [
  { id: '#83009', customer: 'Hybrid Active Noise Cancelling',  total: 124839, status: 'PAID' },
  { id: '#83001', customer: 'Casio G-Shock Shock Resistant',   total: 92662,  status: 'PENDING' },
  { id: '#83004', customer: 'SAMSUNG Galaxy S25 Ultra',        total: 74048,  status: 'REFUNDED' },
];

const DemoInner = () => {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [range, setRange] = useState<string | number>('30');

  return (
    <AppShell
      brand={<Typography variant="h5" fontWeight={800} color="primary">AutoSahay</Typography>}
      sidebarFooter={
        <Card sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', p: 2, borderRadius: 3 }}>
          <Typography variant="subtitle2" fontWeight={700}>Upgrade to Premium</Typography>
          <Typography variant="caption" sx={{ opacity: 0.85, display: 'block', mt: 0.5 }}>
            Unlock every dashboard widget.
          </Typography>
          <Button size="small" tone="neutral" variant="solid" sx={{ mt: 1.5, bgcolor: 'white', color: 'primary.main' }}>
            Upgrade
          </Button>
        </Card>
      }
      nav={[{
        items: [
          { key: 'dash',  label: 'Dashboard',   icon: <DashboardRoundedIcon fontSize="small" />, active: true },
          { key: 'ord',   label: 'Orders',      icon: <ShoppingBagRoundedIcon fontSize="small" />, badge: <Chip size="small" label="46" color="success" /> },
          { key: 'prod',  label: 'Products',    icon: <ArticleRoundedIcon fontSize="small" /> },
          { key: 'cust',  label: 'Customers',   icon: <PeopleAltRoundedIcon fontSize="small" /> },
          { key: 'store', label: 'Online Store', icon: <StorefrontRoundedIcon fontSize="small" /> },
          { key: 'set',   label: 'Settings',    icon: <SettingsRoundedIcon fontSize="small" /> },
        ],
      }]}
      headerCenter={
        <TextField
          placeholder="Search anything…"
          InputProps={{ startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} /> }}
          sx={{ maxWidth: 360 }}
        />
      }
      headerRight={
        <>
          <IconButton><NotificationsNoneRoundedIcon /></IconButton>
          <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: 'primary.light' }} />
        </>
      }
    >
      <PageHeader
        title="Dashboard"
        subtitle="Last 30 days · comparison vs previous period"
        actions={
          <>
            <Select
              value={range}
              onChange={setRange}
              options={[
                { value: '7',  label: 'Last 7 days' },
                { value: '30', label: 'Last 30 days' },
                { value: '90', label: 'Last 90 days' },
              ]}
              sx={{ minWidth: 160 }}
            />
            <Button variant="outline" tone="neutral" startIcon={<AddRoundedIcon />}>Add widget</Button>
            <Button startIcon={<FileDownloadRoundedIcon />} onClick={() => toast.success('Report exported.')}>
              Export
            </Button>
          </>
        }
      />

      {/* KPI row */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {([
          { label: 'Page Views', value: '16,431', delta: 15.5,  icon: <VisibilityRoundedIcon fontSize="small" />, caption: 'vs 14,653 last period' },
          { label: 'Visitors',   value: '6,225',  delta: 8.4,   icon: <PeopleAltRoundedIcon fontSize="small" />,  caption: 'vs 5,732 last period',  iconTone: 'secondary' as const },
          { label: 'Click',      value: '2,732',  delta: -10.5, icon: <GroupsRoundedIcon fontSize="small" />,     caption: 'vs 3,294 last period',  iconTone: 'warning' as const },
          { label: 'Orders',     value: '1,224',  delta: -4.4,  icon: <ShoppingBagRoundedIcon fontSize="small" />,caption: 'vs 1,186 last period',  iconTone: 'error' as const },
        ]).map((k) => (
          <Grid item xs={12} sm={6} md={3} key={k.label}>
            <StatCard {...k} delta={{ pct: k.delta }} />
          </Grid>
        ))}
      </Grid>

      {/* Table + side column */}
      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <Card
            title="Best Selling Products"
            action={<IconButton size="small"><SettingsRoundedIcon fontSize="small" /></IconButton>}
            disableContentPadding
          >
            <DataTable
              rows={DEMO_ROWS}
              rowKey={(r) => r.id}
              columns={[
                { key: 'id',    header: 'ID',       render: (r) => <Typography variant="body2" color="text.secondary">{r.id}</Typography>, width: '80px' },
                { key: 'name',  header: 'Name',     render: (r) => <Typography variant="body2" fontWeight={500}>{r.customer}</Typography> },
                { key: 'total', header: 'Revenue',  align: 'right', render: (r) => `₹${r.total.toLocaleString('en-IN')}` },
                {
                  key: 'st', header: 'Status', align: 'right',
                  render: (r) => (
                    <StatusChip
                      tone={r.status === 'PAID' ? 'success' : r.status === 'PENDING' ? 'warning' : 'danger'}
                      label={r.status}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Stack spacing={2}>
            <Card title="Modal + Panel demo">
              <Stack spacing={1.5}>
                <Button onClick={() => setModalOpen(true)}>Open modal</Button>
                <Button variant="outline" tone="neutral" onClick={() => setPanelOpen(true)}>
                  Open side panel
                </Button>
                <Button variant="text" tone="danger" onClick={() => toast.error('Something went wrong.')}>
                  Toast error
                </Button>
              </Stack>
            </Card>

            <Card title="Form elements">
              <Stack spacing={2}>
                <FormRow label="Full name" required>
                  <TextField placeholder="Jane Doe" />
                </FormRow>
                <FormRow label="Role" hint="Admin can approve requests.">
                  <Select
                    value=""
                    placeholder="Choose a role"
                    onChange={() => {}}
                    options={[
                      { value: 'owner', label: 'Owner' },
                      { value: 'admin', label: 'Admin' },
                    ]}
                  />
                </FormRow>
                <FormRow label="Short bio" error="This field is required.">
                  <TextField multiline rows={2} error placeholder="Tell us about yourself" />
                </FormRow>
              </Stack>
            </Card>

            <Card title="Status tones">
              <Stack direction="row" flexWrap="wrap" spacing={1}>
                <StatusChip tone="success" label="Approved" />
                <StatusChip tone="warning" label="Pending" />
                <StatusChip tone="danger"  label="Rejected" />
                <StatusChip tone="info"    label="Draft" />
                <StatusChip tone="primary" label="Live" />
                <StatusChip tone="neutral" label="Archived" />
              </Stack>
            </Card>
          </Stack>
        </Grid>
      </Grid>

      {/* Empty state */}
      <Box sx={{ mt: 3 }}>
        <Card title="Empty state">
          <EmptyState
            icon={<InboxRoundedIcon />}
            title="No orders yet"
            description="New orders will show up here as soon as they're placed."
            action={<Button startIcon={<AddRoundedIcon />}>Create order</Button>}
          />
        </Card>
      </Box>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm this action"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="text" tone="neutral" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button tone="danger" onClick={() => { setModalOpen(false); toast.success('Deleted.'); }}>
              Delete
            </Button>
          </>
        }
      >
        <Typography variant="body2">
          Any linked records will also be removed. Type the record name to confirm you understand.
        </Typography>
      </Modal>

      <SidePanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="Order #83009"
        subtitle="Hybrid Active Noise Cancelling"
        headerAction={<StatusChip tone="success" label="PAID" />}
        footer={
          <Stack direction="row" spacing={1} justifyContent="flex-end">
            <Button variant="outline" tone="neutral" onClick={() => setPanelOpen(false)}>Close</Button>
            <Button>Save changes</Button>
          </Stack>
        }
      >
        <Stack spacing={2}>
          <FormRow label="Customer"><TextField defaultValue="Ramisetti" /></FormRow>
          <FormRow label="Shipping address">
            <TextField multiline rows={3} defaultValue="Plot 42, Phase 1, Madhapur, Hyderabad 500081" />
          </FormRow>
          <FormRow label="Notes" hint="Internal only. Not visible to the customer.">
            <TextField multiline rows={2} />
          </FormRow>
        </Stack>
      </SidePanel>
    </AppShell>
  );
};

export const DesignSystemDemo = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <DemoInner />
    </ToastProvider>
  </DesignSystemProvider>
);
