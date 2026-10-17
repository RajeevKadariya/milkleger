import { SlidersHorizontal } from 'lucide-react'

import { LowStockBadge, MoneyCell, MovementBadge, QtyCell, SignedQty } from '@/components/data/cells'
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
import { useProductMovements } from '@/lib/api/queries'
import type { InventoryRow } from '@/lib/api/types'
import { formatDate, formatMoney, formatQty } from '@/lib/format'

/**
 * Slide-over stock position for one product: valuation plus the most recent
 * movements that produced the current balance.
 */
export function StockDetailSheet({
  row,
  onClose,
  onAdjust,
}: {
  row: InventoryRow | null
  onClose: () => void
  onAdjust: (row: InventoryRow) => void
}) {
  const movements = useProductMovements(row?.product_id ?? 0, { page: 1, page_size: 8 }, row !== null)

  return (
    <Sheet open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" width="max-w-lg">
        <SheetHeader>
          <SheetTitle>{row ? row.name : 'Stock position'}</SheetTitle>
          <SheetDescription>
            {row ? `${row.sku} · ${row.category.replace(/_/g, ' ')}` : 'Loading…'}
          </SheetDescription>
        </SheetHeader>

        {row ? (
          <>
            <SheetBody className="space-y-5">
              <dl className="grid grid-cols-2 gap-3 text-[0.8125rem]">
                <div>
                  <dt className="text-muted-foreground">On hand</dt>
                  <dd className="mt-0.5 flex items-center gap-2">
                    <QtyCell value={row.quantity_on_hand} className="text-left" />
                    <span className="text-2xs text-muted-foreground">{row.unit}</span>
                    {row.is_low_stock ? <LowStockBadge /> : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Stock value</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={row.stock_value} className="text-left" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Average cost</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={row.average_cost} className="text-left" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Sell price</dt>
                  <dd className="mt-0.5">
                    <MoneyCell value={row.unit_price} className="text-left" />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Reorder level</dt>
                  <dd className="tnum mt-0.5 text-foreground">
                    {formatQty(row.reorder_level)} {row.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className="mt-0.5 capitalize text-foreground">
                    {row.category.replace(/_/g, ' ')}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="mb-2 text-[0.8125rem] font-medium text-foreground">
                  Recent movements
                </h3>
                {movements.isError ? (
                  <ErrorState error={movements.error} onRetry={() => movements.refetch()} />
                ) : movements.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : (movements.data?.items.length ?? 0) === 0 ? (
                  <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[0.8125rem] text-muted-foreground">
                    No movements recorded for this product yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {movements.data?.items.map((m) => (
                      <li key={m.id} className="flex items-start justify-between gap-3 px-3 py-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <MovementBadge type={m.movement_type} />
                            <span className="text-2xs text-muted-foreground">
                              {formatDate(m.occurred_on)}
                            </span>
                          </div>
                          {m.notes ? (
                            <p className="mt-0.5 truncate text-2xs text-muted-foreground" title={m.notes}>
                              {m.notes}
                            </p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-right">
                          <SignedQty value={m.quantity} />
                          <p className="tnum text-2xs text-muted-foreground">
                            bal {formatQty(m.balance_after)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <p className="text-2xs text-muted-foreground">
                Stock value = on hand × average cost ({formatMoney(row.stock_value)}).
              </p>
            </SheetBody>

            <SheetFooter>
              <Button onClick={() => onAdjust(row)}>
                <SlidersHorizontal /> Adjust stock
              </Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
