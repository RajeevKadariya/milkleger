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
import { useCustomerOptionList } from '@/lib/api/options'
import { useCreatePayment, useSales } from '@/lib/api/queries'
import type { PaymentMethod } from '@/lib/api/types'
import { formatMoney, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

/**
 * Customer payment entry. The invoice is optional — leaving it blank records
 * an on-account payment, which the ledger treats as an unallocated credit.
 */
export function PaymentForm({
  onDone,
  customerId,
}: {
  onDone?: () => void
  /** Pre-select a customer (used from the customer detail panel). */
  customerId?: number | null
}) {
  const customers = useCustomerOptionList()
  const createPayment = useCreatePayment()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: 'Payment recorded',
  })

  const [selectedCustomer, setSelectedCustomer] = React.useState(customerId ? String(customerId) : '')
  const [saleId, setSaleId] = React.useState('')
  const [amount, setAmount] = React.useState('')
  const [paymentDate, setPaymentDate] = React.useState(todayIso())
  const [method, setMethod] = React.useState<PaymentMethod>('cash')
  const [reference, setReference] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [attempted, setAttempted] = React.useState(false)

  // Unpaid invoices for the chosen customer (sentinel id when none is picked,
  // so the query stays cheap and always returns an empty page).
  const unpaid = useSales({
    customer_id: selectedCustomer ? Number(selectedCustomer) : -1,
    unpaid_only: true,
    page_size: 50,
  })

  const customerOptions = (customers.data?.items ?? []).map((c) => ({
    value: String(c.id),
    label: c.name,
    hint: c.code,
    keywords: c.phone ?? '',
  }))
  const invoiceOptions = (unpaid.data?.items ?? []).map((s) => ({
    value: String(s.id),
    label: s.invoice_number,
    hint: formatMoney(s.balance_due),
  }))

  const onCustomerChange = (value: string) => {
    setSelectedCustomer(value)
    setSaleId('') // an invoice belongs to exactly one customer
  }

  const customerError = selectedCustomer ? undefined : 'Select a customer.'
  const amountError =
    toNumber(amount) > 0 ? undefined : 'Enter an amount greater than zero.'

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (customerError || amountError) return
    const ok = await submit(() =>
      createPayment.mutateAsync({
        customer_id: Number(selectedCustomer),
        sale_id: saleId ? Number(saleId) : undefined,
        amount,
        payment_date: paymentDate,
        method,
        reference: reference || null,
        notes: notes || null,
      }),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Customer"
          htmlFor="payment-customer"
          required
          error={fieldErrors.customer_id ?? (attempted ? customerError : undefined)}
        >
          <Combobox
            id="payment-customer"
            value={selectedCustomer || undefined}
            onChange={onCustomerChange}
            options={customerOptions}
            placeholder={customers.isLoading ? 'Loading customers…' : 'Search customers…'}
            searchPlaceholder="Search customers…"
            emptyText="No customers match."
            invalid={attempted && Boolean(customerError)}
          />
        </Field>

        <Field label="Amount" htmlFor="payment-amount" required error={fieldErrors.amount ?? (attempted ? amountError : undefined)}>
          <Input
            id="payment-amount"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(amountError)}
          />
        </Field>

        <Field label="Payment date" htmlFor="payment-date" required>
          <Input
            id="payment-date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
          />
        </Field>

        <Field label="Method" htmlFor="payment-method">
          <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
            <SelectTrigger id="payment-method">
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

        <Field
          label="Against invoice"
          hint="Optional — leave blank for an on-account payment"
          error={fieldErrors.sale_id}
        >
          <Combobox
            value={saleId || undefined}
            onChange={setSaleId}
            options={invoiceOptions}
            disabled={!selectedCustomer}
            placeholder={
              !selectedCustomer
                ? 'Select a customer first'
                : unpaid.isFetching
                  ? 'Loading invoices…'
                  : invoiceOptions.length
                    ? 'Search unpaid invoices…'
                    : 'No unpaid invoices'
            }
            searchPlaceholder="Search invoices…"
            emptyText="No unpaid invoices for this customer."
          />
        </Field>

        <Field label="Reference" htmlFor="payment-reference" hint="Cheque no., UPI ref, etc.">
          <Input
            id="payment-reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            autoComplete="off"
          />
        </Field>
      </div>

      <Field label="Notes" htmlFor="payment-notes">
        <Textarea
          id="payment-notes"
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
