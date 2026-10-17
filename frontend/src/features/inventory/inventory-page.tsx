import type { ColumnDef } from '@tanstack/react-table'
import { Boxes, Eye, SlidersHorizontal, TriangleAlert, Wallet } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { EntityCell, LowStockBadge, MoneyCell, QtyCell } from '@/components/data/cells'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { StatCard } from '@/components/data/stat-card'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MovementsTable } from '@/features/inventory/movements-table'
import { StockDetailSheet } from '@/features/inventory/stock-detail-sheet'
import { useInventory, useInventorySummary } from '@/lib/api/queries'
import type { InventoryRow, ProductCategory } from '@/lib/api/types'
import { formatMoney } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

const CATEGORY_OPTIONS: { value: ProductCategory; label: string }[] = [
  { value: 'raw_milk', label: 'Raw milk' },
  { value: 'yogurt', label: 'Yogurt' },
  { value: 'paneer', label: 'Paneer' },
  { value: 'ghee', label: 'Ghee' },
  { value: 'butter', label: 'Butter' },
  { value: 'other', label: 'Other' },
]

type StockFilters = {
  category: string
  low_only: boolean
  include_zero: boolean
}

function StockTable({
  onOpen,
  onAdjust,
}: {
  onOpen: (row: InventoryRow) => void
  onAdjust: (row: InventoryRow) => void
}) {
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<StockFilters>('inventory-stock', {
    category: 'all',
    low_only: false,
    include_zero: true,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.category, filters.low_only, filters.include_zero])

  const list = useInventory({
    page,
    page_size: pageSize,
    q: query || undefined,
    category: filters.category === 'all' ? undefined : filters.category,
    low_stock_only: filters.low_only ? true : undefined,
    include_zero: filters.include_zero,
  })

  const columns = React.useMemo<ColumnDef<InventoryRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Product',
        cell: ({ row }) => <EntityCell primary={row.original.name} secondary={row.original.sku} />,
      },
      {
        accessorKey: 'category',
        header: 'Category',
        cell: ({ row }) => (
          <span className="capitalize text-muted-foreground">
            {row.original.category.replace(/_/g, ' ')}
          </span>
        ),
      },
      {
        id: 'quantity_on_hand',
        accessorFn: (row) => Number(row.quantity_on_hand),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="On hand" align="right" />
        ),
        cell: ({ row }) => (
          <span className="flex items-baseline justify-end gap-1.5">
            <QtyCell value={row.original.quantity_on_hand} />
            <span className="text-2xs text-muted-foreground">{row.original.unit}</span>
          </span>
        ),
      },
      {
        id: 'average_cost',
        accessorFn: (row) => Number(row.average_cost),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Avg cost" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.average_cost} tone="muted" />,
      },
      {
        id: 'stock_value',
        accessorFn: (row) => Number(row.stock_value),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Stock value" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.stock_value} />,
      },
      {
        id: 'reorder_level',
        accessorFn: (row) => Number(row.reorder_level),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Reorder" align="right" />
        ),
        cell: ({ row }) => (
          <QtyCell value={row.original.reorder_level} className="text-muted-foreground" />
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.is_low_stock ? (
            <LowStockBadge />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div
            className="flex justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
            role="presentation"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`View ${row.original.name}`}
              title="View"
              onClick={() => onOpen(row.original)}
            >
              <Eye />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Adjust stock for ${row.original.name}`}
              title="Adjust stock"
              onClick={() => onAdjust(row.original)}
            >
              <SlidersHorizontal />
            </Button>
          </div>
        ),
      },
    ],
    [onOpen, onAdjust],
  )

  return (
    <DataTable<InventoryRow>
      tableId="inventory-stock"
      columns={columns}
      data={list.data?.items ?? []}
      total={list.data?.total ?? 0}
      page={list.data?.page ?? page}
      pageSize={list.data?.page_size ?? pageSize}
      pages={list.data?.pages ?? 1}
      onPageChange={setPage}
      onPageSizeChange={setPageSize}
      isLoading={list.isLoading}
      isFetching={list.isFetching}
      isError={list.isError}
      error={list.error}
      onRetry={list.refetch}
      onRowClick={onOpen}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search product or SKU…"
      emptyTitle="No products match these filters"
      emptyDescription="Try clearing the category or re-enabling zero-stock products."
      filters={
        <>
          <Select value={filters.category} onValueChange={(v) => setFilters({ category: v })}>
            <SelectTrigger className="h-8 w-[9.5rem]" aria-label="Category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORY_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-1.5 whitespace-nowrap text-[0.8125rem] text-muted-foreground">
            <Checkbox
              checked={filters.low_only}
              onCheckedChange={(v) => setFilters({ low_only: v === true })}
              aria-label="Low stock only"
            />
            Low stock only
          </label>
          <label className="flex items-center gap-1.5 whitespace-nowrap text-[0.8125rem] text-muted-foreground">
            <Checkbox
              checked={filters.include_zero}
              onCheckedChange={(v) => setFilters({ include_zero: v === true })}
              aria-label="Include zero stock"
            />
            Include zero stock
          </label>
        </>
      }
    />
  )
}

export function InventoryPage() {
  const { openQuickEntry } = useUI()
  const summary = useInventorySummary()
  const [detail, setDetail] = React.useState<InventoryRow | null>(null)

  const adjustFor = React.useCallback(
    (row: InventoryRow) => openQuickEntry('adjustment', { productId: row.product_id }),
    [openQuickEntry],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        description="Stock positions, valuations and the full movement ledger. Adjustments are recorded as movements with a reason, so every change is traceable."
        actions={
          <Button onClick={() => openQuickEntry('adjustment')}>
            <SlidersHorizontal />
            Adjust stock
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Stock value"
          value={summary.isLoading ? '—' : formatMoney(summary.data?.stock_value)}
          icon={Wallet}
          hint="On hand × average cost"
        />
        <StatCard
          label="Products tracked"
          value={summary.isLoading ? '—' : (summary.data?.product_count ?? 0)}
          icon={Boxes}
        />
        <StatCard
          label="Low stock"
          value={summary.isLoading ? '—' : (summary.data?.low_stock_count ?? 0)}
          tone="warning"
          icon={TriangleAlert}
          hint="At or below reorder level"
        />
      </div>

      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">Stock on hand</TabsTrigger>
          <TabsTrigger value="movements">Movement ledger</TabsTrigger>
        </TabsList>
        <TabsContent value="stock">
          <StockTable onOpen={setDetail} onAdjust={adjustFor} />
        </TabsContent>
        <TabsContent value="movements">
          <MovementsTable />
        </TabsContent>
      </Tabs>

      <StockDetailSheet
        row={detail}
        onClose={() => setDetail(null)}
        onAdjust={(row) => {
          setDetail(null)
          adjustFor(row)
        }}
      />
    </div>
  )
}
