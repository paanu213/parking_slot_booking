import type { PaletteMode } from '@mui/material';
import { DesignSystemProvider as BaseDesignSystemProvider } from '@ps/ui/mui';

/**
 * Vendor-panel primary palette — **the one and only brand colour** used
 * across the whole vendor portal. Matches the Tailwind `brand-*` scale in
 * `tailwind.config.js` (teal-500 / teal-600 / teal-700), so every MUI
 * `primary` surface (buttons, links, focus rings, active nav highlights,
 * progress indicators) renders in the same green as the CSS layer.
 */
export const VENDOR_BRAND = {
  main:  '#0d9488', // teal-600
  light: '#14b8a6', // teal-500
  dark:  '#0f766e', // teal-700
} as const;

/**
 * Drop-in replacement for `@ps/ui/mui`'s `DesignSystemProvider` that
 * pre-selects the vendor brand. Import this from every page/shell instead
 * of the raw `DesignSystemProvider`, so the whole vendor panel speaks one
 * primary colour.
 */
export const DesignSystemProvider = ({
  mode,
  children,
}: {
  mode?: PaletteMode;
  children: React.ReactNode;
}) => (
  <BaseDesignSystemProvider mode={mode} brand={VENDOR_BRAND}>
    {children}
  </BaseDesignSystemProvider>
);
