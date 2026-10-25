import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, RotateCw, Search, SlidersHorizontal } from 'lucide-react'
import * as React from 'react'

import { Pagination } from '@/components/data/pagination'
import { ErrorState } from '@/components/feedback/error-state'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { SkeletonRows } from '@/components/ui/skeleton'
import { usePersistentTableState } from '@/lib/table-state'
import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

function humanizeColumnId(id: string): string {
  const text = id.replace(/_/g, ' ').trim()
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : id
}

export interface DataTableProps<T> {
  tableId: string
  columns: ColumnDef<T, unknown>[]
  data: T[]
  total: number
  page: number
  pageSize: number
  pages: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  isLoading?: boolean
  isFetching?: boolean
  isError?: boolean
  error?: unknown
  onRetry?: () => void
  /** Server-side search text. */
  search?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  /** Server-side filter controls rendered in the toolbar. */
  filters?: React.ReactNode
  toolbarActions?: React.ReactNode
  onRowClick?: (row: T) => void
  rowClassName?: (row: T) => string | undefined
  emptyTitle?: string
  emptyDescription?: React.ReactNode
  emptyAction?: React.ReactNode
  initialSorting?: SortingState
  className?: string
}

export function DataTableColumnHeader<T>({
  column,
  title,
  className,
  align = 'left',
}: {
  column: import('@tanstack/react-table').Column<T, unknown>
  title: React.ReactNode
  className?: string
  align?: 'left' | 'right' | 'center'
}) {
  const { t } = useLanguage()
  if (!column.getCanSort()) {
    return (
      <span className={cn(align === 'right' && 'block text-right', className)}>
        {translateNode(title, t)}
      </span>
    )
  }
  const sorted = column.getIsSorted()
  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown
  return (
    <button
      type="button"
      onClick={column.getToggleSortingHandler()}
      className={cn(
        'inline-flex items-center gap-1 rounded text-inherit transition-colors hover:text-foreground',
        align === 'right' && 'flex-row-reverse',
        !sorted && 'text-muted-foreground',
        className,
      )}
    >
      {translateNode(title, t)}
      <Icon className={cn('h-3.5 w-3.5', sorted ? 'text-foreground' : 'text-muted-foreground/60')} />
    </button>
  )
}

export function DataTable<T>({
  tableId,
  columns,
  data,
  total,
  page,
  pageSize,
  pages,
  onPageChange,
  onPageSizeChange,
  isLoading,
  isFetching,
  isError,
  error,
  onRetry,
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  filters,
  toolbarActions,
  onRowClick,
  rowClassName,
  emptyTitle = 'Nothing to show',
  emptyDescription,
  emptyAction,
  initialSorting = [],
  className,
}: DataTableProps<T>) {
  const { t } = useLanguage()
  const { state, update } = usePersistentTableState(tableId, {
    sorting: initialSorting,
    pageSize,
  })

  // Keep the persisted page size in sync with the request.
  React.useEffect(() => {
    if (state.pageSize !== pageSize) update({ pageSize })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sorting: SortingState = state.sorting
  const columnVisibility: VisibilityState = state.visibility

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      update({ sorting: next })
    },
    onColumnVisibilityChange: (updater) => {
      const next = typeof updater === 'function' ? updater(columnVisibility) : updater
      update({ visibility: next })
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
    pageCount: pages,
    autoResetPageIndex: false,
  })

  const hidableColumns = table.getAllLeafColumns().filter((c) => c.getCanHide())
  const hasToolbar = Boolean(onSearchChange || filters || toolbarActions || hidableColumns.length)

  return (
    <div className={cn('overflow-hidden rounded-xl border border-border bg-card shadow-card', className)}>
      {hasToolbar ? (
        <div className="flex flex-col gap-3 border-b border-border p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {onSearchChange ? (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-8 pl-8"
                  aria-label={t('Search')}
                />
              </div>
            ) : null}
            {filters}
          </div>
          <div className="flex items-center gap-2">
            {isFetching && !isLoading ? (
              <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
                <RotateCw className="h-3 w-3 animate-spin" /> {t('Updating')}
              </span>
            ) : null}
            {toolbarActions}
            {onRetry ? (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onRetry}
                aria-label={t('Refresh')}
                title={t('Refresh')}
              >
                <RotateCw />
              </Button>
            ) : null}
            {hidableColumns.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label={t('Columns')}>
                    <Columns3 />
                    <span className="hidden sm:inline">{t('Columns')}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3 w-3" /> {t('Visible columns')}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {hidableColumns.map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) => column.toggleVisibility(Boolean(value))}
                      onSelect={(e) => e.preventDefault()}
                    >
                      {t(humanizeColumnId(column.id))}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      ) : null}

      {isError ? (
        <ErrorState error={error} onRetry={onRetry} className="m-4 border-0 bg-transparent" />
      ) : isLoading ? (
        <SkeletonRows rows={pageSize > 10 ? 8 : pageSize} />
      ) : data.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[0.8125rem]">
            <caption className="sr-only">{t(emptyTitle)}</caption>
            <thead className="sticky top-0 z-10 bg-muted/50">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-border">
                  {headerGroup.headers.map((header) => {
                    const content = header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className="whitespace-nowrap px-3 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-muted-foreground"
                        style={{ width: header.getSize() === 150 ? undefined : header.getSize() }}
                      >
                        {typeof content === 'string' ? t(content) : content}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onRowClick(row.original)
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'border-b border-border/70 transition-colors last:border-0',
                    onRowClick && 'cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50',
                    rowClassName?.(row.original),
                  )}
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
          </table>
        </div>
      )}

      {!isError && total > 0 ? (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          pages={pages}
          onPageChange={onPageChange}
          onPageSizeChange={(size) => {
            update({ pageSize: size })
            onPageSizeChange(size)
          }}
        />
      ) : null}
    </div>
  )
}
