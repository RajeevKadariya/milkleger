import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table'
import { Columns3, RotateCw, SlidersHorizontal } from 'lucide-react'
import * as React from 'react'

import { Pagination } from '@/components/data/pagination'
import { ErrorState } from '@/components/feedback/error-state'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { SkeletonRows } from '@/components/ui/skeleton'
import { usePersistentTableState } from '@/lib/table-state'
import { cn } from '@/lib/utils'

export interface ReportTableProps<T> {
  tableId: string
  columns: ColumnDef<T, unknown>[]
  rows: T[]
  isLoading?: boolean
  isFetching?: boolean
  isError?: boolean
  error?: unknown
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: React.ReactNode
  initialSorting?: SortingState
  /** Right-aligned toolbar content, e.g. an export button. */
  toolbar?: React.ReactNode
  /** Optional footer cells keyed by column id, e.g. a totals row. */
  totals?: (rows: T[]) => Record<string, React.ReactNode>
  /** Label shown in the first column of the totals row when it has no cell. */
  totalLabel?: string
  caption?: string
  className?: string
}

/**
 * Client-side report table: the aggregate endpoints return a full array (no
 * pagination envelope), so sorting and paging happen in the browser. Shares the
 * visual language and persisted state of `DataTable` while keeping its own
 * pagination model.
 */
export function ReportTable<T>({
  tableId,
  columns,
  rows,
  isLoading,
  isFetching,
  isError,
  error,
  onRetry,
  emptyTitle = 'No data in this range',
  emptyDescription,
  initialSorting = [],
  toolbar,
  totals,
  totalLabel = 'Total',
  caption,
  className,
}: ReportTableProps<T>) {
  const { state, update } = usePersistentTableState(tableId, {
    sorting: initialSorting,
    pageSize: 25,
  })
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: state.pageSize,
  })

  const sorting: SortingState = state.sorting
  const columnVisibility: VisibilityState = state.visibility

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, columnVisibility, pagination },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      update({ sorting: next })
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
    onColumnVisibilityChange: (updater) => {
      const next = typeof updater === 'function' ? updater(columnVisibility) : updater
      update({ visibility: next })
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater
      setPagination(next)
      if (next.pageSize !== state.pageSize) update({ pageSize: next.pageSize })
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const visibleColumns = table.getVisibleLeafColumns()
  const hidableColumns = table.getAllLeafColumns().filter((c) => c.getCanHide())
  const pageRows = table.getRowModel().rows
  const totalsCells = totals && rows.length ? totals(rows) : null

  return (
    <div className={cn('overflow-hidden rounded-xl border border-border bg-card shadow-card', className)}>
      <div className="flex flex-col gap-3 border-b border-border p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
          <span className="tnum">
            {rows.length} {rows.length === 1 ? 'row' : 'rows'}
          </span>
          {isFetching && !isLoading ? (
            <span className="flex items-center gap-1.5 text-2xs">
              <RotateCw className="h-3 w-3 animate-spin" /> Updating
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {toolbar}
          {onRetry ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onRetry}
              aria-label="Refresh"
              title="Refresh"
            >
              <RotateCw />
            </Button>
          ) : null}
          {hidableColumns.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Toggle columns">
                  <Columns3 />
                  <span className="hidden sm:inline">Columns</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3 w-3" /> Visible columns
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hidableColumns.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(Boolean(value))}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {column.id}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {isError ? (
        <ErrorState error={error} onRetry={onRetry} className="m-4 border-0 bg-transparent" />
      ) : isLoading ? (
        <SkeletonRows rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[0.8125rem]">
            <caption className="sr-only">{caption ?? emptyTitle}</caption>
            <thead className="sticky top-0 z-10 bg-muted/50">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-border">
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-border/70 transition-colors last:border-0"
                  style={{ height: 'var(--row-height)' }}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-1.5 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {totalsCells ? (
              <tfoot className="border-t-2 border-border bg-muted/40 font-medium">
                <tr>
                  {visibleColumns.map((column, index) => (
                    <td key={column.id} className="px-3 py-2 align-middle">
                      {totalsCells[column.id] ??
                        (index === 0 ? (
                          <span className="font-semibold text-foreground">{totalLabel}</span>
                        ) : null)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}

      {!isError && rows.length > 0 ? (
        <Pagination
          page={table.getState().pagination.pageIndex + 1}
          pageSize={table.getState().pagination.pageSize}
          total={rows.length}
          pages={table.getPageCount()}
          onPageChange={(p) => table.setPageIndex(p - 1)}
          onPageSizeChange={(size) => table.setPageSize(size)}
        />
      ) : null}
    </div>
  )
}
