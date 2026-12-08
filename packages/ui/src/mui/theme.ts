/**
 * MUI theme for the AutoSahay design system.
 *
 * Bridges the existing CSS brand tokens (declared in each app's
 * `styles/index.css` as `--brand-*` and `--accent-*`) into the MUI palette so
 * primitives automatically pick up the active app's theme — including the
 * optional `theme-amber` / `theme-qr` variants when applied on an ancestor.
 *
 * The theme targets the clean, flat, card-based look of modern SaaS dashboards
 * (large radii, soft shadows, muted surfaces) rather than default Material.
 */
import { createTheme, alpha, type ThemeOptions } from '@mui/material/styles';
import { type PaletteMode } from '@mui/material';

// Note: MUI's `createPalette` calls `decomposeColor()` on every palette entry
// to derive `.light`/`.dark`/`contrastText` and to drive `alpha()` helpers.
// `decomposeColor` does NOT understand `rgb(var(--brand-500, …))`, so using
// CSS variables here crashes the theme the first time any component resolves a
// palette value. We instead use concrete hex strings — the tokens stay single-
// sourced in CSS for the Tailwind side, and the MUI theme ships its own
// matching palette.
const BRAND = {
  main:  '#2f66ff',
  light: '#588dff',
  dark:  '#1a3cb3',
};

const ACCENT = {
  main:  '#22c55e',
  light: '#4ade80',
  dark:  '#15803d',
};

/** Shared, non-palette-dependent theme pieces. */
const BASE: ThemeOptions = {
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: `'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`,
    h1: { fontWeight: 700, fontSize: '2rem',    lineHeight: 1.2 },
    h2: { fontWeight: 700, fontSize: '1.5rem',  lineHeight: 1.25 },
    h3: { fontWeight: 600, fontSize: '1.25rem', lineHeight: 1.3 },
    h4: { fontWeight: 600, fontSize: '1.125rem', lineHeight: 1.35 },
    h5: { fontWeight: 600, fontSize: '1rem',    lineHeight: 1.4 },
    h6: { fontWeight: 600, fontSize: '0.875rem', lineHeight: 1.4 },
    subtitle1: { fontWeight: 500 },
    subtitle2: { fontWeight: 500 },
    body1:  { fontSize: '0.875rem', lineHeight: 1.55 },
    body2:  { fontSize: '0.8125rem', lineHeight: 1.55 },
    button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
    caption: { fontSize: '0.75rem', lineHeight: 1.4 },
    overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.08em' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true, variant: 'contained' },
      styleOverrides: {
        root: {
          borderRadius: 10,
          padding: '8px 16px',
          minHeight: 40,
        },
        sizeSmall:  { minHeight: 32, padding: '4px 12px', fontSize: '0.8125rem' },
        sizeLarge:  { minHeight: 48, padding: '12px 24px', fontSize: '1rem' },
        outlined:   { borderWidth: 1.5, '&:hover': { borderWidth: 1.5 } },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: 10 },
      },
    },
    MuiTextField: {
      defaultProps: { variant: 'outlined', size: 'small', fullWidth: true },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: 'var(--surface-input, #fff)',
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { fontSize: '0.875rem', fontWeight: 500 } },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: '1px solid var(--surface-border, #e5e7eb)',
          backgroundColor: 'var(--surface-card, #fff)',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        rounded: { borderRadius: 16 },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 600 },
        sizeSmall: { height: 22, fontSize: '0.6875rem' },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 16 },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundImage: 'none' },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: '1px solid var(--surface-border, #eef0f3)',
        },
        head: {
          fontSize: '0.6875rem',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'var(--text-muted, #6b7280)',
          backgroundColor: 'var(--surface-muted, #f8fafc)',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontSize: '0.75rem',
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          borderRadius: 8,
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        root: { padding: 8 },
      },
    },
    MuiLink: {
      defaultProps: { underline: 'hover' },
    },
  },
};

/** Build a palette-specific theme on top of the shared BASE options. */
export const buildTheme = (mode: PaletteMode = 'light') => {
  const isLight = mode === 'light';
  return createTheme({
    ...BASE,
    palette: {
      mode,
      primary:   { main: BRAND.main,  light: BRAND.light,  dark: BRAND.dark,  contrastText: '#fff' },
      secondary: { main: ACCENT.main, light: ACCENT.light, dark: ACCENT.dark, contrastText: '#042f1b' },
      error:     { main: '#e11d48' },
      warning:   { main: '#f59e0b' },
      info:      { main: '#0ea5e9' },
      success:   { main: ACCENT.main },
      background: isLight
        ? { default: '#f5f6f8', paper: '#ffffff' }
        : { default: '#0a0f1a', paper: '#111827' },
      divider: isLight ? alpha('#0f172a', 0.08) : alpha('#f8fafc', 0.08),
      text: isLight
        ? { primary: '#0f172a', secondary: '#4b5563', disabled: '#9ca3af' }
        : { primary: '#f1f5f9', secondary: '#9ca3af', disabled: '#4b5563' },
    },
  });
};

export const lightTheme = buildTheme('light');
export const darkTheme  = buildTheme('dark');

/** Semantic design tokens for use outside MUI (e.g. in Tailwind `sx` escapes). */
export const DS_TOKENS = {
  radius: { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 },
  spacing: (n: number) => `${n * 8}px`,
  shadow: {
    sm: '0 1px 2px rgba(15, 23, 42, 0.04)',
    md: '0 2px 8px rgba(15, 23, 42, 0.06)',
    lg: '0 12px 32px rgba(15, 23, 42, 0.10)',
  },
} as const;
