import type { ColumnDef } from '@tanstack/react-table'
import { Plus, Undo2 } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell, MoneyCell } from '@/components/data/cells'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useCustomerOptionList } from '@/lib/api/options'
import { usePayments, useReversePayment } from '@/lib/api/queries'
import type { Payment } from '@/lib/api/types'
import { formatDate, formatMoney, isoDaysAgo, toNumber, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type PaymentFilters = {
  date_from: string
  date_to: string
  customer_id: string
  include_reversed: boolean
}

const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
}

export function PaymentsPage() {
  const { openQuickEntry } = useUI()
  const customers = useCustomerOptionList()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<PaymentFilters>('payments', {
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
    customer_id: '',
    include_reversed: false,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.customer_id, filters.include_reversed])

  const list = usePayments({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    customer_id: filters.customer_id ? Number(filters.customer_id) : undefined,
    include_reversed: filters.include_reversed ? true : undefined,
  })
  const reverse = useReversePayment()

  const [reversing, setReversing] = React.useState<Payment | null>(null)

  const customerOptions = (customers.data?.items ?? []).map((c) => ({
    value: String(c.id),
    label: c.name,
    hint: c.code,
    keywords: c.phone ?? '',
  }))

  const columns = React.useMemo<ColumnDef<Payment, unknown>[]>(
    () => [
      {
        accessorKey: 'receipt_number',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Receipt" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap font-medium text-foreground">
            {row.original.receipt_number}
          </span>
        ),
      },
      {
        accessorKey: 'customer_name',
        header: 'Customer',
        cell: ({ row }) => (
          <EntityCell
            primary={row.original.customer_name ?? '—'}
            secondary={
              row.original.invoice_number ? `Invoice ${row.original.invoice_number}` : 'On account'
            }
          />
        ),
      },
      {
        accessorKey: 'payment_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.payment_date)}</span>
        ),
      },
      {
        id: 'method',
        header: 'Method',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {METHOD_LABEL[row.original.method] ?? row.original.method}
          </span>
        ),
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" align="right" />,
        cell: ({ row }) => (
          <MoneyCell
            value={row.original.amount}
            tone={row.original.is_reversed ? 'muted' : 'positive'}
          />
        ),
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
        cell: ({ row }) => (
          <div className="flex justify-end" role="presentation">
            {row.original.is_reversed ? null : (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Reverse receipt ${row.original.receipt_number}`}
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
        title="Payments"
        description="Customer receipts, allocated to an invoice or held on account. Reversing a receipt un-allocates it and restores the customer balance."
        actions={
          <Button onClick={() => openQuickEntry('payment')}>
            <Plus />
            Record payment
          </Button>
        }
      />

      <DataTable<Payment>
        tableId="payments"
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
        searchPlaceholder="Search receipt or customer…"
        emptyTitle="No payments in this range"
        emptyDescription="Adjust the filters or record a new payment."
        emptyAction={
          <Button variant="secondary" onClick={() => openQuickEntry('payment')}>
            <Plus /> Record payment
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
            <Combobox
              className="h-8 w-[11rem] justify-between text-[0.8125rem]"
              value={filters.customer_id || undefined}
              onChange={(v) => setFilters({ customer_id: v })}
              options={customerOptions}
              placeholder="All customers"
              searchPlaceholder="Search customers…"
              emptyText="No customers match."
            />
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
        title="Reverse this receipt?"
        description={
          reversing
            ? `${reversing.receipt_number} · ${formatMoney(reversing.amount)} from ${
                reversing.customer_name ?? 'customer'
              }. The customer balance increases again and the original receipt is kept.`
            : undefined
        }
        confirmLabel="Reverse receipt"
        destructive
        requireReason
        loading={reverse.isPending}
        onConfirm={async (reason) => {
          if (!reversing) return
          try {
            await reverse.mutateAsync({ id: reversing.id, reason })
            toast.success('Receipt reversed')
            setReversing(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not reverse receipt')
          }
        }}
      />
    </div>
  )
}
