import * as React from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatMoney, normalizeDecimalInput } from '@/lib/format'

import {
  unitLabel,
  type DeliveryExtra,
  type ExtraCustomer,
  type ExtraProduct,
} from './delivery-utils'

/**
 * Add a one-off product to today's register. It is deliberately *not* a
 * profile change: the customer's saved usual order stays untouched unless they
 * later use "Set as usual" on a standing line.
 */
export function AddProductDialog({
  open,
  onOpenChange,
  customers,
  products,
  existing,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customers: ExtraCustomer[]
  products: ExtraProduct[]
  /** Customer/product pairs already in the register (including extras). */
  existing: Array<{ customer_id: number; product_id: number }>
  onAdd: (extra: DeliveryExtra) => void
}) {
  const [customerId, setCustomerId] = React.useState('')
  const [productId, setProductId] = React.useState('')
  const [quantity, setQuantity] = React.useState('1')
  const [attempted, setAttempted] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setCustomerId('')
    setProductId('')
    setQuantity('1')
    setAttempted(false)
  }, [open])

  const usedFor = (id: number) =>
    new Set(
      existing.filter((line) => line.customer_id === id).map((line) => line.product_id),
    )

  const customer = customers.find((c) => c.id === Number(customerId))
  const used = customer ? usedFor(customer.id) : new Set<number>()
  const available = customer ? products.filter((p) => !used.has(p.id)) : products
  const product = products.find((p) => p.id === Number(productId))
  const value = Number(normalizeDecimalInput(quantity))
  const quantityValid = Number.isFinite(value) && value > 0 && value <= 100000
  const canAdd = Boolean(customer && product && quantityValid)

  const chooseCustomer = (id: string) => {
    setCustomerId(id)
    const selected = customers.find((c) => c.id === Number(id))
    const taken = selected ? usedFor(selected.id) : new Set<number>()
    const first = products.find((p) => !taken.has(p.id))
    setProductId(first ? String(first.id) : '')
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    setAttempted(true)
    if (!canAdd || !customer || !product) return
    onAdd({
      customer_id: customer.id,
      product_id: product.id,
      quantity: normalizeDecimalInput(quantity),
      notes: '',
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Add a product to the register</DialogTitle>
          <DialogDescription>
            Add a one-off product such as curd or paneer for this delivery. The customer&apos;s
            saved usual order is not changed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <Field
            label="Customer"
            htmlFor="extra-customer"
            required
            error={attempted && !customer ? 'Choose a customer.' : undefined}
          >
            <Select value={customerId} onValueChange={chooseCustomer}>
              <SelectTrigger id="extra-customer" aria-label="Customer for the extra product">
                <SelectValue placeholder="Choose customer" />
              </SelectTrigger>
              <SelectContent>
                {customers.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name} ({row.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label="Product"
            htmlFor="extra-product"
            required
            error={
              customer && available.length === 0
                ? `Every sellable product is already in ${customer.name}'s register.`
                : attempted && customer && !product
                  ? 'Choose a product.'
                  : undefined
            }
          >
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger
                id="extra-product"
                aria-label="Extra product"
                disabled={!customer || available.length === 0}
              >
                <SelectValue placeholder={customer ? 'Choose product' : 'Choose a customer first'} />
              </SelectTrigger>
              <SelectContent>
                {available.map((row) => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.name} — {formatMoney(row.unit_price)}/{unitLabel(row.unit)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label={`Quantity${product ? ` (${unitLabel(product.unit)})` : ''}`}
            htmlFor="extra-quantity"
            required
            error={
              attempted && !quantityValid ? 'Enter a quantity greater than 0.' : undefined
            }
          >
            <Input
              id="extra-quantity"
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </Field>

          {product ? (
            <p className="text-2xs text-muted-foreground">
              {product.name} at {formatMoney(product.unit_price)} per {unitLabel(product.unit)}.
              This is a one-off line; use “Set as usual” later if it becomes regular.
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canAdd}>
              Add to register
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
