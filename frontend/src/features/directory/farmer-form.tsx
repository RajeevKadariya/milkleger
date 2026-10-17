import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useCreateFarmer, useUpdateFarmer } from '@/lib/api/queries'
import type { Farmer } from '@/lib/api/types'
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

/** Create / edit a farmer (milk supplier). */
export function FarmerForm({ farmer, onDone }: { farmer?: Farmer | null; onDone?: () => void }) {
  const isEdit = Boolean(farmer)
  const create = useCreateFarmer()
  const update = useUpdateFarmer()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: isEdit ? 'Farmer updated' : 'Farmer created',
  })

  const [name, setName] = React.useState(farmer?.name ?? '')
  const [phone, setPhone] = React.useState(farmer?.phone ?? '')
  const [email, setEmail] = React.useState(farmer?.email ?? '')
  const [village, setVillage] = React.useState(farmer?.village ?? '')
  const [address, setAddress] = React.useState(farmer?.address ?? '')
  const [rate, setRate] = React.useState(farmer?.default_rate_per_liter ?? '')
  const [openingBalance, setOpeningBalance] = React.useState(farmer?.opening_balance ?? '')
  const [isActive, setIsActive] = React.useState(farmer?.is_active ?? true)
  const [notes, setNotes] = React.useState(farmer?.notes ?? '')
  const [attempted, setAttempted] = React.useState(false)

  const nameError = name.trim().length >= 2 ? undefined : 'Enter a name (minimum 2 characters).'
  const emailErr = emailError(email)
  const rateError = decimalError(rate, 'default rate')
  const openingError = decimalError(openingBalance, 'opening balance')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (nameError || emailErr || rateError || openingError) return

    const body = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      village: village.trim() || null,
      address: address.trim() || null,
      default_rate_per_liter: normalizeDecimalInput(rate) || '0',
      opening_balance: normalizeDecimalInput(openingBalance) || '0',
      is_active: isActive,
      notes: notes.trim() || null,
    }

    const ok = await submit(() =>
      farmer ? update.mutateAsync({ id: farmer.id, body }) : create.mutateAsync(body),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          htmlFor="farmer-name"
          required
          error={fieldErrors.name ?? (attempted ? nameError : undefined)}
          className="sm:col-span-2"
        >
          <Input
            id="farmer-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            placeholder="e.g. Ramesh Patil"
            invalid={attempted && Boolean(nameError)}
          />
        </Field>

        <Field label="Phone" htmlFor="farmer-phone" error={fieldErrors.phone}>
          <Input
            id="farmer-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoComplete="off"
            inputMode="tel"
          />
        </Field>

        <Field
          label="Email"
          htmlFor="farmer-email"
          error={fieldErrors.email ?? (attempted ? emailErr : undefined)}
        >
          <Input
            id="farmer-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            invalid={attempted && Boolean(emailErr)}
          />
        </Field>

        <Field label="Village" htmlFor="farmer-village" error={fieldErrors.village}>
          <Input
            id="farmer-village"
            value={village}
            onChange={(e) => setVillage(e.target.value)}
            autoComplete="off"
          />
        </Field>

        <Field label="Address" htmlFor="farmer-address" error={fieldErrors.address}>
          <Input
            id="farmer-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            autoComplete="off"
          />
        </Field>

        <Field
          label="Default rate / liter"
          htmlFor="farmer-rate"
          error={fieldErrors.default_rate_per_liter ?? (attempted ? rateError : undefined)}
          hint="Prefills new milk collections; can be overridden"
        >
          <Input
            id="farmer-rate"
            inputMode="decimal"
            autoComplete="off"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(rateError)}
          />
        </Field>

        <Field
          label="Opening balance"
          htmlFor="farmer-opening"
          error={fieldErrors.opening_balance ?? (attempted ? openingError : undefined)}
          hint="Amount already payable to this farmer"
        >
          <Input
            id="farmer-opening"
            inputMode="decimal"
            autoComplete="off"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(openingError)}
          />
        </Field>
      </div>

      {isEdit ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <div className="min-w-0">
            <label htmlFor="farmer-active" className="text-[0.8125rem] font-medium text-foreground">
              Active
            </label>
            <p className="text-2xs text-muted-foreground">Inactive farmers are hidden from pickers</p>
          </div>
          <Switch id="farmer-active" checked={isActive} onCheckedChange={setIsActive} />
        </div>
      ) : null}

      <Field label="Notes" htmlFor="farmer-notes">
        <Textarea
          id="farmer-notes"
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
          {isEdit ? 'Save changes' : 'Create farmer'}
        </Button>
      </div>
    </form>
  )
}
