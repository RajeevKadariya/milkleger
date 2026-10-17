import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { useFarmerOptions } from '@/lib/api/options'
import { useCreateMilk } from '@/lib/api/queries'
import type { Shift } from '@/lib/api/types'
import { formatMoney, todayIso } from '@/lib/format'
import { useFormSubmit } from '@/lib/forms'

/**
 * Keyboard-first milk collection entry. Shared by the Collections page and the
 * global quick-entry host, so the logic lives in exactly one place.
 */
export function MilkCollectionForm({ onDone }: { onDone?: () => void }) {
  const farmers = useFarmerOptions()
  const createMilk = useCreateMilk()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: 'Milk collection recorded',
  })

  const [farmerId, setFarmerId] = React.useState('')
  const [date, setDate] = React.useState(todayIso())
  const [shift, setShift] = React.useState<Shift>('morning')
  const [liters, setLiters] = React.useState('')
  const [fat, setFat] = React.useState('')
  const [snf, setSnf] = React.useState('')
  const [rate, setRate] = React.useState('')
  const [notes, setNotes] = React.useState('')

  const items = farmers.data?.items ?? []
  const options = items.map((f) => ({
    value: String(f.id),
    label: f.name,
    hint: f.code,
    keywords: f.village ?? '',
  }))
  const farmer = items.find((f) => String(f.id) === farmerId)

  // Seed the rate from the farmer's default the first time a farmer is chosen.
  React.useEffect(() => {
    if (farmer && !rate) setRate(farmer.default_rate_per_liter)
  }, [farmer, rate])

  const amount = React.useMemo(() => {
    const q = Number(liters || 0)
    const r = Number(rate || 0)
    return Number.isFinite(q * r) ? q * r : 0
  }, [liters, rate])

  const farmerError = farmerId ? undefined : 'Select a farmer.'
  const litersError = Number(liters) > 0 ? undefined : 'Enter a quantity greater than zero.'
  const fatError =
    fat && Number(fat) > 15 ? 'Fat percentage looks implausible (>15).' : undefined

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (farmerError || litersError || fatError) return
    const ok = await submit(() =>
      createMilk.mutateAsync({
        farmer_id: Number(farmerId),
        collection_date: date,
        shift,
        quantity_liters: liters,
        fat_percent: fat || null,
        snf_percent: snf || null,
        rate_per_liter: rate || null,
        notes: notes || null,
      }),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Farmer" htmlFor="mc-farmer" required className="sm:col-span-2">
          <Combobox
            id="mc-farmer"
            value={farmerId || undefined}
            onChange={setFarmerId}
            options={options}
            placeholder={farmers.isLoading ? 'Loading farmers…' : 'Select a farmer'}
            searchPlaceholder="Search farmers…"
            emptyText="No farmers match."
            invalid={Boolean(fieldErrors.farmer_id ?? (farmerId ? undefined : undefined))}
          />
          {!farmerId ? (
            <p className="text-[0.8125rem] text-muted-foreground">
              Pick a supplier; their default rate is applied automatically.
            </p>
          ) : null}
        </Field>

        <Field label="Date" htmlFor="mc-date" required>
          <Input
            id="mc-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </Field>

        <Field label="Shift" required>
          <Segmented
            aria-label="Shift"
            value={shift}
            onChange={(v) => setShift(v)}
            options={[
              { value: 'morning', label: 'Morning' },
              { value: 'evening', label: 'Evening' },
            ]}
            className="w-full [&>button]:flex-1"
          />
        </Field>

        <Field label="Quantity (liters)" htmlFor="mc-qty" required error={fieldErrors.quantity_liters ?? litersError}>
          <Input
            id="mc-qty"
            inputMode="decimal"
            autoComplete="off"
            value={liters}
            onChange={(e) => setLiters(e.target.value)}
            placeholder="0.000"
            invalid={Boolean(litersError && liters)}
          />
        </Field>

        <Field label="Rate / liter" htmlFor="mc-rate" error={fieldErrors.rate_per_liter}>
          <Input
            id="mc-rate"
            inputMode="decimal"
            autoComplete="off"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder="0.00"
          />
        </Field>

        <Field label="Fat %" htmlFor="mc-fat" hint="Optional" error={fatError}>
          <Input
            id="mc-fat"
            inputMode="decimal"
            autoComplete="off"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            placeholder="e.g. 4.2"
            invalid={Boolean(fatError)}
          />
        </Field>

        <Field label="SNF %" htmlFor="mc-snf" hint="Optional">
          <Input
            id="mc-snf"
            inputMode="decimal"
            autoComplete="off"
            value={snf}
            onChange={(e) => setSnf(e.target.value)}
            placeholder="e.g. 8.5"
          />
        </Field>

        <Field label="Notes" htmlFor="mc-notes" className="sm:col-span-2">
          <Textarea
            id="mc-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks for this collection"
            rows={2}
          />
        </Field>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2">
        <span className="text-[0.8125rem] text-muted-foreground">Amount payable</span>
        <span className="tnum text-sm font-semibold text-foreground">{formatMoney(amount)}</span>
      </div>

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
          Save collection
        </Button>
      </div>
    </form>
  )
}
