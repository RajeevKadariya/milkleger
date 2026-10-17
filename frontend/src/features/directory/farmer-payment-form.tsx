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
import { PAYMENT_METHOD_OPTIONS } from '@/features/directory/constants'
import { useFarmerBalance, usePayFarmer } from '@/lib/api/queries'
import type { PaymentMethod } from '@/lib/api/types'
import { formatMoney, normalizeDecimalInput, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

/**
 * Record a payout to a farmer. The server rejects amounts above the payable
 * balance, so the form mirrors that rule and offers a "full balance" shortcut.
 */
export function FarmerPaymentForm({
  farmerId,
  onDone,
}: {
  farmerId: number
  onDone?: () => void
}) {
  const balance = useFarmerBalance(farmerId)
  const pay = usePayFarmer()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: 'Payment recorded',
  })

  const [amount, setAmount] = React.useState('')
  const [paymentDate, setPaymentDate] = React.useState(todayIso())
  const [method, setMethod] = React.useState<PaymentMethod>('cash')
  const [reference, setReference] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  const payable = toNumber(balance.data?.balance_payable)
  const entered = toNumber(amount)

  const amountError =
    entered <= 0
      ? 'Enter an amount greater than zero.'
      : entered > payable
        ? `Exceeds the payable balance of ${formatMoney(balance.data?.balance_payable)}.`
        : undefined

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (amountError) return
    const ok = await submit(() =>
      pay.mutateAsync({
        id: farmerId,
        body: {
          farmer_id: farmerId,
          amount: normalizeDecimalInput(amount),
          payment_date: paymentDate,
          method,
          reference: reference.trim() || null,
          notes: notes.trim() || null,
        },
      }),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-[0.8125rem]">
        <span className="text-muted-foreground">Payable balance</span>
        <span className="tnum font-medium text-foreground">
          {balance.isLoading ? '—' : formatMoney(balance.data?.balance_payable)}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Amount"
          htmlFor="farmer-payment-amount"
          required
          error={fieldErrors.amount ?? (attempted ? amountError : undefined)}
          hint={
            payable > 0 ? (
              <button
                type="button"
                className="text-primary underline-offset-2 hover:underline"
                onClick={() => setAmount(String(payable))}
              >
                Pay full balance
              </button>
            ) : undefined
          }
        >
          <Input
            id="farmer-payment-amount"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(amountError)}
          />
        </Field>

        <Field label="Payment date" htmlFor="farmer-payment-date" required>
          <Input
            id="farmer-payment-date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
          />
        </Field>

        <Field label="Method" htmlFor="farmer-payment-method">
          <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
            <SelectTrigger id="farmer-payment-method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_METHOD_OPTIONS.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Reference" htmlFor="farmer-payment-reference" hint="Cheque no., UPI ref, etc.">
          <Input
            id="farmer-payment-reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            autoComplete="off"
          />
        </Field>
      </div>

      <Field label="Notes" htmlFor="farmer-payment-notes">
        <Textarea
          id="farmer-payment-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional remarks"
          rows={1}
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
          Record payment
        </Button>
      </div>
    </form>
  )
}
