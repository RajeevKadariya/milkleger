import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { useProductOptionList } from '@/lib/api/options'
import { useAdjustStock } from '@/lib/api/queries'
import type { MovementType, StockAdjustmentInput } from '@/lib/api/types'
import { formatQty, normalizeDecimalInput, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

/**
 * Movement types the API accepts on `POST /products/{id}/adjust`.
 * Mirrors `ALLOWED_ADJUSTMENT_TYPES` in the backend.
 */
const ADJUSTMENT_TYPES: { value: MovementType; label: string }[] = [
  { value: 'adjustment', label: 'Adjustment (count variance)' },
  { value: 'purchase', label: 'Purchase (received)' },
  { value: 'spoilage', label: 'Spoilage / loss' },
  { value: 'opening', label: 'Opening balance' },
]

/** Types that may legitimately carry a negative delta. */
const REDUCING_TYPES: MovementType[] = ['adjustment', 'spoilage']

/**
 * Manual stock adjustment. Records one inventory movement and lets the user
 * overrule the unit cost (otherwise the current average cost is used).
 */
export function StockAdjustmentForm({
  onDone,
  productId,
}: {
  onDone?: () => void
  productId?: number | null
}) {
  const products = useProductOptionList()
  const adjust = useAdjustStock()
  const { submitting, error, fieldErrors, submit } = useFormSubmit()

  const [selectedProduct, setSelectedProduct] = React.useState(productId ? String(productId) : '')
  const [movementType, setMovementType] = React.useState<MovementType>('adjustment')
  const [quantityDelta, setQuantityDelta] = React.useState('')
  const [unitCost, setUnitCost] = React.useState('')
  const [occurredOn, setOccurredOn] = React.useState(todayIso())
  const [reason, setReason] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  const items = products.data?.items ?? []
  const options = items.map((p) => ({
    value: String(p.id),
    label: p.name,
    hint: `${p.sku} · on hand ${formatQty(p.quantity_on_hand)} ${p.unit}`,
    keywords: `${p.sku} ${p.category}`,
  }))

  const current = items.find((p) => String(p.id) === selectedProduct)
  const raw = normalizeDecimalInput(quantityDelta)
  const parsed = Number(raw)
  const deltaInvalid = raw === '' || Number.isNaN(parsed)
  const delta = deltaInvalid ? 0 : parsed

  const productError = selectedProduct ? undefined : 'Select the product to adjust.'
  const deltaError = deltaInvalid
    ? 'Enter the quantity change.'
    : delta === 0
      ? 'The change cannot be zero.'
      : delta < 0 && !REDUCING_TYPES.includes(movementType)
        ? 'Use Spoilage or Adjustment to reduce stock.'
        : undefined
  const reasonError =
    reason.trim().length >= 3 ? undefined : 'Give a short reason (minimum 3 characters).'

  const projected = current ? toNumber(current.quantity_on_hand) + delta : null

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (productError || deltaError || reasonError) return
    const body: StockAdjustmentInput = {
      quantity_delta: raw,
      movement_type: movementType,
      unit_cost: unitCost ? normalizeDecimalInput(unitCost) : null,
      occurred_on: occurredOn || null,
      reason: reason.trim(),
    }
    const ok = await submit(() => adjust.mutateAsync({ id: Number(selectedProduct), body }))
    if (ok) {
      toast.success('Stock adjusted')
      onDone?.()
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field
        label="Product"
        htmlFor="adjust-product"
        required
        error={fieldErrors.product_id ?? (attempted ? productError : undefined)}
        hint={
          current
            ? `On hand ${formatQty(current.quantity_on_hand)} ${current.unit} · average cost ${toNumber(current.average_cost).toFixed(2)}`
            : undefined
        }
      >
        <Combobox
          id="adjust-product"
          value={selectedProduct || undefined}
          onChange={setSelectedProduct}
          options={options}
          placeholder={products.isLoading ? 'Loading products…' : 'Select product'}
          searchPlaceholder="Search product or SKU…"
          emptyText="No active products."
          invalid={attempted && Boolean(productError)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Movement type" htmlFor="adjust-type" required>
          <Select
            value={movementType}
            onValueChange={(v) => setMovementType(v as MovementType)}
          >
            <SelectTrigger id="adjust-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ADJUSTMENT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="Quantity change"
          htmlFor="adjust-delta"
          required
          error={fieldErrors.quantity_delta ?? (attempted ? deltaError : undefined)}
          hint="Negative reduces stock, e.g. -2.5"
        >
          <Input
            id="adjust-delta"
            inputMode="decimal"
            autoComplete="off"
            value={quantityDelta}
            onChange={(e) => setQuantityDelta(e.target.value)}
            placeholder="0.000"
            invalid={attempted && Boolean(deltaError)}
          />
        </Field>

        <Field label="Unit cost" htmlFor="adjust-cost" hint="Optional. Defaults to average cost.">
          <Input
            id="adjust-cost"
            inputMode="decimal"
            autoComplete="off"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            placeholder={current ? toNumber(current.average_cost).toFixed(2) : '0.00'}
          />
        </Field>

        <Field label="Occurred on" htmlFor="adjust-date">
          <Input
            id="adjust-date"
            type="date"
            value={occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
          />
        </Field>
      </div>

      <Field
        label="Reason"
        htmlFor="adjust-reason"
        required
        error={fieldErrors.reason ?? (attempted ? reasonError : undefined)}
        hint="Recorded on the movement and the audit trail."
      >
        <Textarea
          id="adjust-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Physical count variance, 2 L lost to spoilage"
          rows={2}
          invalid={attempted && Boolean(reasonError)}
        />
      </Field>

      {current && !deltaInvalid ? (
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-[0.8125rem]">
          <span className="text-muted-foreground">Balance after</span>
          <span className="tnum font-medium text-foreground">
            {formatQty(projected)} {current.unit}
          </span>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        {onDone ? (
          <Button type="button" variant="ghost" onClick={onDone} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={submitting}>
          Record adjustment
        </Button>
      </div>
    </form>
  )
}
