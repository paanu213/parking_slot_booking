import { type ReactNode, useMemo } from 'react';
import { ThemeProvider, CssBaseline, type PaletteMode } from '@mui/material';
import { buildTheme, type BrandPalette } from './theme';

export interface DesignSystemProviderProps {
  mode?: PaletteMode;
  /** Override the `primary` palette (main/light/dark). Lets a host app swap
   *  the brand hue (e.g. the vendor panel ships teal green while the default
   *  is blue) without forking the whole theme. */
  brand?: BrandPalette;
  /** When true, injects MUI's CssBaseline reset. Keep true unless the host app
   *  already resets styles via Tailwind preflight and wants to avoid double-
   *  resets. Tailwind + CssBaseline coexist fine in practice. */
  resetCss?: boolean;
  children: ReactNode;
}

/**
 * Wraps the subtree in the AutoSahay MUI theme. Place once near the root of
 * each app, inside Router + QueryClient but outside page components:
 *
 * ```tsx
 * <DesignSystemProvider mode={theme}>
 *   <AppShell>…</AppShell>
 * </DesignSystemProvider>
 * ```
 */
export const DesignSystemProvider = ({
  mode = 'light',
  brand,
  resetCss = true,
  children,
}: DesignSystemProviderProps) => {
  const theme = useMemo(() => buildTheme(mode, brand), [mode, brand]);
  return (
    <ThemeProvider theme={theme}>
      {resetCss && <CssBaseline enableColorScheme />}
      {children}
    </ThemeProvider>
  );
};
