import type { ColumnDef } from '@tanstack/react-table'
import { Eye, Plus, Undo2 } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell, MoneyCell, StatusBadge } from '@/components/data/cells'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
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
import { SaleDetailSheet } from '@/features/sales/sale-detail-sheet'
import { useReverseSale, useSales } from '@/lib/api/queries'
import type { Sale } from '@/lib/api/types'
import { formatDate, formatMoney, isoDaysAgo, toNumber, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type SaleFilters = {
  date_from: string
  date_to: string
  sale_type: string
  status: string
  unpaid_only: boolean
}

export function SalesPage() {
  const { openQuickEntry } = useUI()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<SaleFilters>('sales', {
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
    sale_type: 'all',
    status: 'all',
    unpaid_only: false,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.sale_type, filters.status, filters.unpaid_only])

  const list = useSales({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    sale_type: filters.sale_type === 'all' ? undefined : filters.sale_type,
    status: filters.status === 'all' ? undefined : filters.status,
    unpaid_only: filters.unpaid_only ? true : undefined,
  })
  const reverse = useReverseSale()

  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [reversing, setReversing] = React.useState<Sale | null>(null)

  const columns = React.useMemo<ColumnDef<Sale, unknown>[]>(
    () => [
      {
        accessorKey: 'invoice_number',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Invoice" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap font-medium text-foreground">
            {row.original.invoice_number}
          </span>
        ),
      },
      {
        accessorKey: 'customer_name',
        header: 'Customer',
        cell: ({ row }) => (
          <EntityCell
            primary={row.original.customer_name ?? '—'}
            secondary={row.original.sale_type === 'credit' ? 'Credit' : 'Cash'}
          />
        ),
      },
      {
        accessorKey: 'sale_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.sale_date)}</span>
        ),
      },
      {
        id: 'total',
        accessorFn: (row) => toNumber(row.total),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Total" align="right" />,
        cell: ({ row }) => <MoneyCell value={row.original.total} />,
      },
      {
        id: 'balance_due',
        accessorFn: (row) => toNumber(row.balance_due),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Balance" align="right" />
        ),
        cell: ({ row }) => (
          <MoneyCell
            value={row.original.balance_due}
            tone={toNumber(row.original.balance_due) > 0 ? 'warning' : 'muted'}
          />
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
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
              aria-label={`View invoice ${row.original.invoice_number}`}
              title="View"
              onClick={() => setDetailId(row.original.id)}
            >
              <Eye />
            </Button>
            {row.original.status === 'reversed' ? null : (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Reverse invoice ${row.original.invoice_number}`}
                title="Reverse"
                onClick={() => setReversing(row.original)}
              >
                <Undo2 />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales"
        description="Invoices with cash/credit terms, discounts and stock movements. Reversals restore inventory and post a compensating ledger entry."
        actions={
          <Button onClick={() => openQuickEntry('sale')}>
            <Plus />
            New invoice
          </Button>
        }
      />

      <DataTable<Sale>
        tableId="sales"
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
        onRowClick={(sale) => setDetailId(sale.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search invoice or customer…"
        emptyTitle="No invoices in this range"
        emptyDescription="Adjust the filters or record a new sale."
        emptyAction={
          <Button variant="secondary" onClick={() => openQuickEntry('sale')}>
            <Plus /> New invoice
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
            <Select value={filters.sale_type} onValueChange={(v) => setFilters({ sale_type: v })}>
              <SelectTrigger className="h-8 w-[7.5rem]" aria-label="Sale type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="credit">Credit</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.status} onValueChange={(v) => setFilters({ status: v })}>
              <SelectTrigger className="h-8 w-[7.5rem]" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="posted">Posted</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-[0.8125rem] text-muted-foreground">
              <Checkbox
                checked={filters.unpaid_only}
                onCheckedChange={(checked) => setFilters({ unpaid_only: checked === true })}
              />
              Unpaid only
            </label>
          </>
        }
      />

      <SaleDetailSheet saleId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={Boolean(reversing)}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Reverse this invoice?"
        description={
          reversing
            ? `${reversing.invoice_number} · ${formatMoney(reversing.total)} for ${reversing.customer_name ?? 'customer'}. Stock is returned to inventory and a compensating entry is posted — the original invoice is kept.`
            : undefined
        }
        confirmLabel="Reverse invoice"
        destructive
        requireReason
        loading={reverse.isPending}
        onConfirm={async (reason) => {
          if (!reversing) return
          try {
            await reverse.mutateAsync({ id: reversing.id, reason })
            toast.success('Invoice reversed')
            setReversing(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not reverse invoice')
          }
        }}
      />
    </div>
  )
}
