/**
 * Shrink large photos in the browser before they are uploaded.
 *
 * Phones produce 3 to 8 MB photos. Uploading them as-is is slow on mobile data
 * and makes the server (shared Hostinger CPU) decode a huge image. Resizing to
 * at most MAX_EDGE px here sends roughly 200 to 500 KB instead, and the server's
 * own resize becomes cheap.
 *
 * Safe by design:
 *  - only JPEG / WebP photos over MIN_BYTES are touched (PNG is left alone so
 *    transparent logos/icons keep their transparency; PDFs are never touched);
 *  - EXIF rotation is applied, so photos stay the right way up;
 *  - if anything fails, or the result isn't smaller, the original file is sent.
 */
const MAX_EDGE = 2000;     // long edge; server stores ≤1600 px wide, docs stay legible
const MIN_BYTES = 400_000; // smaller files aren't worth re-encoding
const QUALITY = 0.85;
const SHRINKABLE = new Set(['image/jpeg', 'image/webp']);

export const shrinkImageFile = async (file: File): Promise<File> => {
  if (!SHRINKABLE.has(file.type) || file.size < MIN_BYTES) return file;
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) { bitmap.close(); return file; }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
};

/** Returns a copy of `fd` with every large photo shrunk (same keys, same order). */
export const shrinkFormDataImages = async (fd: FormData): Promise<FormData> => {
  const entries = [...fd.entries()];
  if (!entries.some(([, v]) => v instanceof File && SHRINKABLE.has(v.type) && v.size >= MIN_BYTES)) return fd;

  const out = new FormData();
  for (const [key, value] of entries) {
    if (value instanceof File) {
      const f = await shrinkImageFile(value);
      out.append(key, f, f.name);
    } else {
      out.append(key, value);
    }
  }
  return out;
};
