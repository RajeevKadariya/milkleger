import { Pencil, Power, SlidersHorizontal } from 'lucide-react'
import * as React from 'react'

import { MovementBadge, QtyCell, SignedQty } from '@/components/data/cells'
import { ErrorState } from '@/components/feedback/error-state'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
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
import { categoryLabel } from '@/features/directory/constants'
import { toast } from '@/components/ui/toast'
import {
  useDeactivateProduct,
  useProduct,
  useProductMovements,
  useUpdateProduct,
} from '@/lib/api/queries'
import type { Product } from '@/lib/api/types'
import { formatDate, formatMoney, formatQty } from '@/lib/format'

/**
 * Slide-over product profile: stock position, pricing and the most recent
 * movements, plus edit / adjust / deactivate actions.
 */
export function ProductDetailSheet({
  productId,
  onClose,
  onEdit,
  onAdjust,
}: {
  productId: number | null
  onClose: () => void
  onEdit: (product: Product) => void
  onAdjust: (product: Product) => void
}) {
  const open = productId !== null
  const product = useProduct(productId ?? 0, open)
  const movements = useProductMovements(productId ?? 0, { page_size: 8 }, open)
  const deactivate = useDeactivateProduct()
  const reactivate = useUpdateProduct()
  const [confirming, setConfirming] = React.useState(false)

  const data = product.data

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="right" width="max-w-xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {data ? data.name : 'Product'}
              {data && !data.is_active ? <Badge variant="neutral">Inactive</Badge> : null}
              {data?.is_low_stock ? <Badge variant="warning">Low stock</Badge> : null}
            </SheetTitle>
            <SheetDescription>
              {data ? `${data.sku} · ${categoryLabel(data.category)}` : 'Loading product…'}
            </SheetDescription>
          </SheetHeader>

          <SheetBody className="space-y-5">
            {product.isError ? (
              <ErrorState error={product.error} onRetry={() => product.refetch()} />
            ) : product.isLoading || !data ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Stat label="On hand" value={`${formatQty(data.quantity_on_hand)} ${data.unit}`} />
                  <Stat label="Average cost" value={formatMoney(data.average_cost)} />
                  <Stat label="Stock value" value={formatMoney(data.stock_value)} />
                  <Stat label="Sell price" value={formatMoney(data.unit_price)} />
                  <Stat label="Cost price" value={formatMoney(data.cost_price)} />
                  <Stat label="Reorder level" value={`${formatQty(data.reorder_level)} ${data.unit}`} />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant={data.is_raw_material ? 'info' : 'outline'}>
                    {data.is_raw_material ? 'Raw material' : 'Not raw'}
                  </Badge>
                  <Badge variant={data.is_sellable ? 'success' : 'outline'}>
                    {data.is_sellable ? 'Sellable' : 'Not sellable'}
                  </Badge>
                  <Badge variant={data.is_active ? 'success' : 'neutral'}>
                    {data.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                {data.description ? (
                  <div className="text-[0.8125rem]">
                    <p className="text-muted-foreground">Description</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-foreground">{data.description}</p>
                  </div>
                ) : null}

                <div>
                  <h3 className="mb-2 text-[0.8125rem] font-medium text-foreground">
                    Recent movements
                  </h3>
                  {movements.isError ? (
                    <ErrorState
                      error={movements.error}
                      onRetry={() => movements.refetch()}
                      className="border-0 bg-transparent p-0"
                    />
                  ) : movements.isLoading ? (
                    <Skeleton className="h-24 w-full" />
                  ) : (movements.data?.items.length ?? 0) === 0 ? (
                    <p className="rounded-lg border border-border bg-muted/30 px-3 py-4 text-center text-[0.8125rem] text-muted-foreground">
                      No stock movements yet.
                    </p>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-border">
                      <table className="w-full text-[0.8125rem]">
                        <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold">Date</th>
                            <th className="px-3 py-2 text-left font-semibold">Type</th>
                            <th className="px-3 py-2 text-right font-semibold">Qty</th>
                            <th className="px-3 py-2 text-right font-semibold">Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(movements.data?.items ?? []).map((m) => (
                            <tr key={m.id} className="border-t border-border/70">
                              <td className="tnum whitespace-nowrap px-3 py-2">
                                {formatDate(m.occurred_on)}
                              </td>
                              <td className="px-3 py-2">
                                <MovementBadge type={m.movement_type} />
                              </td>
                              <td className="px-3 py-2 text-right">
                                <SignedQty value={m.quantity} />
                              </td>
                              <td className="px-3 py-2 text-right">
                                <QtyCell value={m.balance_after} className="justify-end" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </SheetBody>

          {data ? (
            <SheetFooter>
              <Button
                variant="outline"
                onClick={() => {
                  if (!data.is_active) {
                    reactivate.mutate(
                      { id: data.id, body: { is_active: true } },
                      {
                        onSuccess: () => toast.success('Product reactivated'),
                        onError: (err) =>
                          toast.error(
                            err instanceof Error ? err.message : 'Could not reactivate product',
                          ),
                      },
                    )
                    return
                  }
                  setConfirming(true)
                }}
                loading={reactivate.isPending}
              >
                <Power />
                {data.is_active ? 'Deactivate' : 'Reactivate'}
              </Button>
              <Button variant="secondary" onClick={() => onAdjust(data)}>
                <SlidersHorizontal />
                Adjust stock
              </Button>
              <Button onClick={() => onEdit(data)}>
                <Pencil />
                Edit
              </Button>
            </SheetFooter>
          ) : null}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Deactivate this product?"
        description={
          data
            ? `${data.name} will be hidden from pickers and can no longer be selected on new sales or batches. Existing history is kept and you can reactivate it later.`
            : undefined
        }
        confirmLabel="Deactivate"
        destructive
        loading={deactivate.isPending}
        onConfirm={async () => {
          if (!data) return
          try {
            await deactivate.mutateAsync(data.id)
            toast.success('Product deactivated')
            setConfirming(false)
            onClose()
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not deactivate product')
          }
        }}
      />
    </>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="tnum mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}
