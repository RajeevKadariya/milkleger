import { Plus, UserPlus } from 'lucide-react'
import * as React from 'react'

import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { ErrorState } from '@/components/feedback/error-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SkeletonRows } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import {
  useCreateDeliveryProfile,
  useCustomers,
  useDeactivateDeliveryProfile,
  useDeliveryProfiles,
  useProducts,
  useUpdateDeliveryProfile,
} from '@/lib/api/queries'
import type { DeliveryProfile, Shift } from '@/lib/api/types'
import { formatMoney, formatQty, normalizeDecimalInput } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

import { unitLabel } from './delivery-utils'

const SHIFT_LABEL: Record<Shift, string> = { morning: 'Morning', evening: 'Evening' }

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

/**
 * Manage who receives a standing delivery, and their saved (usual) quantity.
 * This is deliberately separate from the daily register: changing a default
 * here never touches a register that was already confirmed.
 */
export function RegularCustomersDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const profiles = useDeliveryProfiles(true)
  const customers = useCustomers({ page: 1, page_size: 200, is_active: true, is_walk_in: false })
  const products = useProducts({
    page: 1,
    page_size: 200,
    is_active: true,
    sellable_only: true,
  })
  const create = useCreateDeliveryProfile()
  const { submitting, error, submit } = useFormSubmit({
    successMessage: 'Customer added to daily deliveries',
  })

  const [customerId, setCustomerId] = React.useState('')
  const [productId, setProductId] = React.useState('')
  const [shift, setShift] = React.useState<Shift>('morning')
  const [quantity, setQuantity] = React.useState('1')
  const [attempted, setAttempted] = React.useState(false)

  // Pick a sensible product as soon as the catalogue arrives.
  React.useEffect(() => {
    if (!productId && products.data?.items.length) {
      const milk =
        products.data.items.find((p) => /milk/i.test(`${p.name} ${p.sku}`)) ??
        products.data.items[0]
      setProductId(String(milk.id))
    }
  }, [productId, products.data])

  const availableProducts = React.useMemo(() => {
    const all = products.data?.items ?? []
    if (!customerId) return all
    const used = new Set(
      (profiles.data ?? [])
        .filter(
          (profile) =>
            profile.customer_id === Number(customerId) &&
            profile.shift === shift &&
            profile.is_active,
        )
        .map((profile) => profile.product_id),
    )
    return all.filter((product) => !used.has(product.id))
  }, [products.data, profiles.data, customerId, shift])

  // Selecting a customer or shift can make the current product a duplicate.
  React.useEffect(() => {
    if (!customerId) return
    if (productId && availableProducts.some((p) => String(p.id) === productId)) return
    setProductId(availableProducts[0] ? String(availableProducts[0].id) : '')
  }, [customerId, productId, availableProducts])

  React.useEffect(() => {
    if (open) {
      setCustomerId('')
      setQuantity('1')
      setAttempted(false)
    }
  }, [open])

  const value = Number(normalizeDecimalInput(quantity))
  const quantityValid = Number.isFinite(value) && value > 0

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault()
    setAttempted(true)
    if (!customerId || !productId || !quantityValid || availableProducts.length === 0) return
    const ok = await submit(() =>
      create.mutateAsync({
        customer_id: Number(customerId),
        shift,
        product_id: Number(productId),
        default_quantity: normalizeDecimalInput(quantity),
      }),
    )
    if (ok) {
      setCustomerId('')
      setQuantity('1')
      setAttempted(false)
    }
  }

  const rows = [...(profiles.data ?? [])].sort(
    (a, b) =>
      a.customer_name.localeCompare(b.customer_name) ||
      a.shift.localeCompare(b.shift) ||
      a.product_name.localeCompare(b.product_name),
  )
  const activeProfiles = rows.filter((row) => row.is_active)
  const activeCount = activeProfiles.length
  const activeCustomers = new Set(activeProfiles.map((row) => row.customer_id)).size

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl" className="max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Regular delivery customers</DialogTitle>
          <DialogDescription>
            These saved quantities pre-fill every new register. {activeCustomers} active customer
            {activeCustomers === 1 ? '' : 's'} · {activeCount} standing product
            {activeCount === 1 ? '' : 's'}. A customer can receive several products on the same
            shift.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleAdd}
          className="mt-5 rounded-lg border border-border bg-muted/20 p-3"
        >
          <p className="mb-3 flex items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
            <UserPlus className="h-4 w-4" />
            Add a standing product
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <Field
              label="Customer"
              htmlFor="profile-customer"
              required
              className="sm:col-span-2 lg:col-span-4"
              error={attempted && !customerId ? 'Choose a customer.' : undefined}
            >
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger id="profile-customer" aria-label="Customer">
                  <SelectValue placeholder="Choose customer" />
                </SelectTrigger>
                <SelectContent>
                  {(customers.data?.items ?? []).map((customer) => (
                    <SelectItem key={customer.id} value={String(customer.id)}>
                      {customer.name} ({customer.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Shift" htmlFor="profile-shift" required className="lg:col-span-2">
              <Segmented
                aria-label="Shift"
                value={shift}
                onChange={setShift}
                options={[
                  { value: 'morning', label: 'Morning' },
                  { value: 'evening', label: 'Evening' },
                ]}
              />
            </Field>

            <Field
              label="Product"
              htmlFor="profile-product"
              required
              className="sm:col-span-2 lg:col-span-3"
              error={
                attempted && !productId
                  ? 'Choose a product.'
                  : customerId && availableProducts.length === 0
                    ? 'Every sellable product is already set up for this customer.'
                    : undefined
              }
              hint="A customer can have several products in one shift."
            >
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger
                  id="profile-product"
                  aria-label="Product"
                  disabled={Boolean(customerId) && availableProducts.length === 0}
                >
                  <SelectValue placeholder="Choose product" />
                </SelectTrigger>
                <SelectContent>
                  {availableProducts.map((product) => (
                    <SelectItem key={product.id} value={String(product.id)}>
                      {product.name} — {formatMoney(product.unit_price)}/
                      {unitLabel(product.unit)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field
              label="Usual qty"
              htmlFor="profile-quantity"
              required
              className="sm:col-span-2 lg:col-span-3"
              error={attempted && !quantityValid ? 'Enter a quantity greater than 0.' : undefined}
            >
              <div className="flex items-center gap-2">
                <Input
                  id="profile-quantity"
                  inputMode="decimal"
                  value={quantity}
                  invalid={attempted && !quantityValid}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-24"
                />
                <Button
                  type="submit"
                  size="sm"
                  loading={submitting}
                  disabled={
                    customers.isLoading ||
                    products.isLoading ||
                    (Boolean(customerId) && availableProducts.length === 0)
                  }
                >
                  <Plus />
                  Add
                </Button>
              </div>
            </Field>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-[0.8125rem] text-destructive">
              {error}
            </p>
          ) : null}
        </form>

        <div className="mt-5">
          {profiles.isError ? (
            <ErrorState
              error={profiles.error}
              onRetry={() => profiles.refetch()}
              className="border-0 bg-transparent"
            />
          ) : profiles.isLoading ? (
            <SkeletonRows rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="No regular customers yet"
              description="Add the customers who receive a standing daily delivery. Their usual quantity will pre-fill the register."
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((profile) => (
                <ProfileRow key={profile.id} profile={profile} />
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ProfileRow({ profile }: { profile: DeliveryProfile }) {
  const update = useUpdateDeliveryProfile()
  const deactivate = useDeactivateDeliveryProfile()
  const [quantity, setQuantity] = React.useState(formatQty(profile.default_quantity))
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setQuantity(formatQty(profile.default_quantity))
  }, [profile.default_quantity])

  const value = Number(normalizeDecimalInput(quantity))
  const invalid = !Number.isFinite(value) || value <= 0
  const dirty = normalizeDecimalInput(quantity) !== formatQty(profile.default_quantity)

  const save = async () => {
    if (invalid) return
    setError(null)
    try {
      await update.mutateAsync({
        id: profile.id,
        body: { default_quantity: normalizeDecimalInput(quantity) },
      })
      toast.success(`${profile.customer_name}'s usual ${profile.product_name} quantity updated`)
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const restore = async () => {
    setError(null)
    try {
      await update.mutateAsync({ id: profile.id, body: { is_active: true } })
      toast.success(
        `${profile.customer_name}'s ${profile.product_name} restored to daily deliveries`,
      )
    } catch (err) {
      setError(messageOf(err))
    }
  }

  const remove = async () => {
    setError(null)
    try {
      await deactivate.mutateAsync(profile.id)
      toast.success(
        `${profile.customer_name}'s ${profile.product_name} removed from daily deliveries`,
      )
      setConfirmOpen(false)
    } catch (err) {
      setError(messageOf(err))
    }
  }

  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-[0.8125rem] font-medium text-foreground">
            {profile.customer_name}
          </p>
          <Badge variant="outline">{profile.customer_code}</Badge>
          <Badge variant={profile.shift === 'morning' ? 'info' : 'neutral'}>
            {SHIFT_LABEL[profile.shift]}
          </Badge>
          {!profile.is_active ? <Badge variant="warning">Paused</Badge> : null}
        </div>
        <p className="mt-0.5 text-2xs text-muted-foreground">
          {profile.product_name} · {formatMoney(profile.unit_price)}/
          {unitLabel(profile.product_unit)}
        </p>
        {error ? (
          <p role="alert" className="mt-1 text-2xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Input
          aria-label={`Usual quantity for ${profile.customer_name} — ${profile.product_name}`}
          inputMode="decimal"
          value={quantity}
          disabled={!profile.is_active}
          invalid={dirty && invalid}
          onChange={(e) => setQuantity(e.target.value)}
          className="h-8 w-20 text-right"
        />
        <span className="text-2xs text-muted-foreground">{unitLabel(profile.product_unit)}</span>
        {profile.is_active ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={save}
              disabled={!dirty || invalid}
              loading={update.isPending}
              className={!dirty ? 'invisible' : undefined}
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:bg-destructive-muted"
              onClick={() => setConfirmOpen(true)}
              disabled={deactivate.isPending}
            >
              Remove
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" onClick={restore} loading={update.isPending}>
            Restore
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Remove ${profile.product_name} for ${profile.customer_name}?`}
        description="This product stops appearing in new registers for this customer. Registers already confirmed keep their records; any other products they receive are unaffected."
        confirmLabel="Remove"
        destructive
        loading={deactivate.isPending}
        onConfirm={remove}
      />
    </li>
  )
}
