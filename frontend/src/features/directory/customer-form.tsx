import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useCreateCustomer, useUpdateCustomer } from '@/lib/api/queries'
import type { Customer } from '@/lib/api/types'
import { normalizeDecimalInput } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

function decimalError(raw: string, label: string): string | undefined {
  const clean = normalizeDecimalInput(raw)
  if (clean === '') return undefined
  const n = Number(clean)
  if (Number.isNaN(n)) return `Enter a valid ${label}.`
  if (n < 0) return `${label} cannot be negative.`
  return undefined
}

function emailError(raw: string): string | undefined {
  const value = raw.trim()
  if (!value) return undefined
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? undefined : 'Enter a valid email address.'
}

/** Create / edit a customer. Walk-in customers are flagged and skip credit terms. */
export function CustomerForm({
  customer,
  onDone,
}: {
  customer?: Customer | null
  onDone?: () => void
}) {
  const isEdit = Boolean(customer)
  const create = useCreateCustomer()
  const update = useUpdateCustomer()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: isEdit ? 'Customer updated' : 'Customer created',
  })

  const [name, setName] = React.useState(customer?.name ?? '')
  const [phone, setPhone] = React.useState(customer?.phone ?? '')
  const [email, setEmail] = React.useState(customer?.email ?? '')
  const [address, setAddress] = React.useState(customer?.address ?? '')
  const [creditLimit, setCreditLimit] = React.useState(customer?.credit_limit ?? '')
  const [openingBalance, setOpeningBalance] = React.useState(customer?.opening_balance ?? '')
  const [isWalkIn, setIsWalkIn] = React.useState(customer?.is_walk_in ?? false)
  const [isActive, setIsActive] = React.useState(customer?.is_active ?? true)
  const [notes, setNotes] = React.useState(customer?.notes ?? '')
  const [attempted, setAttempted] = React.useState(false)

  const nameError = name.trim().length >= 2 ? undefined : 'Enter a name (minimum 2 characters).'
  const emailErr = emailError(email)
  const creditError = decimalError(creditLimit, 'credit limit')
  const openingError = decimalError(openingBalance, 'opening balance')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (nameError || emailErr || creditError || openingError) return

    const body = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      address: address.trim() || null,
      credit_limit: normalizeDecimalInput(creditLimit) || '0',
      opening_balance: normalizeDecimalInput(openingBalance) || '0',
      is_walk_in: isWalkIn,
      is_active: isActive,
      notes: notes.trim() || null,
    }

    const ok = await submit(() =>
      customer ? update.mutateAsync({ id: customer.id, body }) : create.mutateAsync(body),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          htmlFor="customer-name"
          required
          error={fieldErrors.name ?? (attempted ? nameError : undefined)}
          className="sm:col-span-2"
        >
          <Input
            id="customer-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            placeholder="e.g. Sharma General Store"
            invalid={attempted && Boolean(nameError)}
          />
        </Field>

        <Field label="Phone" htmlFor="customer-phone" error={fieldErrors.phone}>
          <Input
            id="customer-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="off"
            inputMode="tel"
          />
        </Field>

        <Field
          label="Email"
          htmlFor="customer-email"
          error={fieldErrors.email ?? (attempted ? emailErr : undefined)}
        >
          <Input
            id="customer-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            invalid={attempted && Boolean(emailErr)}
          />
        </Field>

        <Field
          label="Credit limit"
          htmlFor="customer-credit"
          error={fieldErrors.credit_limit ?? (attempted ? creditError : undefined)}
          hint="0 means no credit ceiling"
        >
          <Input
            id="customer-credit"
            inputMode="decimal"
            autoComplete="off"
            value={creditLimit}
            onChange={(e) => setCreditLimit(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(creditError)}
          />
        </Field>

        <Field
          label="Opening balance"
          htmlFor="customer-opening"
          error={fieldErrors.opening_balance ?? (attempted ? openingError : undefined)}
          hint="Amount already owed to you"
        >
          <Input
            id="customer-opening"
            inputMode="decimal"
            autoComplete="off"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(openingError)}
          />
        </Field>
      </div>

      <Field label="Address" htmlFor="customer-address" error={fieldErrors.address}>
        <Input
          id="customer-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          autoComplete="off"
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <div className="min-w-0">
            <label htmlFor="customer-walkin" className="text-[0.8125rem] font-medium text-foreground">
              Walk-in customer
            </label>
            <p className="text-2xs text-muted-foreground">No credit terms; settles on the spot</p>
          </div>
          <Switch id="customer-walkin" checked={isWalkIn} onCheckedChange={setIsWalkIn} />
        </div>
        {isEdit ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="min-w-0">
              <label
                htmlFor="customer-active"
                className="text-[0.8125rem] font-medium text-foreground"
              >
                Active
              </label>
              <p className="text-2xs text-muted-foreground">Inactive customers are hidden from pickers</p>
            </div>
            <Switch id="customer-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        ) : null}
      </div>

      <Field label="Notes" htmlFor="customer-notes">
        <Textarea
          id="customer-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional remarks"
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
          {isEdit ? 'Save changes' : 'Create customer'}
        </Button>
      </div>
    </form>
  )
}
