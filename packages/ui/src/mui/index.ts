/**
 * @ps/ui/mui — the AutoSahay MUI design system.
 *
 *   import { DesignSystemProvider, Button, Card, StatCard } from '@ps/ui/mui';
 *
 * Wrap the app once:
 *   <DesignSystemProvider mode="light">
 *     <ToastProvider>
 *       <App />
 *     </ToastProvider>
 *   </DesignSystemProvider>
 *
 * Everything below is additive — the existing Tailwind-based exports from
 * `@ps/ui` are untouched.
 */
export * from './theme';
export * from './DesignSystemProvider';
export * from './Button';
export * from './TextField';
export * from './Select';
export * from './Card';
export * from './StatCard';
export * from './DataTable';
export * from './Modal';
export * from './SidePanel';
export * from './AppShell';
export * from './PageHeader';
export * from './StatusChip';
export * from './EmptyState';
export * from './FormRow';
export * from './Toast';
// `./Demo` is intentionally NOT re-exported here: it imports from '.' and
// would create a circular dependency that leaves other barrel exports
// undefined during module evaluation. Import it directly from
// '@ps/ui/mui/Demo' when you need the showcase.

// Re-export the raw MUI primitives callers reach for most often so they don't
// have to add @mui/material as a direct dependency in every app.
export {
  Box, Stack, Grid, Typography, Divider, IconButton, Tooltip, Tabs, Tab,
  Switch, Checkbox, Radio, RadioGroup, FormControlLabel, FormGroup,
  Avatar, Badge, Chip, Breadcrumbs, Link,
  Menu, MenuItem, ListItemIcon, ListItemText,
  Paper, Skeleton, LinearProgress, CircularProgress,
  Collapse, Fade, Grow, Slide, TablePagination,
  useMediaQuery, useTheme,
} from '@mui/material';
