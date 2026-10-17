import { Plus, Trash2 } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useCustomerOptionList, useProductOptionList } from '@/lib/api/options'
import { useCreateSale } from '@/lib/api/queries'
import type { PaymentMethod, SaleType } from '@/lib/api/types'
import { formatMoney, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'
import { cn } from '@/lib/utils'

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

interface LineItem {
  key: number
  productId: string
  quantity: string
  unitPrice: string
}

/**
 * Keyboard-first sale entry with repeatable line items. Totals are computed
 * client-side for feedback only — the backend recomputes and owns the truth.
 */
export function SaleForm({ onDone }: { onDone?: () => void }) {
  const customers = useCustomerOptionList()
  const products = useProductOptionList({ sellable_only: true })
  const createSale = useCreateSale()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: 'Sale recorded',
  })

  const [customerId, setCustomerId] = React.useState('')
  const [saleDate, setSaleDate] = React.useState(todayIso())
  const [saleType, setSaleType] = React.useState<SaleType>('cash')
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('cash')
  const [discount, setDiscount] = React.useState('')
  const [amountPaid, setAmountPaid] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  const nextKey = React.useRef(1)
  const [items, setItems] = React.useState<LineItem[]>([
    { key: 0, productId: '', quantity: '1', unitPrice: '' },
  ])

  const productItems = products.data?.items ?? []
  const productOptions = productItems.map((p) => ({
    value: String(p.id),
    label: p.name,
    hint: p.sku,
    keywords: `${p.category} ${p.unit}`,
  }))
  const customerOptions = (customers.data?.items ?? []).map((c) => ({
    value: String(c.id),
    label: c.name,
    hint: c.code,
    keywords: c.phone ?? '',
  }))

  const updateLine = (key: number, patch: Partial<LineItem>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)))

  const onProductChange = (key: number, productId: string) => {
    const product = productItems.find((p) => String(p.id) === productId)
    updateLine(key, { productId, unitPrice: product ? product.unit_price : '' })
  }

  const addLine = () =>
    setItems((prev) => [...prev, { key: nextKey.current++, productId: '', quantity: '1', unitPrice: '' }])

  const removeLine = (key: number) => setItems((prev) => prev.filter((it) => it.key !== key))

  const lineTotal = (it: LineItem) => toNumber(it.quantity) * toNumber(it.unitPrice)
  const subtotal = items.reduce((sum, it) => sum + lineTotal(it), 0)
  const total = Math.max(0, subtotal - toNumber(discount))

  const validItems = items.filter((it) => it.productId && toNumber(it.quantity) > 0)
  const itemsError = validItems.length > 0 ? undefined : 'Add at least one product with a quantity.'
  const customerError = customerId ? undefined : 'Select a customer.'
  const paidNumber = toNumber(amountPaid)
  const paidError =
    saleType === 'credit' && paidNumber > total
      ? 'Amount paid cannot exceed the invoice total.'
      : undefined

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (customerError || itemsError || paidError) return
    const ok = await submit(() =>
      createSale.mutateAsync({
        customer_id: Number(customerId),
        sale_date: saleDate,
        sale_type: saleType,
        discount: discount || undefined,
        amount_paid: saleType === 'credit' && amountPaid ? amountPaid : undefined,
        payment_method: saleType === 'cash' ? paymentMethod : undefined,
        notes: notes || null,
        items: validItems.map((it) => ({
          product_id: Number(it.productId),
          quantity: it.quantity,
          unit_price: it.unitPrice || null,
        })),
      }),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Customer"
          htmlFor="sale-customer"
          required
          error={fieldErrors.customer_id ?? (attempted ? customerError : undefined)}
        >
          <Combobox
            id="sale-customer"
            value={customerId || undefined}
            onChange={setCustomerId}
            options={customerOptions}
            placeholder={customers.isLoading ? 'Loading customers…' : 'Search customers…'}
            searchPlaceholder="Search customers…"
            emptyText="No customers match."
            invalid={attempted && Boolean(customerError)}
          />
          {!customerId ? (
            <p className="text-[0.8125rem] text-muted-foreground">
              Walk-in customers are listed too; pick one to continue.
            </p>
          ) : null}
        </Field>

        <Field label="Invoice date" htmlFor="sale-date" required>
          <Input
            id="sale-date"
            type="date"
            value={saleDate}
            onChange={(e) => setSaleDate(e.target.value)}
            required
          />
        </Field>

        <Field label="Sale type" required>
          <Segmented
            aria-label="Sale type"
            value={saleType}
            onChange={(v) => setSaleType(v)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'credit', label: 'Credit' },
            ]}
            className="w-full [&>button]:flex-1"
          />
        </Field>

        {saleType === 'cash' ? (
          <Field label="Payment method" htmlFor="sale-method">
            <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
              <SelectTrigger id="sale-method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <Field label="Amount paid now" htmlFor="sale-paid" hint="Optional — leave blank for full credit" error={fieldErrors.amount_paid ?? paidError}>
            <Input
              id="sale-paid"
              inputMode="decimal"
              autoComplete="off"
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              placeholder="0.00"
              invalid={Boolean(paidError)}
            />
          </Field>
        )}
      </div>

      {/* Line items */}
      <div className="rounded-lg border border-border">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-[0.8125rem] font-medium text-foreground">Line items</span>
          <Button type="button" variant="ghost" size="sm" onClick={addLine}>
            <Plus /> Add line
          </Button>
        </div>

        <div className="divide-y divide-border">
          {items.map((it) => (
            <div key={it.key} className="grid grid-cols-12 items-end gap-2 p-3">
              <div className="col-span-12 sm:col-span-6">
                <Combobox
                  value={it.productId || undefined}
                  onChange={(v) => onProductChange(it.key, v)}
                  options={productOptions}
                  placeholder={products.isLoading ? 'Loading products…' : 'Select a product'}
                  searchPlaceholder="Search products…"
                  emptyText="No sellable products."
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  aria-label="Quantity"
                  inputMode="decimal"
                  autoComplete="off"
                  value={it.quantity}
                  onChange={(e) => updateLine(it.key, { quantity: e.target.value })}
                  placeholder="Qty"
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  aria-label="Unit price"
                  inputMode="decimal"
                  autoComplete="off"
                  value={it.unitPrice}
                  onChange={(e) => updateLine(it.key, { unitPrice: e.target.value })}
                  placeholder="Price"
                />
              </div>
              <div className="col-span-3 sm:col-span-1">
                <span className="tnum block pb-2 text-right text-[0.8125rem] font-medium">
                  {formatMoney(lineTotal(it))}
                </span>
              </div>
              <div className="col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove line"
                  title="Remove line"
                  disabled={items.length === 1}
                  onClick={() => removeLine(it.key)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {attempted && itemsError ? (
        <p className="text-[0.8125rem] text-destructive">{fieldErrors.items ?? itemsError}</p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Discount" htmlFor="sale-discount" error={fieldErrors.discount}>
          <Input
            id="sale-discount"
            inputMode="decimal"
            autoComplete="off"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            placeholder="0.00"
          />
        </Field>
        <Field label="Notes" htmlFor="sale-notes">
          <Textarea
            id="sale-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks"
            rows={1}
          />
        </Field>
      </div>

      <div className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
          <span>Subtotal</span>
          <span className="tnum">{formatMoney(subtotal)}</span>
        </div>
        {toNumber(discount) > 0 ? (
          <div className="flex items-center justify-between text-[0.8125rem] text-muted-foreground">
            <span>Discount</span>
            <span className="tnum">− {formatMoney(toNumber(discount))}</span>
          </div>
        ) : null}
        <div className="flex items-center justify-between border-t border-border pt-1">
          <span className="text-[0.8125rem] font-medium text-foreground">Invoice total</span>
          <span className="tnum text-sm font-semibold text-foreground">{formatMoney(total)}</span>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      ) : null}

      <div className={cn('flex justify-end gap-2')}>
        {onDone ? (
          <Button type="button" variant="ghost" onClick={onDone} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={submitting}>
          Create invoice
        </Button>
      </div>
    </form>
  )
}
