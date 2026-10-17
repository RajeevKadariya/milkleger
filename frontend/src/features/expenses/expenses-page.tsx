import type { ColumnDef } from '@tanstack/react-table'
import { Eye, Plus, Receipt, Tag, Undo2, Wallet } from 'lucide-react'
import * as React from 'react'

import { useAuth } from '@/lib/auth/auth-context'
import { EntityCell, MoneyCell, StatusBadge } from '@/components/data/cells'
import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { StatCard } from '@/components/data/stat-card'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox } from '@/components/ui/combobox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { paymentMethodLabel } from '@/features/expenses/constants'
import { ExpenseDetailSheet } from '@/features/expenses/expense-detail-sheet'
import { ExpenseForm } from '@/features/expenses/expense-form'
import { useExpenseCategories, useExpenses, useReportExpenses, useReverseExpense } from '@/lib/api/queries'
import type { Expense } from '@/lib/api/types'
import { formatDate, formatMoney, isoDaysAgo, toNumber, todayIso } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type ExpenseFilters = {
  date_from: string
  date_to: string
  category_id: string
  include_reversed: boolean
}

export function ExpensesPage() {
  const { isAdmin } = useAuth()
  const categories = useExpenseCategories()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<ExpenseFilters>('expenses', {
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
    category_id: '',
    include_reversed: false,
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.category_id, filters.include_reversed])

  const list = useExpenses({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    category_id: filters.category_id ? Number(filters.category_id) : undefined,
    include_reversed: filters.include_reversed ? true : undefined,
  })

  // Range totals come from the reports aggregate, which counts every matching
  // row (not just the current page).
  const report = useReportExpenses({
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
  })
  const reportRows = report.data ?? []
  const spend = reportRows.reduce((sum, r) => sum + toNumber(r.amount), 0)
  const entries = reportRows.reduce((sum, r) => sum + r.entries, 0)
  const top = reportRows[0]

  const reverse = useReverseExpense()
  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Expense | null>(null)
  const [reversing, setReversing] = React.useState<Expense | null>(null)

  const openCreate = React.useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])
  const openEdit = React.useCallback((expense: Expense) => {
    setDetailId(null)
    setEditing(expense)
    setFormOpen(true)
  }, [])

  const categoryOptions = (categories.data ?? []).map((c) => ({
    value: String(c.id),
    label: c.name,
  }))

  const columns = React.useMemo<ColumnDef<Expense, unknown>[]>(
    () => [
      {
        accessorKey: 'expense_date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.expense_date)}</span>
        ),
      },
      {
        accessorKey: 'category_name',
        header: 'Category',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {row.original.category_name ?? '—'}
          </span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ row }) => (
          <EntityCell primary={row.original.description} secondary={row.original.vendor ?? '—'} />
        ),
      },
      {
        id: 'method',
        header: 'Method',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {paymentMethodLabel(row.original.payment_method)}
          </span>
        ),
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" align="right" />,
        cell: ({ row }) => (
          <MoneyCell value={row.original.amount} tone={row.original.is_reversed ? 'muted' : 'default'} />
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <StatusBadge status={row.original.is_reversed ? 'reversed' : 'posted'} />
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
              aria-label={`View ${row.original.description}`}
              title="View"
              onClick={() => setDetailId(row.original.id)}
            >
              <Eye />
            </Button>
            {isAdmin && !row.original.is_reversed ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Reverse ${row.original.description}`}
                title="Reverse"
                onClick={() => setReversing(row.original)}
              >
                <Undo2 />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [isAdmin],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Expenses"
        description="Operating spend by category. Reversals keep the original entry and mark it as reversed, so the audit trail is never lost."
        actions={
          <Button onClick={openCreate}>
            <Plus />
            Record expense
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Spend"
          value={report.isLoading ? '—' : formatMoney(spend)}
          icon={Wallet}
          hint={filters.date_from && filters.date_to ? `${filters.date_from} → ${filters.date_to}` : 'All dates'}
        />
        <StatCard
          label="Entries"
          value={report.isLoading ? '—' : entries}
          icon={Receipt}
          hint="Active (non-reversed)"
        />
        <StatCard
          label="Top category"
          value={
            report.isLoading ? '—' : (
              <span className="block truncate text-base">{top?.category_name ?? '—'}</span>
            )
          }
          icon={Tag}
          hint={top ? formatMoney(top.amount) : 'No spend in range'}
        />
      </div>

      <DataTable<Expense>
        tableId="expenses"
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
        onRowClick={(expense) => setDetailId(expense.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search description or vendor…"
        emptyTitle="No expenses in this range"
        emptyDescription="Adjust the filters or record a new expense."
        emptyAction={
          <Button variant="secondary" onClick={openCreate}>
            <Plus /> Record expense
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
              value={filters.category_id || undefined}
              onChange={(v) => setFilters({ category_id: v })}
              options={categoryOptions}
              placeholder="All categories"
              searchPlaceholder="Search categories…"
              emptyText="No categories match."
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

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit expense' : 'Record expense'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Correct the category, amount, date or details. Reversed expenses cannot be edited.'
                : 'Log an operating cost against a category. Amounts are positive; reversals keep the original entry.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {formOpen ? (
              <ExpenseForm
                key={editing?.id ?? 'new'}
                expense={editing}
                canManageCategories={isAdmin}
                onDone={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <ExpenseDetailSheet
        expenseId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={openEdit}
        onReverse={setReversing}
        isAdmin={isAdmin}
      />

      <ConfirmDialog
        open={Boolean(reversing)}
        onOpenChange={(open) => !open && setReversing(null)}
        title="Reverse this expense?"
        description={
          reversing
            ? `${reversing.description} · ${formatMoney(reversing.amount)}. The entry stays on record marked as reversed and no longer counts toward spend.`
            : undefined
        }
        confirmLabel="Reverse expense"
        destructive
        requireReason
        loading={reverse.isPending}
        onConfirm={async (reason) => {
          if (!reversing) return
          try {
            await reverse.mutateAsync({ id: reversing.id, reason })
            toast.success('Expense reversed')
            setReversing(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not reverse expense')
          }
        }}
      />
    </div>
  )
}
