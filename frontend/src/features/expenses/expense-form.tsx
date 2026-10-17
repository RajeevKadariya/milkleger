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
import { CategoryPicker } from '@/features/expenses/category-picker'
import { PAYMENT_METHODS } from '@/features/expenses/constants'
import { useCreateExpense, useUpdateExpense } from '@/lib/api/queries'
import type { Expense, ExpenseCreateInput, PaymentMethod } from '@/lib/api/types'
import { normalizeDecimalInput, toNumber, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

/**
 * Record a new expense or correct an existing one. Mirrors the backend rules:
 * the amount must be positive and the description at least two characters.
 */
export function ExpenseForm({
  expense,
  onDone,
  canManageCategories = false,
}: {
  expense?: Expense | null
  onDone?: () => void
  canManageCategories?: boolean
}) {
  const isEdit = Boolean(expense)
  const create = useCreateExpense()
  const update = useUpdateExpense()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: isEdit ? 'Expense updated' : 'Expense recorded',
  })

  const [categoryId, setCategoryId] = React.useState(expense ? String(expense.category_id) : '')
  const [expenseDate, setExpenseDate] = React.useState(expense?.expense_date ?? todayIso())
  const [amount, setAmount] = React.useState(expense?.amount ?? '')
  const [description, setDescription] = React.useState(expense?.description ?? '')
  const [vendor, setVendor] = React.useState(expense?.vendor ?? '')
  const [method, setMethod] = React.useState<PaymentMethod>(expense?.payment_method ?? 'cash')
  const [notes, setNotes] = React.useState(expense?.notes ?? '')
  const [attempted, setAttempted] = React.useState(false)

  const categoryError = categoryId ? undefined : 'Select a category.'
  const amountError =
    toNumber(normalizeDecimalInput(amount)) > 0 ? undefined : 'Enter an amount greater than zero.'
  const descriptionError =
    description.trim().length >= 2 ? undefined : 'Enter a description (minimum 2 characters).'

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAttempted(true)
    if (categoryError || amountError || descriptionError) return

    const body: ExpenseCreateInput = {
      category_id: Number(categoryId),
      expense_date: expenseDate,
      amount: normalizeDecimalInput(amount),
      description: description.trim(),
      vendor: vendor.trim() || null,
      notes: notes.trim() || null,
      payment_method: method,
    }

    const ok = await submit(() =>
      expense ? update.mutateAsync({ id: expense.id, body }) : create.mutateAsync(body),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Category"
          htmlFor="expense-category"
          required
          error={fieldErrors.category_id ?? (attempted ? categoryError : undefined)}
          className="sm:col-span-2"
        >
          <CategoryPicker
            id="expense-category"
            value={categoryId}
            onChange={setCategoryId}
            invalid={attempted && Boolean(categoryError)}
            canManage={canManageCategories}
          />
        </Field>

        <Field
          label="Amount"
          htmlFor="expense-amount"
          required
          error={fieldErrors.amount ?? (attempted ? amountError : undefined)}
        >
          <Input
            id="expense-amount"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            invalid={attempted && Boolean(amountError)}
          />
        </Field>

        <Field label="Expense date" htmlFor="expense-date" required>
          <Input
            id="expense-date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
        </Field>

        <Field
          label="Description"
          htmlFor="expense-description"
          required
          error={fieldErrors.description ?? (attempted ? descriptionError : undefined)}
          className="sm:col-span-2"
        >
          <Input
            id="expense-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            autoComplete="off"
            placeholder="e.g. October electricity bill"
            invalid={attempted && Boolean(descriptionError)}
          />
        </Field>

        <Field label="Vendor" htmlFor="expense-vendor" error={fieldErrors.vendor} hint="Optional">
          <Input
            id="expense-vendor"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            autoComplete="off"
            placeholder="e.g. State Electricity Board"
          />
        </Field>

        <Field label="Payment method" htmlFor="expense-method">
          <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
            <SelectTrigger id="expense-method">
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
      </div>

      <Field label="Notes" htmlFor="expense-notes">
        <Textarea
          id="expense-notes"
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
          {isEdit ? 'Save changes' : 'Record expense'}
        </Button>
      </div>
    </form>
  )
}
