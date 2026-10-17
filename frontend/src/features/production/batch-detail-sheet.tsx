import { CheckCheck, Undo2 } from 'lucide-react'

import { BatchStatusBadge, MoneyCell, QtyCell } from '@/components/data/cells'
import { ErrorState } from '@/components/feedback/error-state'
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
import { useBatch } from '@/lib/api/queries'
import type { ProductionBatch } from '@/lib/api/types'
import { formatDate, formatDateTime, formatQty, percent } from '@/lib/format'

/**
 * Slide-over batch detail. Fetches the full batch (with its inputs) on open so
 * the list payload can stay lean. Complete/reverse are owned by the page so the
 * confirmations behave identically from the table and the panel.
 */
export function BatchDetailSheet({
  batchId,
  onClose,
  onComplete,
  onReverse,
  isAdmin,
}: {
  batchId: number | null
  onClose: () => void
  onComplete: (batch: ProductionBatch) => void
  onReverse: (batch: ProductionBatch) => void
  isAdmin: boolean
}) {
  const batch = useBatch(batchId ?? 0, batchId !== null)
  const data = batch.data

  return (
    <Sheet open={batchId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" width="max-w-lg">
        <SheetHeader>
          <SheetTitle>{data ? data.batch_code : 'Production batch'}</SheetTitle>
          <SheetDescription>
            {data
              ? `${data.output_product_name ?? 'Product'} · ${formatDate(data.production_date)}`
              : 'Loading batch…'}
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-5">
          {batch.isError ? (
            <ErrorState error={batch.error} onRetry={() => batch.refetch()} />
          ) : batch.isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 text-[0.8125rem]">
                <div>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="mt-0.5">
                    <BatchStatusBadge status={data.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Yield</dt>
                  <dd className="tnum mt-0.5 text-foreground">{percent(data.yield_percent, 2)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Output</dt>
                  <dd className="mt-0.5">
                    <QtyCell value={data.output_quantity} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Waste / loss</dt>
                  <dd className="mt-0.5">
                    <QtyCell value={data.waste_quantity} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Output unit cost</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={data.output_unit_cost} className="text-left" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="mt-0.5 text-foreground">{formatDateTime(data.created_at)}</dd>
                </div>
              </dl>

              <div>
                <h3 className="mb-2 text-[0.8125rem] font-medium text-foreground">Inputs consumed</h3>
                <div className="overflow-hidden rounded-lg border border-border">
                  <table className="w-full text-[0.8125rem]">
                    <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">Product</th>
                        <th className="px-3 py-2 text-right font-semibold">Qty</th>
                        <th className="px-3 py-2 text-right font-semibold">Unit cost</th>
                        <th className="px-3 py-2 text-right font-semibold">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.inputs.map((item) => (
                        <tr key={item.id} className="border-t border-border/70">
                          <td className="px-3 py-2">
                            <span className="font-medium text-foreground">
                              {item.product_name ?? `#${item.product_id}`}
                            </span>
                          </td>
                          <td className="tnum px-3 py-2 text-right">{formatQty(item.quantity, 3)}</td>
                          <td className="px-3 py-2">
                            <MoneyCell value={item.unit_cost} tone="muted" />
                          </td>
                          <td className="px-3 py-2">
                            <MoneyCell value={item.line_cost} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <dl className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[0.8125rem]">
                <Row label="Inputs cost" value={data.input_cost_total} />
                <Row label="Overhead" value={data.overhead_cost} />
                <div className="flex items-center justify-between border-t border-border pt-1">
                  <dt className="font-medium text-foreground">Total cost</dt>
                  <dd className="tnum font-semibold text-foreground">
                    <MoneyCell value={data.total_cost} className="font-semibold" />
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

        {data && (data.status === 'draft' || (isAdmin && data.status === 'completed')) ? (
          <SheetFooter className="gap-2">
            {isAdmin && data.status === 'completed' ? (
              <Button variant="secondary" onClick={() => onReverse(data)}>
                <Undo2 /> Reverse
              </Button>
            ) : null}
            {data.status === 'draft' ? (
              <Button onClick={() => onComplete(data)}>
                <CheckCheck /> Complete
              </Button>
            ) : null}
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tnum text-muted-foreground">
        <MoneyCell value={value} tone="muted" />
      </dd>
    </div>
  )
}
