/**
 * Pure helpers behind the Daily Deliveries screen.
 *
 * The register is a client-side working copy until the user confirms it, so the
 * arithmetic, validation and draft persistence live here and are unit-tested
 * without rendering React.
 *
 * A customer can receive several products on one shift, so a line is keyed by
 * its profile (or by customer + product for a one-off extra), never by the
 * customer alone.
 */
import type { DeliveryItemInput, DeliveryPreviewRow, Shift, Unit } from '@/lib/api/types'
import { formatQty, normalizeDecimalInput, toNumber } from '@/lib/format'

export interface DeliveryEdit {
  quantity: string
  skipped: boolean
  notes: string
}

export type DeliveryEdits = Record<string, DeliveryEdit>

/** A product added for this register only; it never changes the profile. */
export interface DeliveryExtra {
  customer_id: number
  product_id: number
  quantity: string
  notes: string
}

export interface DeliveryDraft {
  savedAt: string
  edits: DeliveryEdits
  extras: DeliveryExtra[]
}

export interface DeliveryLine extends DeliveryPreviewRow {
  /** Stable identity for inputs, drafts and DOM refs. */
  key: string
  /** True for a one-off product with no saved profile. */
  isExtra: boolean
  /** Raw text in the quantity input, so "1." is not destroyed while typing. */
  quantityInput: string
  skipped: boolean
  /** Live money value in rupees (not the API's string form). */
  amountValue: number
  changed: boolean
}

export interface UnitTotal {
  unit: Unit
  quantity: number
}

export interface DeliverySummary {
  /** Distinct customers, not lines. */
  customers: number
  deliveredCustomers: number
  /** Customers whose every line is skipped. */
  skippedCustomers: number
  items: number
  deliveredItems: number
  skippedItems: number
  extras: number
  changed: number
  byUnit: UnitTotal[]
  revenue: number
}

export interface ExtraCustomer {
  id: number
  name: string
  code: string
  phone: string | null
}

export interface ExtraProduct {
  id: number
  name: string
  unit: Unit
  unit_price: string
}

export const UNIT_LABEL: Record<Unit, string> = {
  liter: 'L',
  kilogram: 'kg',
  piece: 'pc',
}

const UNIT_ORDER: Unit[] = ['liter', 'kilogram', 'piece']

const round = (value: number, dp: number) => {
  const factor = 10 ** dp
  return Math.round((value + Number.EPSILON) * factor) / factor
}

export function unitLabel(unit: Unit | null | undefined): string {
  return unit ? UNIT_LABEL[unit] : ''
}

/** "128 L · 4 kg" — quantities in different units are never added together. */
export function formatUnitTotals(totals: UnitTotal[]): string {
  if (totals.length === 0) return '0'
  return totals.map((total) => `${formatQty(total.quantity)} ${UNIT_LABEL[total.unit]}`).join(' · ')
}

/** Morning before noon, evening after — a sensible default, not a rule. */
export function defaultShift(now: Date = new Date()): Shift {
  return now.getHours() < 12 ? 'morning' : 'evening'
}

/** v2: keys are profile/product based because one customer can have many lines. */
export function draftKey(date: string, shift: Shift): string {
  return `milkleger.delivery-draft.v2.${date}.${shift}`
}

export function lineKey(
  row: Pick<DeliveryPreviewRow, 'profile_id' | 'customer_id' | 'product_id'>,
): string {
  return row.profile_id != null
    ? `p${row.profile_id}`
    : `x${row.customer_id}:${row.product_id}`
}

/**
 * Turn a one-off extra into a preview row. The page resolves the customer and
 * product from the current data so a renamed product or price is always fresh.
 */
export function makeExtraRow(
  extra: DeliveryExtra,
  customer: ExtraCustomer,
  product: ExtraProduct,
): DeliveryPreviewRow {
  return {
    profile_id: null,
    customer_id: customer.id,
    customer_name: customer.name,
    customer_code: customer.code,
    phone: customer.phone,
    product_id: product.id,
    product_name: product.name,
    product_unit: product.unit,
    usual_quantity: '0.000',
    quantity: extra.quantity,
    unit_price: product.unit_price,
    amount: '0.00',
    is_skipped: false,
    notes: extra.notes || null,
  }
}

export function buildLines(
  rows: DeliveryPreviewRow[],
  edits: DeliveryEdits = {},
): DeliveryLine[] {
  return rows.map((row) => {
    const key = lineKey(row)
    const edit = edits[key]
    const isExtra = row.profile_id == null
    // A one-off product can be removed, never skipped.
    const skipped = isExtra ? false : (edit?.skipped ?? row.is_skipped)
    const quantityInput = edit?.quantity ?? formatQty(row.quantity)
    const quantity = skipped ? 0 : toNumber(quantityInput)
    const usual = toNumber(row.usual_quantity)

    return {
      ...row,
      key,
      isExtra,
      notes: edit?.notes ?? row.notes,
      quantityInput,
      skipped,
      amountValue: round(quantity * toNumber(row.unit_price), 2),
      changed: !isExtra && !skipped && Math.abs(quantity - usual) > 0.0005,
    }
  })
}

export function summarise(lines: DeliveryLine[]): DeliverySummary {
  const perCustomer = new Map<number, { delivered: boolean; skipped: boolean }>()
  const byUnit = new Map<Unit, number>()
  let deliveredItems = 0
  let skippedItems = 0
  let extras = 0
  let changed = 0

  for (const line of lines) {
    const state = perCustomer.get(line.customer_id) ?? {
      delivered: false,
      skipped: false,
    }
    if (line.skipped) {
      skippedItems += 1
      state.skipped = true
    } else {
      deliveredItems += 1
      state.delivered = true
      byUnit.set(
        line.product_unit,
        (byUnit.get(line.product_unit) ?? 0) + toNumber(line.quantityInput),
      )
    }
    perCustomer.set(line.customer_id, state)
    if (line.isExtra) extras += 1
    if (line.changed) changed += 1
  }

  return {
    customers: perCustomer.size,
    deliveredCustomers: [...perCustomer.values()].filter((c) => c.delivered).length,
    skippedCustomers: [...perCustomer.values()].filter((c) => !c.delivered && c.skipped)
      .length,
    items: lines.length,
    deliveredItems,
    skippedItems,
    extras,
    changed,
    byUnit: UNIT_ORDER.filter((unit) => byUnit.has(unit)).map((unit) => ({
      unit,
      quantity: round(byUnit.get(unit) ?? 0, 3),
    })),
    revenue: round(
      lines.reduce((sum, line) => sum + line.amountValue, 0),
      2,
    ),
  }
}

/** Returns the first problem worth showing, or null when the register is valid. */
export function validateLines(lines: DeliveryLine[]): string | null {
  if (lines.length === 0) {
    return 'There are no regular customers to deliver to for this date and shift.'
  }
  for (const line of lines) {
    if (line.skipped) continue
    const product = line.product_name || 'product'
    const quantity = Number(normalizeDecimalInput(line.quantityInput))
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return line.isExtra
        ? `${line.customer_name} — ${product}: enter a quantity greater than 0, or remove the extra product.`
        : `${line.customer_name} — ${product}: enter a quantity greater than 0, or mark the delivery as skipped.`
    }
    if (quantity > 100000) {
      return `${line.customer_name} — ${product}: that quantity looks too large.`
    }
  }
  return null
}

export function isQuantityValid(line: DeliveryLine): boolean {
  if (line.skipped) return true
  const quantity = Number(normalizeDecimalInput(line.quantityInput))
  return Number.isFinite(quantity) && quantity > 0 && quantity <= 100000
}

export function toItemInputs(lines: DeliveryLine[]): DeliveryItemInput[] {
  return lines.map((line) => ({
    customer_id: line.customer_id,
    profile_id: line.profile_id,
    product_id: line.product_id,
    quantity: line.skipped ? '0' : normalizeDecimalInput(line.quantityInput),
    is_skipped: line.skipped,
    notes: line.notes?.trim() ? line.notes.trim() : undefined,
  }))
}

function isExtraDraft(value: unknown): value is DeliveryExtra {
  if (!value || typeof value !== 'object') return false
  const extra = value as Record<string, unknown>
  return (
    typeof extra.customer_id === 'number' &&
    typeof extra.product_id === 'number' &&
    typeof extra.quantity === 'string'
  )
}

export function loadDraft(key: string): DeliveryDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const draft = parsed as Partial<DeliveryDraft>
    if (!draft.edits || typeof draft.edits !== 'object') return null
    return {
      savedAt: typeof draft.savedAt === 'string' ? draft.savedAt : new Date().toISOString(),
      edits: draft.edits,
      extras: Array.isArray(draft.extras)
        ? draft.extras.filter(isExtraDraft).map((extra) => ({
            customer_id: extra.customer_id,
            product_id: extra.product_id,
            quantity: extra.quantity,
            notes: typeof extra.notes === 'string' ? extra.notes : '',
          }))
        : [],
    }
  } catch {
    return null
  }
}

export function draftHasChanges(draft: DeliveryDraft | null): boolean {
  return Boolean(draft && (Object.keys(draft.edits).length > 0 || draft.extras.length > 0))
}

export function saveDraft(
  key: string,
  edits: DeliveryEdits,
  extras: DeliveryExtra[] = [],
): void {
  if (typeof window === 'undefined') return
  try {
    if (Object.keys(edits).length === 0 && extras.length === 0) {
      window.localStorage.removeItem(key)
      return
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({ savedAt: new Date().toISOString(), edits, extras }),
    )
  } catch {
    // Private mode / quota: the register still works without a draft.
  }
}

export function clearDraft(key: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore.
  }
}
