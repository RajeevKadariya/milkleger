import type { ColumnDef } from '@tanstack/react-table'
import { Boxes, Eye, Pencil, Plus, SlidersHorizontal, TriangleAlert, Wallet } from 'lucide-react'
import * as React from 'react'
import { useSearchParams } from 'react-router-dom'

import { useUI } from '@/app/ui-context'
import { EntityCell, LowStockBadge, MoneyCell, QtyCell } from '@/components/data/cells'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { StatCard } from '@/components/data/stat-card'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATEGORY_OPTIONS } from '@/features/directory/constants'
import { ProductDetailSheet } from '@/features/directory/product-detail-sheet'
import { ProductForm } from '@/features/directory/product-form'
import { useInventorySummary, useProducts } from '@/lib/api/queries'
import type { Product } from '@/lib/api/types'
import { formatMoney } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type ProductFilters = {
  category: string
  active: string
  low_only: boolean
  sellable_only: boolean
}

export function ProductsPage() {
  const { openQuickEntry } = useUI()
  const summary = useInventorySummary()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<ProductFilters>('products', {
    category: 'all',
    active: 'all',
    low_only: false,
    sellable_only: false,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.category, filters.active, filters.low_only, filters.sellable_only])

  const list = useProducts({
    page,
    page_size: pageSize,
    q: query || undefined,
    category: filters.category === 'all' ? undefined : filters.category,
    is_active: filters.active === 'all' ? undefined : filters.active === 'active',
    low_stock_only: filters.low_only ? true : undefined,
    sellable_only: filters.sellable_only ? true : undefined,
  })

  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Product | null>(null)

  const [searchParams, setSearchParams] = useSearchParams()
  React.useEffect(() => {
    const focus = searchParams.get('focus')
    if (focus && /^\d+$/.test(focus)) {
      setDetailId(Number(focus))
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('focus')
          return next
        },
        { replace: true },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const openCreate = React.useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])
  const openEdit = React.useCallback((product: Product) => {
    setDetailId(null)
    setEditing(product)
    setFormOpen(true)
  }, [])
  const openAdjust = React.useCallback(
    (product: Product) => {
      setDetailId(null)
      openQuickEntry('adjustment', { productId: product.id })
    },
    [openQuickEntry],
  )

  const columns = React.useMemo<ColumnDef<Product, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Product" />,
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
        id: 'unit_price',
        accessorFn: (row) => Number(row.unit_price),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Sell price" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.unit_price} />,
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
          <QtyCell value={row.original.reorder_level} className="justify-end text-muted-foreground" />
        ),
      },
      {
        id: 'type',
        header: 'Type',
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={row.original.is_raw_material ? 'info' : 'neutral'}>
            {row.original.is_raw_material ? 'Raw' : 'Finished'}
          </Badge>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5">
            <Badge variant={row.original.is_active ? 'success' : 'neutral'}>
              {row.original.is_active ? 'Active' : 'Inactive'}
            </Badge>
            {row.original.is_low_stock ? <LowStockBadge /> : null}
          </span>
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
              onClick={() => setDetailId(row.original.id)}
            >
              <Eye />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${row.original.name}`}
              title="Edit"
              onClick={() => openEdit(row.original)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Adjust stock for ${row.original.name}`}
              title="Adjust stock"
              onClick={() => openAdjust(row.original)}
            >
              <SlidersHorizontal />
            </Button>
          </div>
        ),
      },
    ],
    [openEdit, openAdjust],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        description="Your product catalogue — pricing, units, stock position and reorder levels. Create products here, then receive or adjust stock from Movement."
        actions={
          <Button onClick={openCreate}>
            <Plus />
            New product
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Products"
          value={summary.isLoading ? '—' : (summary.data?.product_count ?? 0)}
          icon={Boxes}
        />
        <StatCard
          label="Stock value"
          value={summary.isLoading ? '—' : formatMoney(summary.data?.stock_value)}
          icon={Wallet}
          hint="On hand × average cost"
        />
        <StatCard
          label="Low stock"
          value={summary.isLoading ? '—' : (summary.data?.low_stock_count ?? 0)}
          tone="warning"
          icon={TriangleAlert}
          hint="At or below reorder level"
        />
      </div>

      <DataTable<Product>
        tableId="products"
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
        onRowClick={(product) => setDetailId(product.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search product or SKU…"
        emptyTitle="No products match these filters"
        emptyDescription="Try clearing the filters or create a new product."
        emptyAction={
          <Button variant="secondary" onClick={openCreate}>
            <Plus /> New product
          </Button>
        }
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
            <Select value={filters.active} onValueChange={(v) => setFilters({ active: v })}>
              <SelectTrigger className="h-8 w-[8.5rem]" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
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
                checked={filters.sellable_only}
                onCheckedChange={(v) => setFilters({ sellable_only: v === true })}
                aria-label="Sellable only"
              />
              Sellable only
            </label>
          </>
        }
      />

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
      >
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'New product'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update pricing, reorder levels and status. SKU and opening stock are fixed.'
                : 'Add a product to the catalogue. Opening stock records an initial movement.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {formOpen ? (
              <ProductForm
                key={editing?.id ?? 'new'}
                product={editing}
                onDone={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <ProductDetailSheet
        productId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={openEdit}
        onAdjust={openAdjust}
      />
    </div>
  )
}
