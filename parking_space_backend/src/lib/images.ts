import type SharpType from 'sharp';

// sharp is a native module, loaded on first use rather than at startup: if its
// binary ever fails to load on the host (e.g. Node too old for the installed
// version), only image uploads fail, not the whole API.
let sharpPromise: Promise<typeof SharpType> | null = null;
const loadSharp = () => (sharpPromise ??= import('sharp').then((m) => {
  // Shared hosting: by default sharp uses every CPU core for each image and
  // keeps a large decode cache, which spikes CPU to 100% during uploads. One
  // thread and no cache keeps an upload a slightly slower background task
  // instead of starving every other request.
  m.default.concurrency(1);
  m.default.cache(false);
  return m.default;
}));
import { nanoid } from 'nanoid';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';

// ── Allowed MIME types ────────────────────────────────────────────────────────
export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_DOC_MIMES   = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// ── R2 client (S3-compatible) ─────────────────────────────────────────────────
const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});

// ── Key builder — YYYY/MM/<prefix><id>.<ext> ──────────────────────────────────
const buildKey = (prefix: string, ext: string): string => {
  const now  = new Date();
  const yyyy = String(now.getFullYear());
  const mm   = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${prefix}${nanoid(16)}.${ext}`;
};

// ── Upload a buffer to R2 and return the public URL ───────────────────────────
const upload = async (key: string, body: Buffer, contentType: string): Promise<string> => {
  await r2.send(new PutObjectCommand({
    Bucket:      env.R2_BUCKET_NAME,
    Key:         key,
    Body:        body,
    ContentType: contentType,
    // Every key is unique (nanoid), so a stored file never changes: let
    // browsers and Cloudflare cache it for a year instead of re-downloading.
    CacheControl: 'public, max-age=31536000, immutable',
  }));
  return `${env.R2_PUBLIC_URL}/${key}`;
};

// ── StoredImage (keeps the same shape the rest of the app expects) ────────────
export interface StoredImage {
  id:           string;
  relativePath: string; // the R2 object key, e.g. 2026/05/abc.webp
  url:          string;
  width:        number;
  height:       number;
  size:         number;
}

// ── Store a parking-space / location image (compressed WebP) ─────────────────
export const storeImageBuffer = async (buffer: Buffer): Promise<StoredImage> => {
  const id  = nanoid(16);
  const key = buildKey('', 'webp').replace(/[^/]+$/, `${id}.webp`); // keep YYYY/MM/ prefix

  const { data, info } = await (await loadSharp())(buffer)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });

  const url = await upload(key, data, 'image/webp');

  return { id, relativePath: key, url, width: info.width, height: info.height, size: info.size };
};

// ── Store an amenity icon (small square, compressed WebP) ─────────────────────
export const storeIconBuffer = async (buffer: Buffer): Promise<StoredImage> => {
  const id  = nanoid(16);
  const key = buildKey('icon-', 'webp').replace(/icon-[^/]+$/, `icon-${id}.webp`);

  const { data, info } = await (await loadSharp())(buffer)
    .rotate()
    .resize(96, 96, { fit: 'cover', position: 'centre' })
    .webp({ quality: 90 })
    .toBuffer({ resolveWithObject: true });

  const url = await upload(key, data, 'image/webp');

  return { id, relativePath: key, url, width: info.width, height: info.height, size: info.size };
};

// ── Store a document (Aadhar etc.) — image or PDF ────────────────────────────
export const storeDocumentBuffer = async (
  buffer: Buffer,
  mimeType: string,
): Promise<{ url: string }> => {
  let body: Buffer;
  let contentType: string;
  let key: string;

  if (mimeType === 'application/pdf') {
    body        = buffer;
    contentType = 'application/pdf';
    key         = buildKey('doc-', 'pdf');
  } else {
    body = await (await loadSharp())(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    contentType = 'image/webp';
    key         = buildKey('doc-', 'webp');
  }

  const url = await upload(key, body, contentType);
  return { url };
};

// ── Delete helpers — extract R2 key from the public URL and delete ────────────
// Accepts URLs on the current public domain AND older rows saved under the
// bucket's r2.dev address, so moving R2_PUBLIC_URL to a custom domain
// (media.autosahay.com) never orphans files uploaded before the switch.
const urlToKey = (url: string): string | null => {
  const prefix = `${env.R2_PUBLIC_URL}/`;
  if (url.startsWith(prefix)) return url.slice(prefix.length);
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('.r2.dev')) return decodeURIComponent(u.pathname.replace(/^\/+/, '')) || null;
  } catch { /* not a URL */ }
  return null;
};

export const deleteImageByUrl = async (url: string): Promise<void> => {
  const key = urlToKey(url);
  if (!key) return;
  await r2.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key })).catch(() => undefined);
};

export const deleteDocumentByUrl = async (url: string): Promise<void> => {
  const key = urlToKey(url);
  if (!key) return;
  await r2.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key })).catch(() => undefined);
};
