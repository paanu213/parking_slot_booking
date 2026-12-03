/** Brand identity — keep both in sync. The logo is served from Cloudflare R2. */
export const BRAND_NAME = 'AutoSahay';
export const LOGO_URL =
  '/brand/logo.webp' // self-hosted, cached; source: R2 App_images/AUTOSAHAY png.png;

/** Customer site URL — used for "submit another request" CTAs. */
export const CUSTOMER_URL =
  (import.meta.env.VITE_CUSTOMER_URL as string | undefined) ?? 'https://autosahay.com';
