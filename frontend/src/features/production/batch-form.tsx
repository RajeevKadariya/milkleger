import { Plus, Trash2 } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useProductOptionList } from '@/lib/api/options'
import { useCreateBatch } from '@/lib/api/queries'
import type { Product, ProductionBatchCreateInput } from '@/lib/api/types'
import { formatMoney, formatQty, percent, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

interface InputLine {
  key: number
  productId: string
  quantity: string
  unitCost: string
}

/**
 * Keyboard-first production batch entry: raw materials in, one finished good out.
 * Totals are computed client-side for feedback only — the backend re-prices every
 * input at the actual average cost when the batch is completed.
 */
export function BatchForm({ onDone }: { onDone?: () => void }) {
  const products = useProductOptionList()
  const createBatch = useCreateBatch()
  const { submitting, error, fieldErrors, submit } = useFormSubmit()

  const [productionDate, setProductionDate] = React.useState(todayIso())
  const [outputProductId, setOutputProductId] = React.useState('')
  const [outputQuantity, setOutputQuantity] = React.useState('')
  const [wasteQuantity, setWasteQuantity] = React.useState('')
  const [overheadCost, setOverheadCost] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  const nextKey = React.useRef(1)
  const [inputs, setInputs] = React.useState<InputLine[]>([
    { key: 0, productId: '', quantity: '', unitCost: '' },
  ])

  const allProducts = products.data?.items ?? []

  const toOption = (p: Product) => ({
    value: String(p.id),
    label: p.name,
    hint: `${p.is_raw_material ? 'Raw material' : 'Finished'} · stock ${formatQty(p.quantity_on_hand)}`,
    keywords: `${p.sku} ${p.category} ${p.unit}`,
  })

  // Finished goods first for the output picker; raw materials first for inputs.
  const outputOptions = React.useMemo(
    () =>
      [...allProducts]
        .sort((a, b) => Number(a.is_raw_material) - Number(b.is_raw_material))
        .map(toOption),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allProducts],
  )

  const inputOptions = React.useMemo(
    () =>
      [...allProducts]
        .sort((a, b) => Number(b.is_raw_material) - Number(a.is_raw_material))
        .filter((p) => String(p.id) !== outputProductId)
        .map(toOption),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allProducts, outputProductId],
  )

  const updateLine = (key: number, patch: Partial<InputLine>) =>
    setInputs((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)))

  const onProductChange = (key: number, productId: string) => {
    const product = allProducts.find((p) => String(p.id) === productId)
    const average = product && toNumber(product.average_cost) > 0 ? product.average_cost : ''
    updateLine(key, { productId, unitCost: average })
  }

  const addLine = () =>
    setInputs((prev) => [
      ...prev,
      { key: nextKey.current++, productId: '', quantity: '', unitCost: '' },
    ])

  const removeLine = (key: number) => setInputs((prev) => prev.filter((it) => it.key !== key))

  const validInputs = inputs.filter((it) => it.productId && toNumber(it.quantity) > 0)

  const seen = new Set<string>()
  const hasDuplicate = validInputs.some((it) => {
    if (seen.has(it.productId)) return true
    seen.add(it.productId)
    return false
  })
  const outputIsInput = validInputs.some((it) => it.productId === outputProductId)

  const outputProductError = outputProductId ? undefined : 'Select the product being produced.'
  const outputQtyError =
    toNumber(outputQuantity) > 0 ? undefined : 'Enter an output quantity greater than zero.'
  const inputsError =
    validInputs.length === 0
      ? 'Add at least one input with a quantity.'
      : hasDuplicate
        ? 'Each input product may appear only once.'
        : outputIsInput
          ? 'The output product cannot also be an input.'
          : undefined

  const inputCost = inputs.reduce((sum, it) => sum + toNumber(it.quantity) * toNumber(it.unitCost), 0)
  const totalCost = inputCost + toNumber(overheadCost)
  const outputQtyNumber = toNumber(outputQuantity)
  const unitCostEstimate = outputQtyNumber > 0 ? totalCost / outputQtyNumber : 0
  const totalInputQty = inputs.reduce((sum, it) => sum + toNumber(it.quantity), 0)
  const yieldPct = totalInputQty > 0 ? (outputQtyNumber / totalInputQty) * 100 : 0

  const submitBatch = async (complete: boolean) => {
    setAttempted(true)
    if (outputProductError || outputQtyError || inputsError) return
    const body: ProductionBatchCreateInput = {
      production_date: productionDate,
      output_product_id: Number(outputProductId),
      output_quantity: outputQuantity,
      waste_quantity: wasteQuantity || undefined,
      overhead_cost: overheadCost || undefined,
      notes: notes || null,
      inputs: validInputs.map((it) => ({
        product_id: Number(it.productId),
        quantity: it.quantity,
        unit_cost: it.unitCost || null,
      })),
    }
    const ok = await submit(() => createBatch.mutateAsync({ body, complete }))
    if (ok) {
      toast.success(complete ? 'Batch completed' : 'Draft batch saved')
      onDone?.()
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submitBatch(true)
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Output product"
          htmlFor="batch-output"
          required
          error={fieldErrors.output_product_id ?? (attempted ? outputProductError : undefined)}
        >
          <Combobox
            id="batch-output"
            value={outputProductId || undefined}
            onChange={setOutputProductId}
            options={outputOptions}
            placeholder={products.isLoading ? 'Loading products…' : 'Select product produced'}
            searchPlaceholder="Search products…"
            emptyText="No active products."
            invalid={attempted && Boolean(outputProductError)}
          />
        </Field>

        <Field label="Production date" htmlFor="batch-date" required>
          <Input
            id="batch-date"
            type="date"
            value={productionDate}
            onChange={(e) => setProductionDate(e.target.value)}
            required
          />
        </Field>

        <Field
          label="Output quantity"
          htmlFor="batch-output-qty"
          required
          error={fieldErrors.output_quantity ?? (attempted ? outputQtyError : undefined)}
        >
          <Input
            id="batch-output-qty"
            inputMode="decimal"
            autoComplete="off"
            value={outputQuantity}
            onChange={(e) => setOutputQuantity(e.target.value)}
            placeholder="0.000"
            invalid={attempted && Boolean(outputQtyError)}
          />
        </Field>

        <Field label="Waste / loss" htmlFor="batch-waste" hint="Optional. Recorded against the batch.">
          <Input
            id="batch-waste"
            inputMode="decimal"
            autoComplete="off"
            value={wasteQuantity}
            onChange={(e) => setWasteQuantity(e.target.value)}
            placeholder="0.000"
          />
        </Field>
      </div>

      {/* Inputs */}
      <div className="rounded-lg border border-border">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-[0.8125rem] font-medium text-foreground">Inputs consumed</span>
          <Button type="button" variant="ghost" size="sm" onClick={addLine}>
            <Plus /> Add input
          </Button>
        </div>

        <div className="divide-y divide-border">
          {inputs.map((it) => (
            <div key={it.key} className="grid grid-cols-12 items-end gap-2 p-3">
              <div className="col-span-12 sm:col-span-6">
                <Combobox
                  value={it.productId || undefined}
                  onChange={(v) => onProductChange(it.key, v)}
                  options={inputOptions}
                  placeholder={products.isLoading ? 'Loading products…' : 'Select input product'}
                  searchPlaceholder="Search products…"
                  emptyText="No other active products."
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  aria-label="Input quantity"
                  inputMode="decimal"
                  autoComplete="off"
                  value={it.quantity}
                  onChange={(e) => updateLine(it.key, { quantity: e.target.value })}
                  placeholder="Qty"
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  aria-label="Input unit cost"
                  inputMode="decimal"
                  autoComplete="off"
                  value={it.unitCost}
                  onChange={(e) => updateLine(it.key, { unitCost: e.target.value })}
                  placeholder="Unit cost"
                />
              </div>
              <div className="col-span-3 sm:col-span-1">
                <span className="tnum block pb-2 text-right text-[0.8125rem] font-medium">
                  {formatMoney(toNumber(it.quantity) * toNumber(it.unitCost))}
                </span>
              </div>
              <div className="col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove input"
                  title="Remove input"
                  disabled={inputs.length === 1}
                  onClick={() => removeLine(it.key)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {attempted && inputsError ? (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {fieldErrors.inputs ?? inputsError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Overhead cost" htmlFor="batch-overhead" hint="Optional. Labour, energy, packaging.">
          <Input
            id="batch-overhead"
            inputMode="decimal"
            autoComplete="off"
            value={overheadCost}
            onChange={(e) => setOverheadCost(e.target.value)}
            placeholder="0.00"
          />
        </Field>
        <Field label="Notes" htmlFor="batch-notes">
          <Textarea
            id="batch-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks"
            rows={1}
          />
        </Field>
      </div>

      <div className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
          <span>Inputs cost (estimate)</span>
          <span className="tnum">{formatMoney(inputCost)}</span>
        </div>
        {toNumber(overheadCost) > 0 ? (
          <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
            <span>Overhead</span>
            <span className="tnum">+ {formatMoney(toNumber(overheadCost))}</span>
          </div>
        ) : null}
        <div className="flex items-center justify-between border-t border-border pt-1">
          <span className="text-[0.8125rem] font-medium text-foreground">Total cost (estimate)</span>
          <span className="tnum text-sm font-semibold text-foreground">{formatMoney(totalCost)}</span>
        </div>
        <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
          <span>Output unit cost</span>
          <span className="tnum">{formatMoney(unitCostEstimate)}</span>
        </div>
        <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
          <span>Yield</span>
          <span className="tnum">{percent(yieldPct, 1)}</span>
        </div>
        <p className="pt-1 text-2xs text-muted-foreground">
          Estimates only — saving a completed batch re-prices inputs at the actual average cost and
          posts inventory movements.
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {onDone ? (
          <Button type="button" variant="ghost" onClick={onDone} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          loading={submitting}
          onClick={() => void submitBatch(false)}
        >
          Save as draft
        </Button>
        <Button type="submit" loading={submitting}>
          Create &amp; complete
        </Button>
      </div>
    </form>
  )
}
