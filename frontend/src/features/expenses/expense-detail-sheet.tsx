import { Pencil, Undo2 } from 'lucide-react'
import type * as React from 'react'

import { StatusBadge } from '@/components/data/cells'
import { ErrorState } from '@/components/feedback/error-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { paymentMethodLabel } from '@/features/expenses/constants'
import { useExpense } from '@/lib/api/queries'
import type { Expense } from '@/lib/api/types'
import { formatDate, formatDateTime, formatMoney } from '@/lib/format'

/**
 * Slide-over detail for a single expense. Reversed expenses are read-only —
 * the API refuses to edit or reverse them a second time.
 */
export function ExpenseDetailSheet({
  expenseId,
  onClose,
  onEdit,
  onReverse,
  isAdmin,
}: {
  expenseId: number | null
  onClose: () => void
  onEdit: (expense: Expense) => void
  onReverse: (expense: Expense) => void
  isAdmin: boolean
}) {
  const open = expenseId !== null
  const expense = useExpense(expenseId ?? 0, open)
  const data = expense.data

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" width="max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {data ? data.description : 'Expense'}
            {data ? <StatusBadge status={data.is_reversed ? 'reversed' : 'posted'} /> : null}
          </SheetTitle>
          <SheetDescription>
            {data
              ? `${data.category_name ?? 'Uncategorised'} · ${formatDate(data.expense_date)}`
              : 'Loading expense…'}
          </SheetDescription>
        </SheetHeader>

        <SheetBody>
          {expense.isError ? (
            <ErrorState error={expense.error} onRetry={() => expense.refetch()} />
          ) : expense.isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat
                  label="Amount"
                  value={formatMoney(data.amount)}
                  tone={data.is_reversed ? 'muted' : 'default'}
                />
                <Stat label="Method" value={paymentMethodLabel(data.payment_method)} />
                <Stat label="Date" value={formatDate(data.expense_date)} />
              </div>

              <dl className="grid grid-cols-1 gap-3 text-[0.8125rem] sm:grid-cols-2">
                <Detail label="Category" value={data.category_name} />
                <Detail label="Vendor" value={data.vendor} />
                <Detail label="Description" value={data.description} className="sm:col-span-2" />
                <Detail label="Notes" value={data.notes} className="sm:col-span-2" />
              </dl>

              {data.is_reversed ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive-muted/40 px-3 py-2">
                  <p className="flex items-center gap-2 text-[0.8125rem] font-medium text-destructive">
                    <Badge variant="destructive">Reversed</Badge>
                    {data.reversal_reason ?? 'No reason recorded.'}
                  </p>
                </div>
              ) : null}

              <p className="text-2xs text-muted-foreground">
                Expense #{data.id} · recorded {formatDateTime(data.created_at)}
              </p>
            </div>
          )}
        </SheetBody>

        {data ? (
          <SheetFooter>
            <Button variant="outline" onClick={() => onEdit(data)} disabled={data.is_reversed}>
              <Pencil />
              Edit
            </Button>
            {isAdmin && !data.is_reversed ? (
              <Button variant="destructive" onClick={() => onReverse(data)}>
                <Undo2 />
                Reverse
              </Button>
            ) : null}
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Stat({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: React.ReactNode
  tone?: 'default' | 'muted'
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={`tnum mt-0.5 text-sm font-medium ${
          tone === 'muted' ? 'text-muted-foreground line-through' : 'text-foreground'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

function Detail({
  label,
  value,
  className,
}: {
  label: string
  value: string | null
  className?: string
}) {
  if (!value) return null
  return (
    <div className={className}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-foreground">{value}</dd>
    </div>
  )
}
