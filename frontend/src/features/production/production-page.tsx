import type { ColumnDef } from '@tanstack/react-table'
import { CheckCheck, Eye, Plus, Undo2 } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { BatchStatusBadge, EntityCell, MoneyCell, QtyCell } from '@/components/data/cells'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { BatchDetailSheet } from '@/features/production/batch-detail-sheet'
import { useProductOptionList } from '@/lib/api/options'
import { useCompleteBatch, useProductionBatches, useReverseBatch } from '@/lib/api/queries'
import type { ProductionBatch } from '@/lib/api/types'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, isoDaysAgo, percent, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type BatchFilters = {
  date_from: string
  date_to: string
  status: string
  output_product_id: string
}

export function ProductionPage() {
  const { openQuickEntry } = useUI()
  const { isAdmin } = useAuth()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const products = useProductOptionList()

  const [filters, setFilters] = usePersistentFilters<BatchFilters>('production', {
    date_from: isoDaysAgo(89),
    date_to: todayIso(),
    status: 'all',
    output_product_id: 'all',
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.status, filters.output_product_id])

  const list = useProductionBatches({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    status: filters.status === 'all' ? undefined : filters.status,
    output_product_id: filters.output_product_id === 'all' ? undefined : filters.output_product_id,
  })
  const complete = useCompleteBatch()
  const reverse = useReverseBatch()

  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [completing, setCompleting] = React.useState<ProductionBatch | null>(null)
  const [reversing, setReversing] = React.useState<ProductionBatch | null>(null)

  const openComplete = React.useCallback((batch: ProductionBatch) => {
    setDetailId(null)
    setCompleting(batch)
  }, [])
  const openReverse = React.useCallback((batch: ProductionBatch) => {
    setDetailId(null)
    setReversing(batch)
  }, [])

  const columns = React.useMemo<ColumnDef<ProductionBatch, unknown>[]>(
    () => [
      {
        accessorKey: 'batch_code',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Batch" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap font-medium text-foreground">
            {row.original.batch_code}
          </span>
        ),
      },
      {
        accessorKey: 'output_product_name',
        header: 'Output product',
        cell: ({ row }) => (
          <EntityCell
            primary={row.original.output_product_name ?? '—'}
            secondary={percent(row.original.yield_percent, 2) + ' yield'}
          />
        ),
      },
      {
        accessorKey: 'production_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.production_date)}</span>
        ),
      },
      {
        id: 'output_quantity',
        accessorFn: (row) => Number(row.output_quantity),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Output" align="right" />
        ),
        cell: ({ row }) => <QtyCell value={row.original.output_quantity} />,
      },
      {
        id: 'waste_quantity',
        accessorFn: (row) => Number(row.waste_quantity),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Waste" align="right" />
        ),
        cell: ({ row }) =>
          Number(row.original.waste_quantity) > 0 ? (
            <QtyCell value={row.original.waste_quantity} className="text-warning" />
          ) : (
            <span className="tnum block text-right text-muted-foreground">—</span>
          ),
      },
      {
        id: 'total_cost',
        accessorFn: (row) => Number(row.total_cost),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Total cost" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.total_cost} />,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => <BatchStatusBadge status={row.original.status} />,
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
              aria-label={`View batch ${row.original.batch_code}`}
              title="View"
              onClick={() => setDetailId(row.original.id)}
            >
              <Eye />
            </Button>
            {row.original.status === 'draft' ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Complete batch ${row.original.batch_code}`}
                title="Complete"
                onClick={() => openComplete(row.original)}
              >
                <CheckCheck />
              </Button>
            ) : null}
            {isAdmin && row.original.status !== 'reversed' ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Reverse batch ${row.original.batch_code}`}
                title="Reverse"
                onClick={() => openReverse(row.original)}
              >
                <Undo2 />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [isAdmin, openComplete, openReverse],
  )

  const productOptions = products.data?.items ?? []

  return (
    <div className="space-y-5">
      <PageHeader
        title="Production"
        description="Convert raw materials into finished goods. Completing a batch consumes inputs and adds the output to stock; reversing restores both."
        actions={
          <Button onClick={() => openQuickEntry('batch')}>
            <Plus />
            New batch
          </Button>
        }
      />

      <DataTable<ProductionBatch>
        tableId="production"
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
        onRowClick={(batch) => setDetailId(batch.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search batch code…"
        emptyTitle="No production batches in this range"
        emptyDescription="Adjust the filters or record a new batch."
        emptyAction={
          <Button variant="secondary" onClick={() => openQuickEntry('batch')}>
            <Plus /> New batch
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
            <Select value={filters.status} onValueChange={(v) => setFilters({ status: v })}>
              <SelectTrigger className="h-8 w-[8.5rem]" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={filters.output_product_id}
              onValueChange={(v) => setFilters({ output_product_id: v })}
            >
              <SelectTrigger className="h-8 w-[11rem]" aria-label="Output product">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                {productOptions.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />

      <BatchDetailSheet
        batchId={detailId}
        onClose={() => setDetailId(null)}
        onComplete={openComplete}
        onReverse={openReverse}
        isAdmin={isAdmin}
      />

      <ConfirmDialog
        open={Boolean(completing)}
        onOpenChange={(open) => !open && setCompleting(null)}
        title="Complete this batch?"
        description={
          completing
            ? `${completing.batch_code} will consume its inputs and add ${completing.output_product_name ?? 'the output'} to stock at the average cost. This cannot be undone except by reversing the batch.`
            : undefined
        }
        confirmLabel="Complete batch"
        loading={complete.isPending}
        onConfirm={async () => {
          if (!completing) return
          try {
            await complete.mutateAsync(completing.id)
            toast.success('Batch completed')
            setCompleting(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not complete batch')
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(reversing)}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Reverse this batch?"
        description={
          reversing
            ? `${reversing.batch_code} · ${reversing.output_product_name ?? 'output'}. Finished stock is removed and inputs are returned to inventory; the batch is kept as a record.`
            : undefined
        }
        confirmLabel="Reverse batch"
        destructive
        requireReason
        loading={reverse.isPending}
        onConfirm={async (reason) => {
          if (!reversing) return
          try {
            await reverse.mutateAsync({ id: reversing.id, reason })
            toast.success('Batch reversed')
            setReversing(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not reverse batch')
          }
        }}
      />
    </div>
  )
}
