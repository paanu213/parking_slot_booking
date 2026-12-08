import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { Stack, Box, Typography } from '@ps/ui/mui';
import { api } from '@/lib/api';
import { Dropzone } from '@ps/ui';

interface Image {
  id: string;
  url: string;
  sortOrder: number;
}

interface Props {
  locationId: string;
  images: Image[];
}

export const LocationImages = ({ locationId, images }: Props) => {
  const qc = useQueryClient();

  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [showSuccess, setShowSuccess] = useState(false);
  const pendingRef = useRef<string[]>([]);
  pendingRef.current = pendingPreviews;

  useEffect(
    () => () => {
      pendingRef.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      const res = await api.post(`/vendor/locations/${locationId}/images`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: () => {
      pendingPreviews.forEach((u) => URL.revokeObjectURL(u));
      setPendingPreviews([]);
      qc.invalidateQueries({ queryKey: ['vendor-spaces'] });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2500);
    },
  });

  const handleFiles = (files: File[]) => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPendingPreviews(urls);
    upload.mutate(files);
  };

  const remove = useMutation({
    mutationFn: (imageId: string) =>
      api.delete(`/vendor/locations/${locationId}/images/${imageId}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-spaces'] }),
  });

  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="subtitle2" fontWeight={700}>Photos</Typography>
        {showSuccess && (
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: 'success.main' }}>
            <CheckCircle2 size={13} />
            <Typography variant="caption" fontWeight={500}>Uploaded successfully</Typography>
          </Stack>
        )}
      </Stack>

      {(sorted.length > 0 || pendingPreviews.length > 0) && (
        <Box sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
          gap: 1,
        }}>
          {sorted.map((img) => (
            <Box key={img.id}
              sx={{
                position: 'relative', aspectRatio: '1 / 1',
                overflow: 'hidden', borderRadius: 1.5,
                border: 1, borderColor: 'divider',
                '&:hover .delete-btn': { opacity: 1 },
              }}
            >
              <Box component="img" src={img.url} alt="" loading="lazy" decoding="async"
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <Box component="button" type="button"
                className="delete-btn"
                onClick={() => { if (confirm('Delete this photo?')) remove.mutate(img.id); }}
                disabled={remove.isPending}
                aria-label="Delete photo"
                sx={{
                  position: 'absolute', top: 6, right: 6,
                  width: 26, height: 26, borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  bgcolor: 'rgba(0,0,0,0.6)', color: 'white', border: 'none',
                  cursor: 'pointer', opacity: 0, transition: 'opacity 0.15s',
                  '&:hover': { bgcolor: 'error.main' },
                  '&:disabled': { opacity: 0.5 },
                }}
              >
                <Trash2 size={13} />
              </Box>
            </Box>
          ))}

          {upload.isPending &&
            pendingPreviews.map((url, i) => (
              <Box key={`pending-${i}`}
                sx={{
                  position: 'relative', aspectRatio: '1 / 1',
                  overflow: 'hidden', borderRadius: 1.5,
                  border: '2px dashed', borderColor: 'primary.main',
                  bgcolor: 'action.hover',
                }}
              >
                <Box component="img" src={url} alt=""
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.5 }} />
                <Stack alignItems="center" justifyContent="center" spacing={0.5}
                  sx={{
                    position: 'absolute', inset: 0,
                    bgcolor: 'rgba(255,255,255,0.6)',
                  }}
                >
                  <Loader2 size={20} className="animate-spin" style={{ color: 'var(--mui-palette-primary-main, #6366f1)' }} />
                  <Typography variant="caption" sx={{ fontSize: 10, fontWeight: 500, color: 'primary.dark' }}>
                    Uploading…
                  </Typography>
                </Stack>
              </Box>
            ))}
        </Box>
      )}

      <Dropzone
        onFiles={handleFiles}
        disabled={upload.isPending}
        hint={
          upload.isPending
            ? `Uploading ${pendingPreviews.length} image${pendingPreviews.length !== 1 ? 's' : ''}…`
            : `JPEG, PNG or WebP, up to 5 MB each${sorted.length > 0 ? ` · ${sorted.length} uploaded` : ''}`
        }
      />

      {upload.isError && (
        <Typography variant="caption" color="error.main">
          Upload failed, {(upload.error as any)?.response?.data?.message ?? 'please try again.'}
        </Typography>
      )}
    </Stack>
  );
};
