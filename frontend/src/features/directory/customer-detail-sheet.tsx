import { Pencil, Plus, Power, Receipt } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { MoneyCell, StatusBadge } from '@/components/data/cells'
import { Pagination } from '@/components/data/pagination'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { ErrorState } from '@/components/feedback/error-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { StatementTable } from '@/features/directory/statement-table'
import { PaymentForm } from '@/features/payments/payment-form'
import {
  useCustomer,
  useCustomerBalance,
  useCustomerPayments,
  useCustomerSales,
  useCustomerStatement,
  useDeactivateCustomer,
  useUpdateCustomer,
} from '@/lib/api/queries'
import type { Customer } from '@/lib/api/types'
import { formatDate, formatMoney, toNumber } from '@/lib/format'
import { usePagination } from '@/lib/hooks'

/**
 * Slide-over customer profile with balance, ledger statement, invoices and
 * receipts. Only the active tab's queries mount, so opening the panel is cheap.
 */
export function CustomerDetailSheet({
  customerId,
  onClose,
  onEdit,
}: {
  customerId: number | null
  onClose: () => void
  onEdit: (customer: Customer) => void
}) {
  const open = customerId !== null
  const customer = useCustomer(customerId ?? 0, open)
  const deactivate = useDeactivateCustomer()
  const reactivate = useUpdateCustomer()
  const [confirming, setConfirming] = React.useState(false)

  const data = customer.data

  const toggleActive = () => {
    if (!data) return
    if (!data.is_active) {
      reactivate.mutate(
        { id: data.id, body: { is_active: true } },
        {
          onSuccess: () => toast.success('Customer reactivated'),
          onError: (err) =>
            toast.error(err instanceof Error ? err.message : 'Could not reactivate customer'),
        },
      )
      return
    }
    setConfirming(true)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="right" width="max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {data ? data.name : 'Customer'}
              {data?.is_walk_in ? <Badge variant="neutral">Walk-in</Badge> : null}
              {data && !data.is_active ? <Badge variant="destructive">Inactive</Badge> : null}
            </SheetTitle>
            <SheetDescription>
              {data ? `${data.code}${data.phone ? ` · ${data.phone}` : ''}` : 'Loading customer…'}
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {customer.isError ? (
              <ErrorState error={customer.error} onRetry={() => customer.refetch()} />
            ) : customer.isLoading || !data ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <Tabs key={data.id} defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="statement">Statement</TabsTrigger>
                  <TabsTrigger value="invoices">Invoices</TabsTrigger>
                  <TabsTrigger value="payments">Receipts</TabsTrigger>
                </TabsList>
                <TabsContent value="overview">
                  <OverviewTab customer={data} />
                </TabsContent>
                <TabsContent value="statement">
                  <StatementTab customerId={data.id} opening={data.opening_balance} />
                </TabsContent>
                <TabsContent value="invoices">
                  <InvoicesTab customerId={data.id} />
                </TabsContent>
                <TabsContent value="payments">
                  <PaymentsTab customerId={data.id} />
                </TabsContent>
              </Tabs>
            )}
          </SheetBody>

          {data ? (
            <SheetFooter>
              <Button variant="outline" onClick={toggleActive} loading={reactivate.isPending}>
                <Power />
                {data.is_active ? 'Deactivate' : 'Reactivate'}
              </Button>
              <Button onClick={() => onEdit(data)}>
                <Pencil />
                Edit
              </Button>
            </SheetFooter>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Rendered outside the sheet: a modal dialog nested in another modal
          dialog cannot receive pointer events (Radix sets `pointer-events: none`
          on the body). */}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Deactivate this customer?"
        description={
          data
            ? `${data.name} will be hidden from pickers and cannot be selected on new invoices. Existing history is kept and you can reactivate them later.`
            : undefined
        }
        confirmLabel="Deactivate"
        destructive
        loading={deactivate.isPending}
        onConfirm={async () => {
          if (!data) return
          try {
            await deactivate.mutateAsync(data.id)
            toast.success('Customer deactivated')
            setConfirming(false)
            onClose()
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not deactivate customer')
          }
        }}
      />
    </>
  )
}

function OverviewTab({ customer }: { customer: Customer }) {
  const balance = useCustomerBalance(customer.id)
  const { openQuickEntry } = useUI()
  const [showPayment, setShowPayment] = React.useState(false)
  const b = balance.data

  return (
    <div className="space-y-5">
      {balance.isError ? (
        <ErrorState error={balance.error} onRetry={() => balance.refetch()} />
      ) : balance.isLoading || !b ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Opening" value={formatMoney(b.opening_balance)} muted />
            <Stat label="Invoiced" value={formatMoney(b.total_invoiced)} muted />
            <Stat label="Paid" value={formatMoney(b.total_paid)} muted />
            <Stat
              label="Balance due"
              value={formatMoney(b.balance_due)}
              tone={toNumber(b.balance_due) > 0 ? 'warning' : 'positive'}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-[0.8125rem]">
            <span className="text-muted-foreground">
              Credit limit {formatMoney(b.credit_limit)}
            </span>
            <span className="flex items-center gap-2">
              {b.is_over_limit ? <Badge variant="destructive">Over limit</Badge> : null}
              <span className="tnum text-foreground">
                {formatMoney(b.credit_available)} available
              </span>
            </span>
          </div>
        </>
      )}

      <dl className="grid grid-cols-1 gap-3 text-[0.8125rem] sm:grid-cols-2">
        <Detail label="Phone" value={customer.phone} />
        <Detail label="Email" value={customer.email} />
        <Detail label="Address" value={customer.address} />
        <Detail label="Notes" value={customer.notes} />
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setShowPayment((v) => !v)}>
          <Receipt />
          {showPayment ? 'Cancel payment' : 'Record payment'}
        </Button>
        <Button variant="outline" onClick={() => openQuickEntry('sale')}>
          <Plus />
          New invoice
        </Button>
      </div>

      {showPayment ? (
        <div className="rounded-lg border border-border p-4">
          <PaymentForm customerId={customer.id} onDone={() => setShowPayment(false)} />
        </div>
      ) : null}
    </div>
  )
}

function StatementTab({ customerId, opening }: { customerId: number; opening: string }) {
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const statement = useCustomerStatement(customerId, {
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="h-8 w-[9.5rem]"
          aria-label="From date"
        />
        <Input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="h-8 w-[9.5rem]"
          aria-label="To date"
        />
        {dateFrom || dateTo ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDateFrom('')
              setDateTo('')
            }}
          >
            Clear
          </Button>
        ) : null}
      </div>

      {statement.isError ? (
        <ErrorState error={statement.error} onRetry={() => statement.refetch()} />
      ) : statement.isLoading || !statement.data ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <StatementTable
          lines={statement.data.lines}
          openingBalance={opening}
          closingBalance={statement.data.closing_balance}
        />
      )}
    </div>
  )
}

function InvoicesTab({ customerId }: { customerId: number }) {
  const { page, pageSize, setPage, setPageSize } = usePagination(10)
  const sales = useCustomerSales(customerId, { page, page_size: pageSize })

  if (sales.isError) return <ErrorState error={sales.error} onRetry={() => sales.refetch()} />
  if (sales.isLoading && !sales.data) return <Skeleton className="h-40 w-full" />

  const items = sales.data?.items ?? []

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-[0.8125rem]">
        <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Invoice</th>
            <th className="px-3 py-2 text-left font-semibold">Date</th>
            <th className="px-3 py-2 text-right font-semibold">Total</th>
            <th className="px-3 py-2 text-right font-semibold">Balance</th>
            <th className="px-3 py-2 text-left font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                No invoices for this customer.
              </td>
            </tr>
          ) : (
            items.map((s) => (
              <tr key={s.id} className="border-t border-border/70">
                <td className="tnum whitespace-nowrap px-3 py-2 font-medium text-foreground">
                  {s.invoice_number}
                </td>
                <td className="tnum whitespace-nowrap px-3 py-2">{formatDate(s.sale_date)}</td>
                <td className="px-3 py-2">
                  <MoneyCell value={s.total} />
                </td>
                <td className="px-3 py-2">
                  <MoneyCell
                    value={s.balance_due}
                    tone={toNumber(s.balance_due) > 0 ? 'warning' : 'muted'}
                  />
                </td>
                <td className="px-3 py-2">
                  <StatusBadge status={s.status} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {(sales.data?.total ?? 0) > 0 ? (
        <Pagination
          page={sales.data?.page ?? page}
          pageSize={sales.data?.page_size ?? pageSize}
          total={sales.data?.total ?? 0}
          pages={sales.data?.pages ?? 1}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      ) : null}
    </div>
  )
}

function PaymentsTab({ customerId }: { customerId: number }) {
  const { page, pageSize, setPage, setPageSize } = usePagination(10)
  const payments = useCustomerPayments(customerId, { page, page_size: pageSize })

  if (payments.isError) return <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
  if (payments.isLoading && !payments.data) return <Skeleton className="h-40 w-full" />

  const items = payments.data?.items ?? []

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-[0.8125rem]">
        <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Receipt</th>
            <th className="px-3 py-2 text-left font-semibold">Date</th>
            <th className="px-3 py-2 text-left font-semibold">Method</th>
            <th className="px-3 py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                No receipts recorded yet.
              </td>
            </tr>
          ) : (
            items.map((p) => (
              <tr key={p.id} className="border-t border-border/70">
                <td className="tnum whitespace-nowrap px-3 py-2 font-medium text-foreground">
                  <span className="flex items-center gap-2">
                    {p.receipt_number}
                    {p.is_reversed ? <Badge variant="destructive">Reversed</Badge> : null}
                  </span>
                </td>
                <td className="tnum whitespace-nowrap px-3 py-2">{formatDate(p.payment_date)}</td>
                <td className="px-3 py-2 capitalize text-muted-foreground">
                  {p.method.replace(/_/g, ' ')}
                </td>
                <td className="px-3 py-2">
                  <MoneyCell value={p.amount} tone={p.is_reversed ? 'muted' : 'default'} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {(payments.data?.total ?? 0) > 0 ? (
        <Pagination
          page={payments.data?.page ?? page}
          pageSize={payments.data?.page_size ?? pageSize}
          total={payments.data?.total ?? 0}
          pages={payments.data?.pages ?? 1}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      ) : null}
    </div>
  )
}

function Stat({
  label,
  value,
  tone = 'default',
  muted,
}: {
  label: string
  value: React.ReactNode
  tone?: 'default' | 'positive' | 'warning'
  muted?: boolean
}) {
  const toneClass = {
    default: 'text-foreground',
    positive: 'text-success',
    warning: 'text-warning',
  }[tone]
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`tnum mt-0.5 text-sm font-medium ${muted ? 'text-muted-foreground' : toneClass}`}>
        {value}
      </p>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-foreground">{value}</dd>
    </div>
  )
}
