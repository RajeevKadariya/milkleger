import { AlertTriangle, CheckCircle2 } from 'lucide-react'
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
import { Textarea } from '@/components/ui/input'
import { formatDate, formatMoney, formatQty } from '@/lib/format'

import { formatUnitTotals, unitLabel, type DeliveryLine, type DeliverySummary } from './delivery-utils'

/**
 * Final review before anything is written. Shows the totals the ledger will
 * receive and lists only the exceptions (changed or skipped), so confirming a
 * mostly-unchanged day is a quick visual check.
 */
export function ConfirmDeliveryDialog({
  open,
  onOpenChange,
  date,
  shift,
  lines,
  summary,
  loading,
  error,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  date: string
  shift: 'morning' | 'evening'
  lines: DeliveryLine[]
  summary: DeliverySummary
  loading: boolean
  error?: string | null
  onConfirm: (notes: string) => void
}) {
  const [notes, setNotes] = React.useState('')

  React.useEffect(() => {
    if (open) setNotes('')
  }, [open])

  const exceptions = lines.filter((line) => line.changed || line.skipped || line.isExtra)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            Confirm {shift} deliveries for {formatDate(date)}
          </DialogTitle>
          <DialogDescription>
            Saving creates one confirmed register for this date and shift. Later changes need an
            administrator correction, which is recorded in the audit log.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-3">
          <Figure label="Customers" value={summary.deliveredCustomers} />
          <Figure label="Items" value={summary.deliveredItems} />
          <Figure label="Quantity" value={formatUnitTotals(summary.byUnit)} />
          <Figure label="Expected" value={formatMoney(summary.revenue)} />
          <Figure label="Skipped" value={summary.skippedItems} />
        </div>

        {exceptions.length > 0 ? (
          <div className="mt-4">
            <p className="text-[0.8125rem] font-medium text-foreground">
              {exceptions.length} exception{exceptions.length === 1 ? '' : 's'} for this register
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[0.8125rem]">
              {exceptions.map((line) => (
                <li
                  key={line.key}
                  className="flex items-center justify-between gap-3 rounded-md border border-border/70 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{line.customer_name}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {line.product_name}
                      {line.isExtra ? ' · one-off extra' : ''}
                    </p>
                  </div>
                  {line.skipped ? (
                    <span className="shrink-0 text-warning">Skipped</span>
                  ) : line.isExtra ? (
                    <span className="tnum shrink-0 text-info">
                      + {formatQty(line.quantityInput)} {unitLabel(line.product_unit)}
                    </span>
                  ) : (
                    <span className="tnum shrink-0 text-muted-foreground">
                      {formatQty(line.usual_quantity)} → {formatQty(line.quantityInput)}{' '}
                      {unitLabel(line.product_unit)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 flex items-center gap-2 rounded-lg border border-success/30 bg-success-muted/40 px-3 py-2 text-[0.8125rem] text-success">
            <CheckCircle2 className="h-4 w-4" />
            Every regular product is receiving its usual quantity.
          </p>
        )}

        <div className="mt-4">
          <Field label="Notes" htmlFor="delivery-notes" hint="Optional — stored with the register.">
            <Textarea
              id="delivery-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Hotel Blue Lagoon asked for an extra crate"
            />
          </Field>
        </div>

        {error ? (
          <p role="alert" className="mt-3 flex items-start gap-1.5 text-[0.8125rem] text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            Keep editing
          </Button>
          <Button onClick={() => onConfirm(notes.trim())} loading={loading}>
            Confirm register
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Figure({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="tnum mt-0.5 text-sm font-semibold text-foreground">{value}</p>
    </div>
  )
}
