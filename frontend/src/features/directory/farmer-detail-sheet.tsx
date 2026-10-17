import { Pencil, Plus, Power, Wallet } from 'lucide-react'
import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { MoneyCell, QtyCell } from '@/components/data/cells'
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
import { FarmerPaymentForm } from '@/features/directory/farmer-payment-form'
import { StatementTable } from '@/features/directory/statement-table'
import {
  useDeactivateFarmer,
  useFarmer,
  useFarmerBalance,
  useFarmerCollections,
  useFarmerPayments,
  useFarmerStatement,
  useUpdateFarmer,
} from '@/lib/api/queries'
import type { Farmer } from '@/lib/api/types'
import { formatDate, formatMoney, formatQty, toNumber } from '@/lib/format'
import { usePagination } from '@/lib/hooks'

/**
 * Slide-over farmer profile with payable balance, ledger statement, collection
 * history, payouts and a "pay farmer" form. Only the active tab mounts.
 */
export function FarmerDetailSheet({
  farmerId,
  onClose,
  onEdit,
}: {
  farmerId: number | null
  onClose: () => void
  onEdit: (farmer: Farmer) => void
}) {
  const open = farmerId !== null
  const farmer = useFarmer(farmerId ?? 0, open)
  const deactivate = useDeactivateFarmer()
  const reactivate = useUpdateFarmer()
  const [confirming, setConfirming] = React.useState(false)
  const data = farmer.data

  const toggleActive = () => {
    if (!data) return
    if (!data.is_active) {
      reactivate.mutate(
        { id: data.id, body: { is_active: true } },
        {
          onSuccess: () => toast.success('Farmer reactivated'),
          onError: (err) =>
            toast.error(err instanceof Error ? err.message : 'Could not reactivate farmer'),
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
              {data ? data.name : 'Farmer'}
              {data && !data.is_active ? <Badge variant="destructive">Inactive</Badge> : null}
            </SheetTitle>
            <SheetDescription>
              {data
                ? `${data.code}${data.village ? ` · ${data.village}` : ''}${data.phone ? ` · ${data.phone}` : ''}`
                : 'Loading farmer…'}
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {farmer.isError ? (
              <ErrorState error={farmer.error} onRetry={() => farmer.refetch()} />
            ) : farmer.isLoading || !data ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <Tabs key={data.id} defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="statement">Statement</TabsTrigger>
                  <TabsTrigger value="collections">Collections</TabsTrigger>
                  <TabsTrigger value="payments">Payouts</TabsTrigger>
                </TabsList>
                <TabsContent value="overview">
                  <OverviewTab farmer={data} />
                </TabsContent>
                <TabsContent value="statement">
                  <StatementTab farmerId={data.id} />
                </TabsContent>
                <TabsContent value="collections">
                  <CollectionsTab farmerId={data.id} />
                </TabsContent>
                <TabsContent value="payments">
                  <PaymentsTab farmerId={data.id} />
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

      {/* Kept outside the sheet so the nested modal can receive pointer events. */}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Deactivate this farmer?"
        description={
          data
            ? `${data.name} will be hidden from pickers and cannot be selected on new collections. Existing history is kept and you can reactivate them later.`
            : undefined
        }
        confirmLabel="Deactivate"
        destructive
        loading={deactivate.isPending}
        onConfirm={async () => {
          if (!data) return
          try {
            await deactivate.mutateAsync(data.id)
            toast.success('Farmer deactivated')
            setConfirming(false)
            onClose()
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not deactivate farmer')
          }
        }}
      />
    </>
  )
}

function OverviewTab({ farmer }: { farmer: Farmer }) {
  const balance = useFarmerBalance(farmer.id)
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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Liters supplied" value={formatQty(b.total_liters)} muted />
          <Stat label="Value" value={formatMoney(b.total_amount)} muted />
          <Stat label="Paid" value={formatMoney(b.total_paid)} muted />
          <Stat
            label="Payable"
            value={formatMoney(b.balance_payable)}
            tone={toNumber(b.balance_payable) > 0 ? 'warning' : 'positive'}
          />
        </div>
      )}

      <dl className="grid grid-cols-1 gap-3 text-[0.8125rem] sm:grid-cols-2">
        <Detail label="Phone" value={farmer.phone} />
        <Detail label="Village" value={farmer.village} />
        <Detail label="Email" value={farmer.email} />
        <Detail label="Address" value={farmer.address} />
        <Detail
          label="Default rate / liter"
          value={formatMoney(farmer.default_rate_per_liter)}
        />
        <Detail label="Opening balance" value={formatMoney(farmer.opening_balance)} />
        <Detail label="Notes" value={farmer.notes} />
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setShowPayment((v) => !v)}>
          <Wallet />
          {showPayment ? 'Cancel payout' : 'Pay farmer'}
        </Button>
        <Button variant="outline" onClick={() => openQuickEntry('milk')}>
          <Plus />
          New collection
        </Button>
      </div>

      {showPayment ? (
        <div className="rounded-lg border border-border p-4">
          <FarmerPaymentForm farmerId={farmer.id} onDone={() => setShowPayment(false)} />
        </div>
      ) : null}
    </div>
  )
}

function StatementTab({ farmerId }: { farmerId: number }) {
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const statement = useFarmerStatement(farmerId, {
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
          openingBalance={statement.data.lines[0]?.balance}
          closingBalance={statement.data.closing_balance}
        />
      )}
    </div>
  )
}

function CollectionsTab({ farmerId }: { farmerId: number }) {
  const { page, pageSize, setPage, setPageSize } = usePagination(10)
  const collections = useFarmerCollections(farmerId, { page, page_size: pageSize })

  if (collections.isError)
    return <ErrorState error={collections.error} onRetry={() => collections.refetch()} />
  if (collections.isLoading && !collections.data) return <Skeleton className="h-40 w-full" />

  const items = collections.data?.items ?? []

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-[0.8125rem]">
        <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Date</th>
            <th className="px-3 py-2 text-left font-semibold">Shift</th>
            <th className="px-3 py-2 text-right font-semibold">Qty (L)</th>
            <th className="px-3 py-2 text-right font-semibold">Fat</th>
            <th className="px-3 py-2 text-right font-semibold">SNF</th>
            <th className="px-3 py-2 text-right font-semibold">Rate</th>
            <th className="px-3 py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                No collections recorded yet.
              </td>
            </tr>
          ) : (
            items.map((c) => (
              <tr key={c.id} className="border-t border-border/70">
                <td className="tnum whitespace-nowrap px-3 py-2">
                  <span className="flex items-center gap-2">
                    {formatDate(c.collection_date)}
                    {c.is_reversed ? <Badge variant="destructive">Reversed</Badge> : null}
                  </span>
                </td>
                <td className="px-3 py-2 capitalize text-muted-foreground">{c.shift}</td>
                <td className="px-3 py-2 text-right">
                  <QtyCell value={c.quantity_liters} className="justify-end" />
                </td>
                <td className="tnum px-3 py-2 text-right text-muted-foreground">
                  {c.fat_percent ? formatQty(c.fat_percent, 1) : '—'}
                </td>
                <td className="tnum px-3 py-2 text-right text-muted-foreground">
                  {c.snf_percent ? formatQty(c.snf_percent, 1) : '—'}
                </td>
                <td className="px-3 py-2 text-right">
                  <MoneyCell value={c.rate_per_liter} tone="muted" />
                </td>
                <td className="px-3 py-2 text-right">
                  <MoneyCell value={c.amount} tone={c.is_reversed ? 'muted' : 'default'} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      {(collections.data?.total ?? 0) > 0 ? (
        <Pagination
          page={collections.data?.page ?? page}
          pageSize={collections.data?.page_size ?? pageSize}
          total={collections.data?.total ?? 0}
          pages={collections.data?.pages ?? 1}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      ) : null}
    </div>
  )
}

function PaymentsTab({ farmerId }: { farmerId: number }) {
  const { page, pageSize, setPage, setPageSize } = usePagination(10)
  const payments = useFarmerPayments(farmerId, { page, page_size: pageSize })

  if (payments.isError)
    return <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
  if (payments.isLoading && !payments.data) return <Skeleton className="h-40 w-full" />

  const items = payments.data?.items ?? []

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-[0.8125rem]">
        <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Date</th>
            <th className="px-3 py-2 text-left font-semibold">Method</th>
            <th className="px-3 py-2 text-left font-semibold">Reference</th>
            <th className="px-3 py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                No payouts recorded yet.
              </td>
            </tr>
          ) : (
            items.map((p) => (
              <tr key={p.id} className="border-t border-border/70">
                <td className="tnum whitespace-nowrap px-3 py-2">{formatDate(p.payment_date)}</td>
                <td className="px-3 py-2 capitalize text-muted-foreground">
                  {p.method.replace(/_/g, ' ')}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{p.reference ?? '—'}</td>
                <td className="px-3 py-2">
                  <MoneyCell value={p.amount} />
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
