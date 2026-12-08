import { type ReactNode } from 'react';
import {
  Table, TableBody, TableCell, TableHead, TableRow, TableContainer,
  TablePagination,
  Box, Typography, Skeleton, Stack,
} from '@mui/material';

export interface ColumnDef<T> {
  /** Stable key used for React. */
  key: string;
  /** Column header. */
  header: ReactNode;
  /** Cell renderer. Receives the row. */
  render: (row: T) => ReactNode;
  /** CSS width (e.g. "160px" or "25%"). */
  width?: string;
  align?: 'left' | 'right' | 'center';
}

/**
 * Server-driven pagination state. Pass every field to opt into the footer;
 * omit the whole prop for an unpaginated table.
 */
export interface DataTablePagination {
  /** Current page, zero-indexed to match MUI's TablePagination. */
  page: number;
  /** Rows per page the server is returning. */
  pageSize: number;
  /** Total matching rows (across all pages). */
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  /** Available page sizes in the dropdown. Default: [15, 25, 50, 100]. */
  pageSizeOptions?: number[];
}

export interface DataTableProps<T> {
  rows: T[];
  columns: readonly ColumnDef<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  /** Message rendered when there are no rows and we're not loading. */
  emptyText?: ReactNode;
  /** Optional per-row click handler — turns the row into a pointer. */
  onRowClick?: (row: T) => void;
  /** Number of skeleton rows to render while loading. */
  skeletonRows?: number;
  /** When true, hides the outer TableContainer border. */
  flush?: boolean;
  /** Pagination footer. Omit for an unpaginated table. */
  pagination?: DataTablePagination;
}

/**
 * Semantic MUI table. Plain `<table>`-based (not DataGrid) to keep the bundle
 * small; good for ≤1,000 rows and the dashboard's "last N records" patterns.
 * For large lists or virtualization, reach for @mui/x-data-grid in the caller.
 */
export function DataTable<T>({
  rows, columns, rowKey, loading, emptyText = 'No records yet.',
  onRowClick, skeletonRows = 5, flush, pagination,
}: DataTableProps<T>) {
  return (
    <Box>
      <TableContainer
        sx={flush
          ? { border: 'none' }
          : { border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.key} align={c.align ?? 'left'} sx={{ width: c.width }}>
                  {c.header}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading
              ? Array.from({ length: skeletonRows }).map((_, i) => (
                  <TableRow key={`sk-${i}`}>
                    {columns.map((c) => (
                      <TableCell key={c.key} align={c.align ?? 'left'}>
                        <Skeleton variant="text" width="70%" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : rows.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={columns.length}>
                      <Stack alignItems="center" py={5}>
                        <Typography color="text.secondary" variant="body2">{emptyText}</Typography>
                      </Stack>
                    </TableCell>
                  </TableRow>
                )
                : rows.map((row) => (
                  <TableRow
                    key={rowKey(row)}
                    hover={!!onRowClick}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    sx={onRowClick ? { cursor: 'pointer' } : undefined}
                  >
                    {columns.map((c) => (
                      <TableCell key={c.key} align={c.align ?? 'left'}>
                        {c.render(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </TableContainer>
      {pagination && (
        <TablePagination
          component="div"
          count={pagination.total}
          page={pagination.page}
          onPageChange={(_, p) => pagination.onPageChange(p)}
          rowsPerPage={pagination.pageSize}
          onRowsPerPageChange={(e) =>
            pagination.onPageSizeChange?.(parseInt(e.target.value, 10))
          }
          rowsPerPageOptions={pagination.pageSizeOptions ?? [15, 25, 50, 100]}
          sx={{
            borderTop: flush ? 'none' : '1px solid',
            borderColor: 'divider',
            '& .MuiTablePagination-toolbar': { minHeight: 48, pl: 2 },
          }}
        />
      )}
    </Box>
  );
}
