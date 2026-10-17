import { Plus } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useCreateExpenseCategory, useExpenseCategories } from '@/lib/api/queries'

/**
 * Expense-category picker with an inline "new category" affordance.
 *
 * Admins (the only role allowed to create categories) can add one without
 * leaving the form. The input is inline rather than a nested modal dialog,
 * because a dialog opened from inside another dialog cannot receive clicks.
 */
export function CategoryPicker({
  value,
  onChange,
  invalid,
  id,
  canManage = false,
}: {
  value: string
  onChange: (value: string) => void
  invalid?: boolean
  id?: string
  canManage?: boolean
}) {
  const categories = useExpenseCategories()
  const create = useCreateExpenseCategory()
  const [adding, setAdding] = React.useState(false)
  const [name, setName] = React.useState('')

  const items = categories.data ?? []
  const options = items.map((c) => ({
    value: String(c.id),
    label: c.name,
    hint: c.description ?? undefined,
  }))

  const submit = async () => {
    const clean = name.trim()
    if (clean.length < 2) return
    try {
      const created = await create.mutateAsync({ name: clean })
      onChange(String(created.id))
      setName('')
      setAdding(false)
      toast.success('Category added')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add category')
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Combobox
          id={id}
          className="flex-1"
          value={value || undefined}
          onChange={onChange}
          options={options}
          invalid={invalid}
          placeholder={
            categories.isLoading
              ? 'Loading categories…'
              : items.length
                ? 'Select a category…'
                : 'No categories yet'
          }
          searchPlaceholder="Search categories…"
          emptyText="No categories match."
        />
        {canManage ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={adding}
            onClick={() => setAdding((v) => !v)}
          >
            <Plus />
            Category
          </Button>
        ) : null}
      </div>

      {adding ? (
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category name"
            aria-label="New category name"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void submit()
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            loading={create.isPending}
            disabled={name.trim().length < 2}
            onClick={() => void submit()}
          >
            Add
          </Button>
        </div>
      ) : null}

      {!categories.isLoading && items.length === 0 && !canManage ? (
        <p className="text-[0.8125rem] text-muted-foreground">
          No expense categories exist yet. Ask an administrator to add one.
        </p>
      ) : null}
    </div>
  )
}
