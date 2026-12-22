import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, Car, HeartPulse, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { StatusChip } from '@ps/ui/mui';

export interface QrFilters { q: string; vehicleType: string | null; state: string | null; city: string | null }
export const EMPTY_QR_FILTERS: QrFilters = { q: '', vehicleType: null, state: null, city: null };

export const hasActiveQrFilters = (f: QrFilters) => !!(f.q || f.vehicleType || f.state || f.city);

export const useDebounced = <T,>(value: T, ms = 300): T => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

/** Query params for the admin list endpoints. `searchKey` differs per endpoint (`q` vs `search`). */
export const qrFilterParams = (f: QrFilters, searchKey: 'q' | 'search') => ({
  [searchKey]: f.q.trim() || undefined,
  vehicleType: f.vehicleType ?? undefined,
  state: f.state ?? undefined,
  city: f.city ?? undefined,
});

/** State / city option lists for the QR filters; cities narrow to the chosen state. */
export const useQrLocationOptions = (selectedState: string | null) => {
  const { data } = useQuery<{ locations: { state: string; city: string }[] }>({
    queryKey: ['admin-qr-filter-options'],
    queryFn: async () => (await api.get('/admin/qr/filter-options')).data,
    staleTime: 60_000,
  });
  const locations = data?.locations ?? [];

  const states = useMemo(() => [...new Set(locations.map((l) => l.state))].sort(), [locations]);
  const cities = useMemo(
    () => [...new Set(locations.filter((l) => !selectedState || l.state === selectedState).map((l) => l.city))].sort(),
    [locations, selectedState],
  );
  return { locations, states, cities };
};

export const VehicleTypeBadge = ({ type }: { type: string | null | undefined }) => {
  const bike = type === 'BIKE';
  const Icon = bike ? Bike : Car;
  return <StatusChip tone={bike ? 'warning' : 'info'} dot={false} icon={<Icon size={12} />} label={bike ? 'Bike' : 'Car'} />;
};

export interface EmergencyInfo {
  public: boolean;
  bloodGroup: string | null;
  medicalNotes: string | null;
  contacts: { id: string; name: string; relation: string | null; phone: string; showPublic: boolean }[];
}

/** Emergency (ICE) details — shown to admin whether or not the customer made the public card visible. */
export const EmergencyBlock = ({ info }: { info: EmergencyInfo | null | undefined }) => {
  if (!info || (!info.bloodGroup && !info.medicalNotes && info.contacts.length === 0)) {
    return <p className="text-xs text-slate-400">No emergency details added.</p>;
  }
  return (
    <div className="space-y-1 text-sm">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <HeartPulse className="h-3.5 w-3.5" /> Emergency details
        <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] normal-case', info.public ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800')}>
          {info.public ? 'Card public' : 'Card off'}
        </span>
      </p>
      {info.bloodGroup && <p>Blood group: <span className="font-medium">{info.bloodGroup}</span></p>}
      {info.medicalNotes && <p>Medical notes: <span className="font-medium">{info.medicalNotes}</span></p>}
      {info.contacts.map((c) => (
        <p key={c.id} className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {c.name}{c.relation ? ` (${c.relation})` : ''}, {' '}
          <a href={`tel:${c.phone}`} onClick={(e) => e.stopPropagation()} className="text-brand-600 hover:underline">{c.phone}</a>
          {!c.showPublic && <span className="text-xs text-slate-400">(hidden on card)</span>}
        </p>
      ))}
    </div>
  );
};
