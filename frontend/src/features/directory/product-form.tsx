import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { CATEGORY_OPTIONS, UNIT_OPTIONS } from '@/features/directory/constants'
import { useCreateProduct, useUpdateProduct } from '@/lib/api/queries'
import type { Product, ProductCategory, Unit } from '@/lib/api/types'
import { normalizeDecimalInput } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

/** Validate an optional non-negative decimal, returning a message when bad. */
function decimalError(raw: string, label: string): string | undefined {
  const clean = normalizeDecimalInput(raw)
  if (clean === '') return undefined
  const n = Number(clean)
  if (Number.isNaN(n)) return `Enter a valid ${label}.`
  if (n < 0) return `${label} cannot be negative.`
  return undefined
}

/**
 * Create / edit a product. `sku` and `opening_stock` are create-only (the API's
 * PATCH payload does not accept them); everything else is shared.
 */
export function ProductForm({
  product,
  onDone,
}: {
  product?: Product | null
  onDone?: () => void
}) {
  const isEdit = Boolean(product)
  const create = useCreateProduct()
  const update = useUpdateProduct()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: isEdit ? 'Product updated' : 'Product created',
  })

  const [name, setName] = React.useState(product?.name ?? '')
  const [sku, setSku] = React.useState(product?.sku ?? '')
  const [category, setCategory] = React.useState<ProductCategory>(product?.category ?? 'other')
  const [unit, setUnit] = React.useState<Unit>(product?.unit ?? 'liter')
  const [unitPrice, setUnitPrice] = React.useState(product?.unit_price ?? '')
  const [costPrice, setCostPrice] = React.useState(product?.cost_price ?? '')
  const [reorderLevel, setReorderLevel] = React.useState(product?.reorder_level ?? '')
  const [openingStock, setOpeningStock] = React.useState('')
  const [isRawMaterial, setIsRawMaterial] = React.useState(product?.is_raw_material ?? false)
  const [isSellable, setIsSellable] = React.useState(product?.is_sellable ?? true)
  const [isActive, setIsActive] = React.useState(product?.is_active ?? true)
  const [description, setDescription] = React.useState(product?.description ?? '')
  const [attempted, setAttempted] = React.useState(false)

  const nameError = name.trim().length >= 2 ? undefined : 'Enter a name (minimum 2 characters).'
  const unitPriceError = decimalError(unitPrice, 'unit price')
  const costPriceError = decimalError(costPrice, 'cost price')
  const reorderError = decimalError(reorderLevel, 'reorder level')
  const openingError = decimalError(openingStock, 'opening stock')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (nameError || unitPriceError || costPriceError || reorderError || openingError) return

    const cleanUnitPrice = normalizeDecimalInput(unitPrice)
    const cleanCostPrice = normalizeDecimalInput(costPrice)
    const cleanReorder = normalizeDecimalInput(reorderLevel)
    const cleanOpening = normalizeDecimalInput(openingStock)

    const ok = await submit(async () => {
      if (product) {
        await update.mutateAsync({
          id: product.id,
          body: {
            name: name.trim(),
            category,
            unit,
            unit_price: cleanUnitPrice || '0',
            cost_price: cleanCostPrice || '0',
            reorder_level: cleanReorder || '0',
            is_raw_material: isRawMaterial,
            is_sellable: isSellable,
            is_active: isActive,
            description: description.trim() || null,
          },
        })
      } else {
        await create.mutateAsync({
          name: name.trim(),
          ...(sku.trim() ? { sku: sku.trim().toUpperCase() } : {}),
          category,
          unit,
          unit_price: cleanUnitPrice || '0',
          cost_price: cleanCostPrice || '0',
          reorder_level: cleanReorder || '0',
          opening_stock: cleanOpening || '0',
          is_raw_material: isRawMaterial,
          is_sellable: isSellable,
          is_active: isActive,
          description: description.trim() || null,
        })
      }
    })
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          htmlFor="product-name"
          required
          error={fieldErrors.name ?? (attempted ? nameError : undefined)}
          className="sm:col-span-2"
        >
          <Input
            id="product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            placeholder="e.g. Full Cream Milk"
            invalid={attempted && Boolean(nameError)}
          />
        </Field>

        <Field
          label="SKU"
          htmlFor="product-sku"
          error={fieldErrors.sku}
          hint={isEdit ? 'Cannot be changed after creation' : 'Auto-generated when left blank'}
        >
          <Input
            id="product-sku"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            autoComplete="off"
            disabled={isEdit}
            placeholder="e.g. FCM-1L"
          />
        </Field>

        <Field label="Category" htmlFor="product-category">
          <Select value={category} onValueChange={(v) => setCategory(v as ProductCategory)}>
            <SelectTrigger id="product-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORY_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Unit" htmlFor="product-unit">
          <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
            <SelectTrigger id="product-unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {UNIT_OPTIONS.map((u) => (
                <SelectItem key={u.value} value={u.value}>
                  {u.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label="Sell price"
          htmlFor="product-price"
          error={fieldErrors.unit_price ?? (attempted ? unitPriceError : undefined)}
          hint="Price per unit when invoiced"
        >
          <Input
            id="product-price"
            inputMode="decimal"
            autoComplete="off"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(unitPriceError)}
          />
        </Field>

        <Field
          label="Cost price"
          htmlFor="product-cost"
          error={fieldErrors.cost_price ?? (attempted ? costPriceError : undefined)}
          hint="Standard cost; actual average cost is tracked per movement"
        >
          <Input
            id="product-cost"
            inputMode="decimal"
            autoComplete="off"
            value={costPrice}
            onChange={(e) => setCostPrice(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(costPriceError)}
          />
        </Field>

        <Field
          label="Reorder level"
          htmlFor="product-reorder"
          error={fieldErrors.reorder_level ?? (attempted ? reorderError : undefined)}
          hint="0 disables the low-stock warning"
        >
          <Input
            id="product-reorder"
            inputMode="decimal"
            autoComplete="off"
            value={reorderLevel}
            onChange={(e) => setReorderLevel(e.target.value)}
            placeholder="0.000"
            invalid={attempted && Boolean(reorderError)}
          />
        </Field>

        {!isEdit ? (
          <Field
            label="Opening stock"
            htmlFor="product-opening"
            error={fieldErrors.opening_stock ?? (attempted ? openingError : undefined)}
            hint="Optional — records an opening movement"
          >
            <Input
              id="product-opening"
              inputMode="decimal"
              autoComplete="off"
              value={openingStock}
              onChange={(e) => setOpeningStock(e.target.value)}
              placeholder="0.000"
              invalid={attempted && Boolean(openingError)}
            />
          </Field>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ToggleRow
          id="product-raw"
          label="Raw material"
          hint="Consumed by production batches"
          checked={isRawMaterial}
          onCheckedChange={setIsRawMaterial}
        />
        <ToggleRow
          id="product-sellable"
          label="Sellable"
          hint="Available to add to sales invoices"
          checked={isSellable}
          onCheckedChange={setIsSellable}
        />
        {isEdit ? (
          <ToggleRow
            id="product-active"
            label="Active"
            hint="Inactive products are hidden from pickers"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        ) : null}
      </div>

      <Field label="Description" htmlFor="product-description">
        <Textarea
          id="product-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional notes"
          rows={2}
        />
      </Field>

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
          {isEdit ? 'Save changes' : 'Create product'}
        </Button>
      </div>
    </form>
  )
}

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  hint?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[0.8125rem] font-medium text-foreground">
          {label}
        </label>
        {hint ? <p className="text-2xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
