import { useSale } from '@/lib/api/queries'
import { MoneyCell, StatusBadge } from '@/components/data/cells'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/feedback/error-state'
import { formatDate, formatMoney, formatQty, toNumber } from '@/lib/format'

/**
 * Slide-over invoice detail. Fetches the full sale (including line items) on
 * open so the list payload can stay lean.
 */
export function SaleDetailSheet({
  saleId,
  onClose,
}: {
  saleId: number | null
  onClose: () => void
}) {
  const sale = useSale(saleId ?? 0, saleId !== null)
  const data = sale.data

  return (
    <Sheet open={saleId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" width="max-w-lg">
        <SheetHeader>
          <SheetTitle>{data ? `Invoice ${data.invoice_number}` : 'Invoice'}</SheetTitle>
          <SheetDescription>
            {data
              ? `${data.customer_name ?? 'Customer'} · ${formatDate(data.sale_date)}`
              : 'Loading invoice…'}
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-5">
          {sale.isError ? (
            <ErrorState error={sale.error} onRetry={() => sale.refetch()} />
          ) : sale.isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 text-[0.8125rem]">
                <div>
                  <dt className="text-muted-foreground">Sale type</dt>
                  <dd className="mt-0.5 capitalize text-foreground">{data.sale_type}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="mt-0.5">
                    <StatusBadge status={data.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Gross profit</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={data.gross_profit} tone={toNumber(data.gross_profit) >= 0 ? 'positive' : 'negative'} className="text-left" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Cost of goods</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={data.cost_of_goods} tone="muted" className="text-left" />
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="mb-2 text-[0.8125rem] font-medium text-foreground">Line items</h3>
                <div className="overflow-hidden rounded-lg border border-border">
                  <table className="w-full text-[0.8125rem]">
                    <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Product</th>
                        <th className="px-3 py-2 text-right font-semibold">Qty</th>
                        <th className="px-3 py-2 text-right font-semibold">Price</th>
                        <th className="px-3 py-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((item) => (
                        <tr key={item.id} className="border-t border-border/70">
                          <td className="px-3 py-2">
                            <span className="font-medium text-foreground">
                              {item.product_name ?? `#${item.product_id}`}
                            </span>
                          </td>
                          <td className="tnum px-3 py-2 text-right">
                            {formatQty(item.quantity, 3)}
                            {item.product_unit ? (
                              <span className="ml-1 text-2xs text-muted-foreground">
                                {item.product_unit}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <MoneyCell value={item.unit_price} tone="muted" />
                          </td>
                          <td className="px-3 py-2">
                            <MoneyCell value={item.line_total} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <dl className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[0.8125rem]">
                <Row label="Subtotal" value={data.subtotal} muted />
                {toNumber(data.discount) > 0 ? (
                  <Row label="Discount" value={data.discount} muted negative />
                ) : null}
                <div className="flex items-center justify-between border-t border-border pt-1">
                  <dt className="font-medium text-foreground">Total</dt>
                  <dd className="tnum font-semibold text-foreground">
                    <MoneyCell value={data.total} className="font-semibold" />
                  </dd>
                </div>
                <Row label="Amount paid" value={data.amount_paid} muted />
                <div className="flex items-center justify-between">
                  <dt className="font-medium text-foreground">Balance due</dt>
                  <dd>
                    <MoneyCell
                      value={data.balance_due}
                      tone={toNumber(data.balance_due) > 0 ? 'warning' : 'muted'}
                      className="font-semibold"
                    />
                  </dd>
                </div>
              </dl>

              {data.notes ? (
                <div className="text-[0.8125rem]">
                  <p className="text-muted-foreground">Notes</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-foreground">{data.notes}</p>
                </div>
              ) : null}

              {data.status === 'reversed' && data.reversal_reason ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive-muted/50 px-3 py-2 text-[0.8125rem] text-destructive">
                  <p className="font-medium">Reversed</p>
                  <p className="mt-0.5">{data.reversal_reason}</p>
                </div>
              ) : null}
            </>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

function Row({
  label,
  value,
  muted,
  negative,
}: {
  label: string
  value: string
  muted?: boolean
  negative?: boolean
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className={muted ? 'text-muted-foreground' : 'text-foreground'}>{label}</dt>
      <dd className="tnum text-muted-foreground">
        {negative ? '− ' : ''}
        {formatMoney(value)}
      </dd>
    </div>
  )
}
