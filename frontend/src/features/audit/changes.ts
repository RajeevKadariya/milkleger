/**
 * Normalises the free-form `changes` JSON attached to an audit row.
 *
 * The API writes two shapes (`app/services/audit.py`):
 *   1. an **update diff** — `{ before: {...}, after: {...} }`, where either side
 *      may be a *partial* snapshot (only the fields that were sent);
 *   2. an **event payload** — flat keys describing what happened.
 *
 * `before`/`after` may also be scalars (used by `setting.update`). The view
 * model below covers all three so the UI never has to know the difference.
 */

export interface ChangeRow {
  key: string
  label: string
  /** Set for update diffs. */
  before?: string
  after?: string
  /** Set for flat event payloads. */
  value?: string
  changed: boolean
}

export type ChangesView =
  | { kind: 'diff'; rows: ChangeRow[]; unchangedCount: number }
  | { kind: 'fields'; rows: ChangeRow[] }
  | { kind: 'empty' }

/** Readable labels for the keys the backend actually logs. */
const KEY_LABELS: Record<string, string> = {
  // accounts & catalogue
  name: 'Name',
  full_name: 'Full name',
  email: 'Email',
  role: 'Role',
  is_active: 'Active',
  category: 'Category',
  unit: 'Unit',
  unit_price: 'Unit price',
  cost_price: 'Cost price',
  is_raw_material: 'Raw material',
  is_sellable: 'Sellable',
  reorder_level: 'Reorder level',
  description: 'Description',
  // stock
  quantity_delta: 'Quantity change',
  balance_after: 'Balance after',
  movement_type: 'Movement type',
  reason: 'Reason',
  // money
  amount: 'Amount',
  customer_id: 'Customer',
  farmer_id: 'Farmer',
  invoice_number: 'Invoice',
  method: 'Method',
  payment_date: 'Payment date',
  receipts_reversed: 'Receipts reversed',
  stock_returned: 'Stock returned',
  sale_type: 'Sale type',
  subtotal: 'Subtotal',
  discount: 'Discount',
  total: 'Total',
  amount_paid: 'Paid',
  cost_of_goods: 'Cost of goods',
  items: 'Line items',
  // production
  batch_code: 'Batch',
  input_cost_total: 'Input cost',
  overhead_cost: 'Overhead',
  total_cost: 'Total cost',
  output_quantity: 'Output quantity',
  waste_quantity: 'Waste',
  output_unit_cost: 'Unit cost',
  yield_percent: 'Yield',
}

function humaniseKey(key: string): string {
  return KEY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Render a JSON value for display. Empty strings and nulls read as "—". */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  return JSON.stringify(value)
}

/** Compare two `changes` values, tolerating nested objects. */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (isPlainObject(a) && isPlainObject(b)) return JSON.stringify(a) === JSON.stringify(b)
  return false
}

export function parseChanges(changes: Record<string, unknown> | null | undefined): ChangesView {
  if (!changes) return { kind: 'empty' }
  const keys = Object.keys(changes)
  if (keys.length === 0) return { kind: 'empty' }

  const hasDiff = 'before' in changes || 'after' in changes
  if (hasDiff) {
    const { before, after } = changes

    if (isPlainObject(before) || isPlainObject(after)) {
      const b = isPlainObject(before) ? before : {}
      const a = isPlainObject(after) ? after : {}
      const allKeys = [...new Set([...Object.keys(b), ...Object.keys(a)])]
      const rows: ChangeRow[] = allKeys.map((key) => ({
        key,
        label: humaniseKey(key),
        before: key in b ? formatValue(b[key]) : '—',
        after: key in a ? formatValue(a[key]) : '—',
        changed: !sameValue(b[key], a[key]),
      }))

      // Show what actually changed; a snapshot that matches on every field
      // falls back to the full list so the panel is never inexplicably blank.
      const changed = rows.filter((row) => row.changed)
      if (changed.length > 0) {
        return { kind: 'diff', rows: changed, unchangedCount: rows.length - changed.length }
      }
      return { kind: 'diff', rows, unchangedCount: 0 }
    }

    return {
      kind: 'diff',
      rows: [
        {
          key: 'value',
          label: 'Value',
          before: formatValue(before),
          after: formatValue(after),
          changed: !sameValue(before, after),
        },
      ],
      unchangedCount: 0,
    }
  }

  return {
    kind: 'fields',
    rows: keys.map((key) => ({
      key,
      label: humaniseKey(key),
      value: formatValue(changes[key]),
      changed: false,
    })),
  }
}
