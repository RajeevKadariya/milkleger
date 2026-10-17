import { describe, expect, it } from 'vitest'

import { formatValue, parseChanges } from '@/features/audit/changes'

/**
 * The fixtures below are verbatim responses from the live
 * `GET /audit-logs` endpoint, so the tests pin the real payload shapes:
 * event records, partial update diffs, full-snapshot diffs and scalar diffs.
 */
describe('parseChanges', () => {
  it('treats a missing or empty payload as nothing to show', () => {
    expect(parseChanges(null).kind).toBe('empty')
    expect(parseChanges(undefined).kind).toBe('empty')
    expect(parseChanges({}).kind).toBe('empty')
  })

  it('reads a flat event payload as labelled fields', () => {
    const view = parseChanges({
      customer_id: 6,
      sale_type: 'cash',
      subtotal: '1140.00',
      discount: '0.00',
      total: '1140.00',
      amount_paid: '1140.00',
      cost_of_goods: '888.36',
      items: 1,
    })

    expect(view.kind).toBe('fields')
    if (view.kind !== 'fields') return
    expect(view.rows.map((r) => r.label)).toEqual([
      'Customer',
      'Sale type',
      'Subtotal',
      'Discount',
      'Total',
      'Paid',
      'Cost of goods',
      'Line items',
    ])
    expect(view.rows.find((r) => r.key === 'total')?.value).toBe('1140.00')
  })

  it('renders a scalar before/after (setting.update) as a single change', () => {
    const view = parseChanges({
      before: 'ZZ-QA Dairy 1792126578007',
      after: 'panchamrit Dudh Dairy',
    })

    expect(view.kind).toBe('diff')
    if (view.kind !== 'diff') return
    expect(view.rows).toHaveLength(1)
    expect(view.rows[0]).toMatchObject({
      label: 'Value',
      before: 'ZZ-QA Dairy 1792126578007',
      after: 'panchamrit Dudh Dairy',
      changed: true,
    })
  })

  it('shows only the fields that changed in a partial diff', () => {
    // customer.update sends just the flags that were touched.
    const view = parseChanges({ before: { is_active: true }, after: { is_active: false } })

    expect(view.kind).toBe('diff')
    if (view.kind !== 'diff') return
    expect(view.rows).toHaveLength(1)
    expect(view.unchangedCount).toBe(0)
    expect(view.rows[0]).toMatchObject({ label: 'Active', before: 'Yes', after: 'No' })
  })

  it('filters a full-snapshot diff down to the changed fields', () => {
    const view = parseChanges({
      before: {
        name: 'Full Cream Milk',
        category: 'raw_milk',
        unit: 'liter',
        unit_price: '62.00',
        cost_price: '0.00',
        is_raw_material: false,
        is_sellable: true,
        reorder_level: '15.000',
        description: 'Demo product: Full Cream Milk',
        is_active: true,
      },
      after: {
        name: 'Full Cream Milk (buffalo)',
        category: 'raw_milk',
        unit: 'liter',
        unit_price: '120',
        cost_price: '100',
        is_raw_material: true,
        is_sellable: true,
        reorder_level: '15.000',
        description: 'Demo product: Full Cream Milk',
        is_active: true,
      },
    })

    expect(view.kind).toBe('diff')
    if (view.kind !== 'diff') return
    expect(view.rows.map((r) => r.key)).toEqual([
      'name',
      'unit_price',
      'cost_price',
      'is_raw_material',
    ])
    expect(view.unchangedCount).toBe(6)
    expect(view.rows.find((r) => r.key === 'is_raw_material')).toMatchObject({
      label: 'Raw material',
      before: 'No',
      after: 'Yes',
    })
  })

  it('marks a field that exists on only one side', () => {
    const view = parseChanges({ before: { reorder_level: '15.000' }, after: { vendor: 'Acme' } })

    expect(view.kind).toBe('diff')
    if (view.kind !== 'diff') return
    const reorder = view.rows.find((r) => r.key === 'reorder_level')
    const vendor = view.rows.find((r) => r.key === 'vendor')
    expect(reorder).toMatchObject({ before: '15.000', after: '—' })
    expect(vendor).toMatchObject({ before: '—', after: 'Acme' })
  })

  it('falls back to the full snapshot when no field differs', () => {
    const view = parseChanges({ before: { role: 'staff' }, after: { role: 'staff' } })

    expect(view.kind).toBe('diff')
    if (view.kind !== 'diff') return
    expect(view.rows).toHaveLength(1)
    expect(view.rows[0].changed).toBe(false)
  })

  it('humanises a key it has no label for', () => {
    const view = parseChanges({ some_new_field: 3 })

    expect(view.kind).toBe('fields')
    if (view.kind !== 'fields') return
    expect(view.rows[0].label).toBe('Some new field')
  })
})

describe('formatValue', () => {
  it('renders null, empty and booleans readably', () => {
    expect(formatValue(null)).toBe('—')
    expect(formatValue('')).toBe('—')
    expect(formatValue(true)).toBe('Yes')
    expect(formatValue(false)).toBe('No')
    expect(formatValue(0)).toBe('0')
  })

  it('serialises nested structures', () => {
    expect(formatValue({ a: 1 })).toBe('{"a":1}')
    expect(formatValue(['x'])).toBe('["x"]')
  })
})
