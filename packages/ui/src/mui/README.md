# @ps/ui/mui — AutoSahay Design System

A Material UI (MUI v5) based design system for the three AutoSahay frontends
(customer, vendor, admin). Lives side-by-side with the existing Tailwind
exports in `@ps/ui`; nothing in production imports it yet.

The goal is one consistent look across all three apps, built from reusable
primitives, so pages read as the same product rather than three separately
styled codebases.

## Install & wrap once

The MUI deps are already declared in `packages/ui/package.json`. Each app
wraps its root once:

```tsx
// parking_space_frontend_admin/src/main.tsx (or App.tsx)
import { DesignSystemProvider, ToastProvider } from '@ps/ui/mui';

<DesignSystemProvider mode="light">
  <ToastProvider>
    <App />
  </ToastProvider>
</DesignSystemProvider>
```

`mode` can be `'light'` or `'dark'`. The theme bridges CSS custom properties
(`--brand-500`, `--neutral-900`, etc.) from the existing Tailwind tokens, so
brand colors stay in sync without a second source of truth.

## Preview

A single-file showcase renders every primitive. Mount it temporarily in any
app to preview the system without touching real pages:

```tsx
import { DesignSystemDemo } from '@ps/ui/mui/Demo';

// in your router
<Route path="/design-system" element={<DesignSystemDemo />} />
```

## Primitives

| Primitive              | Purpose                                                  |
| ---------------------- | -------------------------------------------------------- |
| `DesignSystemProvider` | Top-level MUI theme + `CssBaseline`                      |
| `ToastProvider` / `useToast` | Global snackbar API (`success`, `error`, `warning`, `info`) |
| `AppShell`             | Sidebar + header + main content, collapses under `md`    |
| `PageHeader`           | Title + subtitle + right-aligned actions row             |
| `Button`               | `tone` (primary/secondary/neutral/danger) × `variant` (solid/outline/text), `loading` prop |
| `TextField`            | Standardized outlined input                              |
| `Select`               | Options-array API over MUI `Select`                      |
| `FormRow`              | Label + field + hint/error wrapper, with inline option   |
| `Card`                 | Card with optional title / subtitle / action slot        |
| `StatCard`             | KPI tile with value, delta badge, icon                   |
| `DataTable`            | Column-def based table with loading + empty states       |
| `StatusChip`           | Tone pills for Approved / Pending / Rejected / etc.      |
| `EmptyState`           | Centered empty block for empty lists                     |
| `Modal`                | `Dialog` wrapper with title / subtitle / footer slots    |
| `SidePanel`            | `Drawer` wrapper with header + footer slots              |

Common MUI primitives (`Box`, `Stack`, `Grid`, `Typography`, `IconButton`,
`Chip`, `Divider`, etc.) are re-exported from `@ps/ui/mui` so apps do not need
to add `@mui/material` as a direct dependency.

## Conventions

- Keep brand color choices in the theme, not in page-level `sx` props.
- Prefer `tone` + `variant` on `Button` over raw MUI color names so every
  page makes the same choices.
- No em-dashes in user-facing copy (project rule). Hints, labels, errors
  should read as plain sentences.
- Dropdowns, menus and date pickers portal to `document.body` by default, so
  they are safe inside an `overflow-hidden` ancestor — the project rule in
  CLAUDE.md §1 still applies for pure-Tailwind dropdowns, but MUI primitives
  do the right thing on their own.

## Migration plan

Not scheduled yet. The design system is additive; existing Tailwind code
keeps working. When we are ready to migrate a page, do it one page at a
time behind a feature flag or route, using the same data layer.

## Adding a primitive

1. Add the component to `packages/ui/src/mui/<Name>.tsx`.
2. Re-export it from `packages/ui/src/mui/index.ts`.
3. Add a section to `Demo.tsx` so it shows up in the preview.
4. Document it in the table above.
