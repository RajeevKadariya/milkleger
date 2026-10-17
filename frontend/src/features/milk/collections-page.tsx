import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Undo2 } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell, MoneyCell, QtyCell } from '@/components/data/cells'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { useMilkCollections, useMilkSummary, useReverseMilk } from '@/lib/api/queries'
import type { MilkCollection } from '@/lib/api/types'
import { formatDate, formatMoney, formatQty, isoDaysAgo, toNumber, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type MilkFilters = {
  date_from: string
  date_to: string
  shift: string
  include_reversed: boolean
}

export function CollectionsPage() {
  const { openQuickEntry } = useUI()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<MilkFilters>('collections', {
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
    shift: 'all',
    include_reversed: false,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.shift, filters.include_reversed])

  const listParams = {
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    shift: filters.shift === 'all' ? undefined : filters.shift,
    include_reversed: filters.include_reversed ? true : undefined,
  }

  const list = useMilkCollections(listParams)
  const summary = useMilkSummary({
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
  })
  const reverse = useReverseMilk()

  const [reversing, setReversing] = React.useState<MilkCollection | null>(null)

  const columns = React.useMemo<ColumnDef<MilkCollection, unknown>[]>(
    () => [
      {
        accessorKey: 'collection_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.collection_date)}</span>
        ),
      },
      {
        accessorKey: 'farmer_name',
        header: 'Farmer',
        cell: ({ row }) => (
          <EntityCell primary={row.original.farmer_name ?? '—'} secondary={row.original.farmer_code} />
        ),
      },
      {
        accessorKey: 'shift',
        header: 'Shift',
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={row.original.shift === 'morning' ? 'warning' : 'info'} className="capitalize">
            {row.original.shift}
          </Badge>
        ),
      },
      {
        id: 'quantity_liters',
        accessorFn: (row) => toNumber(row.quantity_liters),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Qty" align="right" />
        ),
        cell: ({ row }) => <QtyCell value={row.original.quantity_liters} unit="L" />,
      },
      {
        id: 'fat_percent',
        accessorFn: (row) => toNumber(row.fat_percent),
        header: 'Fat %',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.fat_percent ? <QtyCell value={row.original.fat_percent} dp={2} /> : <span className="text-muted-foreground">—</span>,
      },
      {
        id: 'rate_per_liter',
        accessorFn: (row) => toNumber(row.rate_per_liter),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Rate" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.rate_per_liter} tone="muted" />,
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Amount" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.amount} />,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.is_reversed ? (
            <Badge variant="destructive">Reversed</Badge>
          ) : (
            <Badge variant="success">Posted</Badge>
          ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) =>
          row.original.is_reversed ? null : (
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Reverse collection for ${row.original.farmer_name ?? 'farmer'}`}
                title="Reverse"
                onClick={() => setReversing(row.original)}
              >
                <Undo2 />
              </Button>
            </div>
          ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Milk collections"
        description="Farmer deliveries with fat/SNF, rate and payable amounts. Reversals post a compensating entry and keep history intact."
        actions={
          <Button onClick={() => openQuickEntry('milk')}>
            <Plus />
            New collection
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[0.8125rem] text-muted-foreground">Total liters</p>
          <p className="tnum mt-1 text-lg font-semibold">
            {formatQty(summary.data?.total_liters ?? 0)} <span className="text-2xs font-normal text-muted-foreground">L</span>
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.8125rem] text-muted-foreground">Total payable</p>
          <p className="tnum mt-1 text-lg font-semibold">
            {formatMoney(summary.data?.total_amount ?? 0)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.8125rem] text-muted-foreground">Entries</p>
          <p className="tnum mt-1 text-lg font-semibold">{summary.data?.total_entries ?? 0}</p>
        </Card>
      </div>

      <DataTable<MilkCollection>
        tableId="milk-collections"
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
        searchPlaceholder="Search farmers…"
        emptyTitle="No collections in this range"
        emptyDescription="Adjust the date range or record a new collection."
        emptyAction={
          <Button variant="secondary" onClick={() => openQuickEntry('milk')}>
            <Plus /> New collection
          </Button>
        }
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
              value={filters.shift}
              onValueChange={(v) => setFilters({ shift: v })}
            >
              <SelectTrigger className="h-8 w-[8rem]" aria-label="Shift">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All shifts</SelectItem>
                <SelectItem value="morning">Morning</SelectItem>
                <SelectItem value="evening">Evening</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-[0.8125rem] text-muted-foreground">
              <Checkbox
                checked={filters.include_reversed}
                onCheckedChange={(checked) => setFilters({ include_reversed: checked === true })}
              />
              Show reversed
            </label>
          </>
        }
      />

      <ConfirmDialog
        open={Boolean(reversing)}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Reverse this collection?"
        description={
          reversing
            ? `${formatQty(reversing.quantity_liters)} L from ${reversing.farmer_name ?? 'farmer'} on ${formatDate(reversing.collection_date)}. This posts a compensating entry — the original is kept.`
            : undefined
        }
        confirmLabel="Reverse collection"
        destructive
        requireReason
        loading={reverse.isPending}
        onConfirm={async (reason) => {
          if (!reversing) return
          try {
            await reverse.mutateAsync({ id: reversing.id, reason })
            toast.success('Collection reversed')
            setReversing(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not reverse collection')
          }
        }}
      />
    </div>
  )
}
