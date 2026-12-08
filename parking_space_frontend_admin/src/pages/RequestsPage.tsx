import { useState } from 'react';
import { Building2, Wrench } from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  PageHeader, Box, Tabs, Tab,
} from '@ps/ui/mui';
import { ListingRequests } from '@/components/ListingRequests';

type LeadType = 'PARKING' | 'SERVICE';

const TABS: { value: LeadType; label: string; icon: typeof Building2 }[] = [
  { value: 'PARKING', label: 'Parking space', icon: Building2 },
  { value: 'SERVICE', label: 'Service Req',   icon: Wrench },
];

/**
 * Partner requests from the customer site. Two kinds, switchable via the tabs:
 *  - Parking space → "List your space" submissions (convert into a vendor)
 *  - Service Req   → "Become a partner" submissions for upcoming auto services
 */
const RequestsPageBody = () => {
  const [tab, setTab] = useState<LeadType>('PARKING');

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Requests"
        subtitle="Partner requests from the customer website, parking-space listings and service partners."
      />

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{ mb: 2.5, minHeight: 36, '& .MuiTab-root': { minHeight: 36, textTransform: 'none' } }}
      >
        {TABS.map(({ value, label, icon: Icon }) => (
          <Tab
            key={value}
            value={value}
            label={label}
            iconPosition="start"
            icon={<Icon size={14} />}
          />
        ))}
      </Tabs>

      <ListingRequests leadType={tab} />
    </Box>
  );
};

export default function RequestsPage() {
  return (
    <DesignSystemProvider mode="light">
      <ToastProvider>
        <RequestsPageBody />
      </ToastProvider>
    </DesignSystemProvider>
  );
}
