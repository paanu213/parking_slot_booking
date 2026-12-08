// Type shim for `@mui/icons-material/esm/*` subpaths (which ship no .d.ts).
// We import icons via the ESM subpath to bypass rolldown-vite's buggy CJS→ESM
// default interop. See packages/ui/src/mui/icons-esm.d.ts for the full note.

declare module '@mui/icons-material/esm/*' {
  import type { ComponentType } from 'react';
  import type { SvgIconProps } from '@mui/material/SvgIcon';
  const Icon: ComponentType<SvgIconProps>;
  export default Icon;
}
