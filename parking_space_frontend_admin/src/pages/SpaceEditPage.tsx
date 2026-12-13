import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Save, MapPin, Loader2, CheckCircle2, Trash2,
  Bike, Car, Truck, Plus, CalendarCheck,
} from 'lucide-react';
import {
  DesignSystemProvider, ToastProvider,
  Card as DsCard, Button as DsButton,
  TextField, Select, FormRow, StatusChip,
  Stack, Box, Typography, Grid,
} from '@ps/ui/mui';
import { api } from '@/lib/api';
import { Dropzone } from '@ps/ui';

interface Amenity { id: string; name: string; icon: string; description?: string }
interface LocationImage { id: string; url: string; sortOrder: number }
interface Slot {
  id: string; code: string; vehicleType: string;
  hourlyPrice: number; dailyPrice?: number | null; monthlyPrice?: number | null;
  status: 'ACTIVE' | 'INACTIVE';
}
interface Space {
  id: string; name: string; description?: string;
  addressLine: string; landmark?: string | null; area?: string | null;
  district?: string | null; city: string; state: string; pincode: string;
  latitude: number; longitude: number;
  approvalStatus: string; isActive: boolean;
  vendor: { businessName: string; user: { fullName: string; email: string } };
  images: LocationImage[];
  slots: Slot[];
  amenities: { amenityId: string; amenity: Amenity }[];
}

const parseGoogleMapsUrl = (url: string): { lat: number; lng: number } | null => {
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
  const qMatch = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) return { lat: parseFloat(qMatch[1]), lng: parseFloat(qMatch[2]) };
  const llMatch = url.match(/[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (llMatch) return { lat: parseFloat(llMatch[1]), lng: parseFloat(llMatch[2]) };
  return null;
};

const VT_OPTIONS = [
  { value: 'TWO_WHEELER',  label: '2-Wheeler',       Icon: Bike  },
  { value: 'FOUR_WHEELER', label: '4-Wheeler (Car)', Icon: Car   },
  { value: 'HEAVY',        label: 'Heavy Vehicle',   Icon: Truck },
] as const;

const VT_MAP: Record<string, { Icon: typeof Car; label: string }> = {
  TWO_WHEELER:  { Icon: Bike,  label: '2-Wheeler' },
  FOUR_WHEELER: { Icon: Car,   label: '4-Wheeler' },
  HEAVY:        { Icon: Truck, label: 'Heavy' },
  CAR:          { Icon: Car,   label: '4-Wheeler' },
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <DsCard title={title} sx={{ mb: 2.5 }}>
    {children}
  </DsCard>
);

const SpaceEditPageBody = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: space, isLoading } = useQuery<Space>({
    queryKey: ['admin-space', id],
    queryFn: async () => (await api.get(`/admin/spaces/${id}`)).data,
    enabled: !!id,
  });

  const { data: amenityData } = useQuery<{ items: Amenity[] }>({
    queryKey: ['admin-amenities'],
    queryFn: async () => (await api.get('/admin/amenities')).data,
  });
  const allAmenities = amenityData?.items ?? [];

  const [form, setForm] = useState({
    name: '', description: '', addressLine: '', landmark: '', area: '', district: '', city: '',
    state: '', pincode: '', latitude: '', longitude: '',
  });
  const [mapsUrl, setMapsUrl] = useState('');
  const [mapsError, setMapsError] = useState('');
  const [pincodeStatus, setPincodeStatus] = useState<'idle' | 'loading' | 'found' | 'error'>('idle');
  const pincodeRef = useRef('');
  const [areas, setAreas] = useState<string[]>([]);
  const areaRef = useRef('');
  const [detailsSaved, setDetailsSaved] = useState(false);

  const [selectedAmenities, setSelectedAmenities] = useState<Set<string>>(new Set());

  const [newSlot, setNewSlot] = useState({
    code: '', vehicleType: 'FOUR_WHEELER', hourlyPrice: '', dailyPrice: '', monthlyPrice: '',
  });
  const [editingSlot, setEditingSlot] = useState<string | null>(null);
  const [slotEdit, setSlotEdit] = useState({
    code: '', vehicleType: '', hourlyPrice: '', dailyPrice: '', monthlyPrice: '',
  });

  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const pendingRef = useRef<string[]>([]);
  pendingRef.current = pendingPreviews;
  useEffect(() => () => { pendingRef.current.forEach((u) => URL.revokeObjectURL(u)); }, []);

  useEffect(() => {
    if (!space) return;
    setForm({
      name:        space.name,
      description: space.description ?? '',
      addressLine: space.addressLine,
      landmark:    space.landmark ?? '',
      area:        space.area ?? '',
      district:    space.district ?? '',
      city:        space.city,
      state:       space.state,
      pincode:     space.pincode,
      latitude:    String(space.latitude),
      longitude:   String(space.longitude),
    });
    areaRef.current = space.area ?? '';
    setAreas(space.area ? [space.area] : []);
    setSelectedAmenities(new Set(space.amenities.map((a) => a.amenityId)));
  }, [space]);

  useEffect(() => {
    const p = form.pincode.replace(/\D/g, '');
    if (p.length !== 6 || p === pincodeRef.current) return;
    const isInitial = pincodeRef.current === '';
    pincodeRef.current = p;
    setPincodeStatus('loading');
    if (!isInitial) {
      setAreas([]);
      areaRef.current = '';
      setForm((f) => ({ ...f, area: '' }));
    }
    const withCurrent = (list: string[]) => {
      const current = areaRef.current.trim();
      return current && !list.includes(current) ? [current, ...list] : list;
    };
    api.get(`/util/pincode/${p}`)
      .then(({ data }) => {
        if (data?.state) {
          if (!isInitial) setForm((f) => ({ ...f, district: data.district ?? '', city: data.city ?? f.city, state: data.state }));
          const places = Array.isArray(data.places) ? data.places : [];
          setAreas(withCurrent(places.length ? places.map((pl: any) => pl.name) : [data.area].filter(Boolean)));
          setPincodeStatus('found');
        } else {
          setPincodeStatus('error');
        }
      })
      .catch(() => setPincodeStatus('error'));
  }, [form.pincode]);

  const handleExtractCoords = () => {
    setMapsError('');
    const coords = parseGoogleMapsUrl(mapsUrl.trim());
    if (!coords) {
      setMapsError('Could not find coordinates. Paste the full URL from the address bar.');
      return;
    }
    setForm((f) => ({ ...f, latitude: String(coords.lat), longitude: String(coords.lng) }));
  };

  const invalidateSpace = () => {
    // Prefix invalidate so both the CUID- and displayId-keyed cache entries
    // (`['admin-space', 'SP0018']` vs `['admin-space', '<cuid>']`) get hit.
    qc.invalidateQueries({ queryKey: ['admin-space'] });
    qc.invalidateQueries({ queryKey: ['space-details'] });
  };
  const invalidateSpaces = () => qc.invalidateQueries({ queryKey: ['admin-spaces'] });

  const saveDetails = useMutation({
    mutationFn: () => api.patch(`/admin/spaces/${id}`, {
      ...form,
      latitude:  Number(form.latitude),
      longitude: Number(form.longitude),
    }),
    onSuccess: () => {
      invalidateSpace(); invalidateSpaces();
      setDetailsSaved(true);
      setTimeout(() => setDetailsSaved(false), 2500);
    },
  });

  const uploadImages = useMutation({
    mutationFn: async (files: File[]) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      return (await api.post(`/admin/locations/${id}/images`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })).data;
    },
    onSuccess: () => {
      pendingPreviews.forEach((u) => URL.revokeObjectURL(u));
      setPendingPreviews([]);
      invalidateSpace();
    },
  });

  const deleteImage = useMutation({
    mutationFn: (imageId: string) => api.delete(`/admin/locations/${id}/images/${imageId}`),
    onSuccess: invalidateSpace,
  });

  const saveAmenities = useMutation({
    mutationFn: () =>
      api.put(`/admin/locations/${id}/amenities`, { amenityIds: [...selectedAmenities] }),
    onSuccess: () => { invalidateSpace(); invalidateSpaces(); },
  });

  const addSlot = useMutation({
    mutationFn: () => {
      const dp = newSlot.dailyPrice.trim();
      const mp = newSlot.monthlyPrice.trim();
      return api.post(`/admin/locations/${id}/slots`, {
        code:        newSlot.code.trim(),
        vehicleType: newSlot.vehicleType,
        hourlyPrice: Number(newSlot.hourlyPrice),
        ...(dp !== '' && Number(dp) > 0 ? { dailyPrice:   Number(dp) } : {}),
        ...(mp !== '' && Number(mp) > 0 ? { monthlyPrice: Number(mp) } : {}),
      });
    },
    onSuccess: () => {
      setNewSlot({ code: '', vehicleType: 'FOUR_WHEELER', hourlyPrice: '', dailyPrice: '', monthlyPrice: '' });
      invalidateSpace(); invalidateSpaces();
    },
  });

  const updateSlot = useMutation({
    mutationFn: ({ slotId }: { slotId: string }) => {
      const dp = slotEdit.dailyPrice.trim();
      const mp = slotEdit.monthlyPrice.trim();
      return api.patch(`/admin/slots/${slotId}`, {
        code:         slotEdit.code.trim(),
        vehicleType:  slotEdit.vehicleType,
        hourlyPrice:  Number(slotEdit.hourlyPrice),
        dailyPrice:   dp === '' ? null : Number(dp),
        monthlyPrice: mp === '' ? null : Number(mp),
      });
    },
    onSuccess: () => { setEditingSlot(null); invalidateSpace(); invalidateSpaces(); },
  });

  const toggleSlotStatus = useMutation({
    mutationFn: ({ slotId, status }: { slotId: string; status: string }) =>
      api.patch(`/admin/slots/${slotId}/status`, { status }),
    onSuccess: () => { invalidateSpace(); invalidateSpaces(); },
  });

  const deleteSlot = useMutation({
    mutationFn: (slotId: string) => api.delete(`/admin/slots/${slotId}`),
    onSuccess: () => { invalidateSpace(); invalidateSpaces(); },
  });

  if (isLoading) {
    return (
      <Box sx={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 size={32} className="animate-spin" color="var(--mui-palette-primary-main, #6366f1)" />
      </Box>
    );
  }

  if (!space) {
    return <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>Space not found.</Box>;
  }

  const images = [...(space.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <Box sx={{ mx: 'auto', maxWidth: 768, p: 3 }}>
      <DsButton
        variant="text" tone="neutral" size="small"
        startIcon={<ArrowLeft size={14} />}
        onClick={() => navigate('/spaces')}
        sx={{ ml: -1, mb: 1 }}
      >
        Spaces
      </DsButton>

      <Box sx={{ mb: 3 }}>
        <Typography variant="h3" fontWeight={700}>{space.name}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {space.vendor?.businessName}, {space.vendor?.user?.email}
        </Typography>
      </Box>

      <Section title="Basic Details">
        <Stack spacing={2}>
          <FormRow label="Space / Business Name" required>
            <TextField fullWidth value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </FormRow>

          <FormRow label="Description">
            <TextField fullWidth multiline rows={3}
              placeholder="Parking type, access instructions, highlights..."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormRow>

          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={4}>
              <FormRow label="Pincode" required
                error={pincodeStatus === 'error' ? 'Not found, fill manually.' : undefined}
              >
                <Box sx={{ position: 'relative' }}>
                  <TextField fullWidth inputProps={{ maxLength: 6 }}
                    value={form.pincode}
                    onChange={(e) => { setForm((f) => ({ ...f, pincode: e.target.value })); setPincodeStatus('idle'); }}
                  />
                  {pincodeStatus === 'loading' && (
                    <Loader2 className="animate-spin" size={16}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                    />
                  )}
                  {pincodeStatus === 'found' && (
                    <CheckCircle2 size={16}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', color: '#10b981' }}
                    />
                  )}
                </Box>
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormRow label={<>District <Typography component="span" variant="caption" color="text.disabled">(auto)</Typography></>}>
                <TextField fullWidth placeholder="District" value={form.district}
                  onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormRow label="State" required>
                <TextField fullWidth value={form.state}
                  onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                />
              </FormRow>
            </Grid>
          </Grid>

          <FormRow label={<>City / Town <Typography component="span" variant="caption" color="text.disabled">(auto from pincode, edit if needed)</Typography></>}
            required
          >
            <TextField fullWidth placeholder="City / town" value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </FormRow>

          <FormRow label="Street Address" required>
            <TextField fullWidth placeholder="Building, street, landmark..."
              value={form.addressLine}
              onChange={(e) => setForm((f) => ({ ...f, addressLine: e.target.value }))}
            />
          </FormRow>

          <Grid container spacing={1.5}>
            <Grid item xs={12} sm={6}>
              <FormRow label={
                <>Area / Locality
                  {areas.length > 0 && (
                    <Typography component="span" variant="caption" color="text.disabled" sx={{ ml: 0.75 }}>
                      ({areas.length} found for this pincode)
                    </Typography>
                  )}
                </>
              }>
                {areas.length > 0 ? (
                  <Select fullWidth value={form.area}
                    onChange={(v) => { areaRef.current = String(v); setForm((f) => ({ ...f, area: String(v) })); }}
                    options={[
                      { value: '', label: 'Select the area...' },
                      ...areas.map((n) => ({ value: n, label: n })),
                    ]}
                  />
                ) : (
                  <TextField fullWidth
                    placeholder="Enter a pincode above to pick an area, or type it in"
                    value={form.area}
                    onChange={(e) => { areaRef.current = e.target.value; setForm((f) => ({ ...f, area: e.target.value })); }}
                  />
                )}
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormRow label="Landmark">
                <TextField fullWidth
                  placeholder="e.g. Near City Mall, opposite metro station"
                  value={form.landmark}
                  onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))}
                />
              </FormRow>
            </Grid>
          </Grid>

          <Box>
            <Typography variant="body2" fontWeight={500}>Google Maps Location</Typography>
            <Typography variant="caption" color="text.disabled" display="block" sx={{ mb: 1 }}>
              Open location in Google Maps, copy URL, paste below to auto-extract coordinates.
            </Typography>
            <Stack direction="row" spacing={1}>
              <TextField fullWidth size="small"
                placeholder="https://www.google.com/maps/place/.../@lat,lng,..."
                value={mapsUrl}
                onChange={(e) => { setMapsUrl(e.target.value); setMapsError(''); }}
              />
              <DsButton variant="outline" tone="neutral" size="small"
                startIcon={<MapPin size={14} />}
                onClick={handleExtractCoords}
                sx={{ flexShrink: 0 }}
              >
                Extract
              </DsButton>
            </Stack>
            {mapsError && (
              <Typography variant="caption" color="error.main" sx={{ mt: 0.5, display: 'block' }}>{mapsError}</Typography>
            )}
            <Grid container spacing={1} sx={{ mt: 1 }}>
              <Grid item xs={6}>
                <FormRow label="Latitude" required>
                  <TextField fullWidth size="small" type="number"
                    inputProps={{ step: 'any' }}
                    placeholder="e.g. 17.3850"
                    value={form.latitude}
                    onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                  />
                </FormRow>
              </Grid>
              <Grid item xs={6}>
                <FormRow label="Longitude" required>
                  <TextField fullWidth size="small" type="number"
                    inputProps={{ step: 'any' }}
                    placeholder="e.g. 78.4867"
                    value={form.longitude}
                    onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                  />
                </FormRow>
              </Grid>
            </Grid>
            {form.latitude && form.longitude && (
              <Typography variant="caption" color="success.main" sx={{ mt: 0.5, display: 'block' }}>
                ✓ {Number(form.latitude).toFixed(6)}, {Number(form.longitude).toFixed(6)}
              </Typography>
            )}
          </Box>

          <Stack direction="row" alignItems="center" spacing={1.5}>
            <DsButton startIcon={<Save size={14} />}
              disabled={saveDetails.isPending}
              onClick={() => saveDetails.mutate()}
            >
              {saveDetails.isPending ? 'Saving...' : 'Save Details'}
            </DsButton>
            {detailsSaved && (
              <Stack direction="row" alignItems="center" spacing={0.5}>
                <CheckCircle2 size={16} color="var(--mui-palette-success-main, #10b981)" />
                <Typography variant="body2" color="success.main">Saved</Typography>
              </Stack>
            )}
            {saveDetails.isError && (
              <Typography variant="body2" color="error.main">
                {(saveDetails.error as any)?.response?.data?.message ?? 'Save failed'}
              </Typography>
            )}
          </Stack>
        </Stack>
      </Section>

      <Section title="Photos">
        {(images.length > 0 || pendingPreviews.length > 0) && (
          <Box sx={{
            mb: 2, display: 'grid', gap: 1,
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
          }}>
            {images.map((img) => (
              <Box key={img.id}
                sx={{
                  position: 'relative', aspectRatio: '1', overflow: 'hidden',
                  borderRadius: 1, border: '1px solid', borderColor: 'divider',
                  '&:hover .photo-delete': { opacity: 1 },
                }}
              >
                <Box component="img" src={img.url} alt="" loading="lazy"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <Box
                  component="button"
                  className="photo-delete"
                  onClick={() => { if (confirm('Delete this photo?')) deleteImage.mutate(img.id); }}
                  disabled={deleteImage.isPending}
                  sx={{
                    position: 'absolute', top: 6, right: 6,
                    bgcolor: 'rgba(0,0,0,0.6)', color: 'white',
                    border: 'none', borderRadius: '50%', p: 0.75,
                    cursor: 'pointer', opacity: 0,
                    transition: 'opacity 150ms, background-color 150ms',
                    '&:hover': { bgcolor: 'error.main' },
                  }}
                >
                  <Trash2 size={13} />
                </Box>
              </Box>
            ))}
            {uploadImages.isPending && pendingPreviews.map((url, i) => (
              <Box key={`p-${i}`}
                sx={{
                  position: 'relative', aspectRatio: '1', overflow: 'hidden',
                  borderRadius: 1, border: '2px dashed', borderColor: 'primary.light',
                  bgcolor: 'action.hover',
                }}
              >
                <Box component="img" src={url} alt=""
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.5 }}
                />
                <Box sx={{
                  position: 'absolute', inset: 0, display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                  bgcolor: 'rgba(255,255,255,0.6)',
                }}>
                  <Loader2 size={20} className="animate-spin" color="var(--mui-palette-primary-main, #6366f1)" />
                </Box>
              </Box>
            ))}
          </Box>
        )}
        <Dropzone
          disabled={uploadImages.isPending}
          hint={
            uploadImages.isPending
              ? `Uploading ${pendingPreviews.length} image${pendingPreviews.length !== 1 ? 's' : ''}...`
              : `JPEG, PNG or WebP, up to 5 MB each${images.length > 0 ? `, ${images.length} uploaded` : ''}`
          }
          onFiles={(files) => {
            setPendingPreviews(files.map((f) => URL.createObjectURL(f)));
            uploadImages.mutate(files);
          }}
        />
        {uploadImages.isError && (
          <Typography variant="caption" color="error.main" sx={{ mt: 1, display: 'block' }}>
            Upload failed, {(uploadImages.error as any)?.response?.data?.message ?? 'please try again.'}
          </Typography>
        )}
      </Section>

      <Section title="Parking Slots">
        <Stack spacing={1}>
          {(space.slots ?? []).map((slot) => {
            const vt = VT_MAP[slot.vehicleType] ?? { Icon: Car, label: slot.vehicleType };
            const isEd = editingSlot === slot.id;
            return (
              <Box key={slot.id}
                sx={{ overflow: 'hidden', borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}
              >
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ px: 1.5, py: 1.25 }}>
                  <Box sx={{
                    width: 36, height: 36, borderRadius: 1, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    bgcolor: 'action.hover',
                  }}>
                    <vt.Icon size={20} />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{slot.code}</Typography>
                    <Typography variant="caption" color="text.disabled">
                      {vt.label} · ₹{Number(slot.hourlyPrice).toLocaleString('en-IN')}/hr
                      {slot.dailyPrice   != null && Number(slot.dailyPrice)   > 0 && (
                        <> · ₹{Number(slot.dailyPrice).toLocaleString('en-IN')}/day</>
                      )}
                      {slot.monthlyPrice != null && Number(slot.monthlyPrice) > 0 && (
                        <> · ₹{Number(slot.monthlyPrice).toLocaleString('en-IN')}/mo</>
                      )}
                    </Typography>
                  </Box>
                  <StatusChip tone={slot.status === 'ACTIVE' ? 'success' : 'neutral'} label={slot.status} />
                  <Stack direction="row" spacing={0.5} flexShrink={0}>
                    <DsButton variant="text" tone="neutral" size="small"
                      startIcon={<CalendarCheck size={12} />}
                      onClick={() => navigate(`/slots/${slot.id}/bookings?backTo=${encodeURIComponent(`/spaces/${id}/edit`)}`)}
                    >
                      Bookings
                    </DsButton>
                    <DsButton variant="text" tone="neutral" size="small"
                      onClick={() => {
                        if (isEd) { setEditingSlot(null); return; }
                        setEditingSlot(slot.id);
                        setSlotEdit({
                          code:         slot.code,
                          vehicleType:  slot.vehicleType,
                          hourlyPrice:  String(slot.hourlyPrice),
                          dailyPrice:   slot.dailyPrice   != null ? String(slot.dailyPrice)   : '',
                          monthlyPrice: slot.monthlyPrice != null ? String(slot.monthlyPrice) : '',
                        });
                      }}
                    >
                      {isEd ? 'Cancel' : 'Edit'}
                    </DsButton>
                    <DsButton variant="text"
                      tone={slot.status === 'ACTIVE' ? 'neutral' : 'primary'}
                      size="small"
                      disabled={toggleSlotStatus.isPending}
                      onClick={() => toggleSlotStatus.mutate({
                        slotId: slot.id,
                        status: slot.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                      })}
                    >
                      {slot.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                    </DsButton>
                    <DsButton variant="text" tone="danger" size="small"
                      disabled={deleteSlot.isPending}
                      onClick={() => {
                        if (confirm(`Delete slot "${slot.code}"? This will also cancel any future bookings.`))
                          deleteSlot.mutate(slot.id);
                      }}
                    >
                      Delete
                    </DsButton>
                  </Stack>
                </Stack>

                {isEd && (
                  <Box sx={{ borderTop: '1px solid', borderColor: 'divider', bgcolor: 'action.hover', px: 1.5, py: 1.5 }}>
                    <Grid container spacing={1}>
                      <Grid item xs={12} sm={2.4}>
                        <FormRow label="Slot Code">
                          <TextField fullWidth size="small" value={slotEdit.code}
                            onChange={(e) => setSlotEdit((s) => ({ ...s, code: e.target.value }))}
                          />
                        </FormRow>
                      </Grid>
                      <Grid item xs={12} sm={2.4}>
                        <FormRow label="Vehicle Type">
                          <Select fullWidth size="small"
                            value={slotEdit.vehicleType}
                            onChange={(v) => setSlotEdit((s) => ({ ...s, vehicleType: String(v) }))}
                            options={VT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                          />
                        </FormRow>
                      </Grid>
                      <Grid item xs={6} sm={2.4}>
                        <FormRow label="Hourly (₹)">
                          <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                            value={slotEdit.hourlyPrice}
                            onChange={(e) => setSlotEdit((s) => ({ ...s, hourlyPrice: e.target.value }))}
                          />
                        </FormRow>
                      </Grid>
                      <Grid item xs={6} sm={2.4}>
                        <FormRow label="Daily (₹)">
                          <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                            placeholder="Optional"
                            value={slotEdit.dailyPrice}
                            onChange={(e) => setSlotEdit((s) => ({ ...s, dailyPrice: e.target.value }))}
                          />
                        </FormRow>
                      </Grid>
                      <Grid item xs={12} sm={2.4}>
                        <FormRow label="Monthly (₹)">
                          <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                            placeholder="Optional"
                            value={slotEdit.monthlyPrice}
                            onChange={(e) => setSlotEdit((s) => ({ ...s, monthlyPrice: e.target.value }))}
                          />
                        </FormRow>
                      </Grid>
                    </Grid>
                    <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
                      Hourly is required. Daily and Monthly are optional tariffs (Monthly = 30-day subscription pass).
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                      <DsButton size="small"
                        disabled={updateSlot.isPending}
                        onClick={() => updateSlot.mutate({ slotId: slot.id })}
                      >
                        {updateSlot.isPending ? 'Saving...' : 'Save Slot'}
                      </DsButton>
                      <DsButton variant="text" tone="neutral" size="small" onClick={() => setEditingSlot(null)}>
                        Cancel
                      </DsButton>
                    </Stack>
                  </Box>
                )}
              </Box>
            );
          })}
        </Stack>

        <Box sx={{ mt: 2, borderRadius: 1.5, border: '1px dashed', borderColor: 'divider', p: 2 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1.5 }}>
            Add New Slot
          </Typography>
          <Grid container spacing={1}>
            <Grid item xs={12} sm={2.4}>
              <FormRow label="Slot Code" required>
                <TextField fullWidth size="small" placeholder="e.g. A1, B2"
                  value={newSlot.code}
                  onChange={(e) => setNewSlot((s) => ({ ...s, code: e.target.value }))}
                />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={2.4}>
              <FormRow label="Vehicle Type" required>
                <Select fullWidth size="small"
                  value={newSlot.vehicleType}
                  onChange={(v) => setNewSlot((s) => ({ ...s, vehicleType: String(v) }))}
                  options={VT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                />
              </FormRow>
            </Grid>
            <Grid item xs={6} sm={2.4}>
              <FormRow label="Hourly (₹)" required>
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                  placeholder="e.g. 30"
                  value={newSlot.hourlyPrice}
                  onChange={(e) => setNewSlot((s) => ({ ...s, hourlyPrice: e.target.value }))}
                />
              </FormRow>
            </Grid>
            <Grid item xs={6} sm={2.4}>
              <FormRow label="Daily (₹)">
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                  placeholder="Optional"
                  value={newSlot.dailyPrice}
                  onChange={(e) => setNewSlot((s) => ({ ...s, dailyPrice: e.target.value }))}
                />
              </FormRow>
            </Grid>
            <Grid item xs={12} sm={2.4}>
              <FormRow label="Monthly Pass (₹)">
                <TextField fullWidth size="small" type="number" inputProps={{ min: 0 }}
                  placeholder="Optional"
                  value={newSlot.monthlyPrice}
                  onChange={(e) => setNewSlot((s) => ({ ...s, monthlyPrice: e.target.value }))}
                />
              </FormRow>
            </Grid>
          </Grid>
          <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 1 }}>
            Hourly is required. Daily and Monthly are optional (Monthly = 30-day subscription pass).
          </Typography>
          <DsButton size="small" sx={{ mt: 1.5 }}
            startIcon={<Plus size={14} />}
            disabled={addSlot.isPending || !newSlot.code || !newSlot.hourlyPrice}
            onClick={() => addSlot.mutate()}
          >
            {addSlot.isPending ? 'Adding...' : 'Add Slot'}
          </DsButton>
          {addSlot.isError && (
            <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
              {(addSlot.error as any)?.response?.data?.message ?? 'Failed to add slot'}
            </Typography>
          )}
        </Box>
      </Section>

      <Section title="Amenities">
        {allAmenities.length === 0 ? (
          <Typography variant="body2" color="text.disabled">No amenities configured yet.</Typography>
        ) : (
          <>
            <Grid container spacing={1}>
              {allAmenities.map((a) => {
                const checked = selectedAmenities.has(a.id);
                return (
                  <Grid item xs={6} sm={4} key={a.id}>
                    <Box
                      component="label"
                      sx={{
                        display: 'flex', alignItems: 'center', gap: 1.5,
                        p: 1.5, borderRadius: 1.5, cursor: 'pointer',
                        border: '1px solid',
                        borderColor: checked ? 'primary.main' : 'divider',
                        bgcolor: checked ? 'primary.lighter' : 'background.paper',
                        transition: 'all 120ms',
                        '&:hover': { borderColor: checked ? 'primary.main' : 'primary.light' },
                      }}
                    >
                      <Box component="input" type="checkbox" checked={checked}
                        onChange={() =>
                          setSelectedAmenities((prev) => {
                            const next = new Set(prev);
                            checked ? next.delete(a.id) : next.add(a.id);
                            return next;
                          })
                        }
                      />
                      <Typography variant="body2" fontWeight={500}
                        sx={{ color: checked ? 'primary.dark' : 'text.primary' }}
                      >
                        {a.name}
                      </Typography>
                    </Box>
                  </Grid>
                );
              })}
            </Grid>
            <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mt: 2 }}>
              <DsButton startIcon={<Save size={14} />}
                disabled={saveAmenities.isPending}
                onClick={() => saveAmenities.mutate()}
              >
                {saveAmenities.isPending ? 'Saving...' : 'Save Amenities'}
              </DsButton>
              {saveAmenities.isSuccess && (
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <CheckCircle2 size={16} color="var(--mui-palette-success-main, #10b981)" />
                  <Typography variant="body2" color="success.main">Saved</Typography>
                </Stack>
              )}
            </Stack>
          </>
        )}
      </Section>
    </Box>
  );
};

export const SpaceEditPage = () => (
  <DesignSystemProvider mode="light">
    <ToastProvider>
      <SpaceEditPageBody />
    </ToastProvider>
  </DesignSystemProvider>
);
