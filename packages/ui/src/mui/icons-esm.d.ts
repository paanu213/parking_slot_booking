// Type shim for `@mui/icons-material/esm/*` subpaths.
//
// The `@mui/icons-material` package only ships types for `/<IconName>` paths
// (CJS entries). The matching ESM files live at `/esm/<IconName>` and have
// the same component signature, but are untyped out of the box.
//
// We import from the `esm/` path because rolldown-vite's CJS→ESM interop
// incorrectly wraps the CJS default export, breaking icon rendering at
// runtime; the ESM entry bypasses that transform entirely.

declare module '@mui/icons-material/esm/*' {
  import type { ComponentType } from 'react';
  import type { SvgIconProps } from '@mui/material/SvgIcon';
  const Icon: ComponentType<SvgIconProps>;
  export default Icon;
}
