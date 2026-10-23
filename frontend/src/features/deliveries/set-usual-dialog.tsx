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
import { useUpdateDeliveryProfile } from '@/lib/api/queries'
import { formatQty, normalizeDecimalInput } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

import type { DeliveryLine } from './delivery-utils'
import { unitLabel } from './delivery-utils'

/**
 * The explicit "make this the new usual" action. Temporary edits never write
 * here by accident: the user has to open this dialog and save.
 */
export function SetUsualDialog({
  open,
  onOpenChange,
  line,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  line: DeliveryLine | null
  onSaved?: () => void
}) {
  const update = useUpdateDeliveryProfile()
  const { submitting, error, submit } = useFormSubmit({
    successMessage: 'Usual quantity updated',
  })
  const [quantity, setQuantity] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  React.useEffect(() => {
    if (open && line) {
      setQuantity(formatQty(line.quantityInput))
      setAttempted(false)
    }
  }, [open, line])

  const value = Number(normalizeDecimalInput(quantity))
  const invalid = !Number.isFinite(value) || value <= 0

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setAttempted(true)
    if (invalid || !line?.profile_id) return
    const ok = await submit(() =>
      update.mutateAsync({
        id: line.profile_id as number,
        body: { default_quantity: normalizeDecimalInput(quantity) },
      }),
    )
    if (ok) {
      onOpenChange(false)
      onSaved?.()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Change usual daily quantity</DialogTitle>
          <DialogDescription>
            This becomes the saved default for this product on every future register. Existing
            confirmed registers keep the quantity they were saved with.
          </DialogDescription>
        </DialogHeader>

        {line ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2 text-[0.8125rem]">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{line.customer_name}</p>
              <p className="truncate text-2xs text-muted-foreground">{line.product_name}</p>
            </div>
            <span className="shrink-0 text-muted-foreground">
              usual {formatQty(line.usual_quantity)} {unitLabel(line.product_unit)} · today{' '}
              {formatQty(line.quantityInput)} {unitLabel(line.product_unit)}
            </span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <Field
            label={`New usual quantity${line ? ` (${unitLabel(line.product_unit)})` : ''}`}
            htmlFor="usual-quantity"
            required
            error={attempted && invalid ? 'Enter a quantity greater than 0.' : undefined}
            hint="Decimal quantities such as 0.5 or 1.5 are supported."
          >
            <Input
              id="usual-quantity"
              autoFocus
              inputMode="decimal"
              value={quantity}
              invalid={attempted && invalid}
              onChange={(e) => setQuantity(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          </Field>

          {error ? (
            <p role="alert" className="text-[0.8125rem] text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting} disabled={!line?.profile_id}>
              Save as usual
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
