import type { ColumnDef } from '@tanstack/react-table'
import * as React from 'react'

import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell, MoneyCell, MovementBadge, QtyCell, SignedQty } from '@/components/data/cells'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useProductOptionList } from '@/lib/api/options'
import { useMovements } from '@/lib/api/queries'
import type { Movement, MovementType } from '@/lib/api/types'
import { formatDate, isoDaysAgo, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

const MOVEMENT_TYPES: { value: MovementType; label: string }[] = [
  { value: 'opening', label: 'Opening' },
  { value: 'purchase', label: 'Purchase' },
  { value: 'production_in', label: 'Production in' },
  { value: 'production_out', label: 'Production out' },
  { value: 'sale', label: 'Sale' },
  { value: 'spoilage', label: 'Spoilage' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'reversal', label: 'Reversal' },
  { value: 'return_in', label: 'Return in' },
]

type MovementFilters = {
  date_from: string
  date_to: string
  product_id: string
  movement_type: string
}

/** Global stock movement ledger — every in/out with its running balance. */
export function MovementsTable() {
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)
  const products = useProductOptionList()

  const [filters, setFilters] = usePersistentFilters<MovementFilters>('inventory-movements', {
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
    product_id: 'all',
    movement_type: 'all',
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.product_id, filters.movement_type])

  const list = useMovements({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    product_id: filters.product_id === 'all' ? undefined : filters.product_id,
    movement_type: filters.movement_type === 'all' ? undefined : filters.movement_type,
  })

  const columns = React.useMemo<ColumnDef<Movement, unknown>[]>(
    () => [
      {
        accessorKey: 'occurred_on',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.occurred_on)}</span>
        ),
      },
      {
        accessorKey: 'product_name',
        header: 'Product',
        cell: ({ row }) => (
          <EntityCell
            primary={row.original.product_name ?? `#${row.original.product_id}`}
            secondary={
              row.original.reference_type
                ? `${row.original.reference_type}${row.original.reference_id ? ` #${row.original.reference_id}` : ''}`
                : undefined
            }
          />
        ),
      },
      {
        id: 'movement_type',
        header: 'Type',
        enableSorting: false,
        cell: ({ row }) => <MovementBadge type={row.original.movement_type} />,
      },
      {
        id: 'quantity',
        accessorFn: (row) => Number(row.quantity),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Qty" align="right" />
        ),
        cell: ({ row }) => (
          <span className="block text-right">
            <SignedQty value={row.original.quantity} />
          </span>
        ),
      },
      {
        id: 'unit_cost',
        accessorFn: (row) => Number(row.unit_cost),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Unit cost" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.unit_cost} tone="muted" />,
      },
      {
        id: 'value',
        accessorFn: (row) => Number(row.value),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Value" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.value} />,
      },
      {
        id: 'balance_after',
        accessorFn: (row) => Number(row.balance_after),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Balance" align="right" />
        ),
        cell: ({ row }) => <QtyCell value={row.original.balance_after} />,
      },
      {
        id: 'notes',
        header: 'Notes',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.notes ? (
            <span
              className="block max-w-[22rem] truncate text-muted-foreground"
              title={row.original.notes}
            >
              {row.original.notes}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <DataTable<Movement>
      tableId="inventory-movements"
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
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search product or SKU…"
      emptyTitle="No movements in this range"
      emptyDescription="Widen the dates or clear the filters."
      filters={
        <>
          <Input
            type="date"
            value={filters.date_from}
            onChange={(e) => setFilters({ date_from: e.target.value })}
            className="h-8 w-[9.5rem]"
            aria-label="From date"
          />
          <Input
            type="date"
            value={filters.date_to}
            onChange={(e) => setFilters({ date_to: e.target.value })}
            className="h-8 w-[9.5rem]"
            aria-label="To date"
          />
          <Select
            value={filters.movement_type}
            onValueChange={(v) => setFilters({ movement_type: v })}
          >
            <SelectTrigger className="h-8 w-[9.5rem]" aria-label="Movement type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {MOVEMENT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.product_id} onValueChange={(v) => setFilters({ product_id: v })}>
            <SelectTrigger className="h-8 w-[11rem]" aria-label="Product">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All products</SelectItem>
              {(products.data?.items ?? []).map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      }
    />
  )
}
