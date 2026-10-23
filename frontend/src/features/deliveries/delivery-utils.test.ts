import { beforeEach, describe, expect, it } from 'vitest'

import type { DeliveryPreviewRow } from '@/lib/api/types'

import {
  buildLines,
  clearDraft,
  defaultShift,
  draftHasChanges,
  draftKey,
  formatUnitTotals,
  lineKey,
  loadDraft,
  makeExtraRow,
  saveDraft,
  summarise,
  toItemInputs,
  validateLines,
} from './delivery-utils'

function row(overrides: Partial<DeliveryPreviewRow> = {}): DeliveryPreviewRow {
  return {
    profile_id: 1,
    customer_id: 1,
    customer_name: 'Ram',
    customer_code: 'C-0001',
    phone: null,
    product_id: 1,
    product_name: 'Full Cream Milk',
    product_unit: 'liter',
    usual_quantity: '2.000',
    quantity: '2.000',
    unit_price: '62.00',
    amount: '124.00',
    is_skipped: false,
    notes: null,
    ...overrides,
  }
}

const RAM = row()
const SITA = row({
  profile_id: 2,
  customer_id: 2,
  customer_name: 'Sita',
  customer_code: 'C-0002',
  usual_quantity: '1.000',
  quantity: '1.000',
  amount: '62.00',
})
const HARI = row({
  profile_id: 3,
  customer_id: 3,
  customer_name: 'Hari',
  customer_code: 'C-0003',
  usual_quantity: '3.000',
  quantity: '3.000',
  amount: '186.00',
})

const CURD_CUSTOMER = { id: 1, name: 'Ram', code: 'C-0001', phone: null }
const CURD_PRODUCT = {
  id: 4,
  name: 'Curd',
  unit: 'kilogram' as const,
  unit_price: '95.00',
}

function curdExtra(quantity = '0.500') {
  return makeExtraRow(
    { customer_id: 1, product_id: 4, quantity, notes: '' },
    CURD_CUSTOMER,
    CURD_PRODUCT,
  )
}

describe('daily delivery register maths', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('pre-fills every row with the saved usual quantity and price', () => {
    const lines = buildLines([RAM, SITA, HARI])

    expect(lines.map((line) => line.quantityInput)).toEqual(['2', '1', '3'])
    expect(lines.map((line) => line.amountValue)).toEqual([124, 62, 186])
    expect(lines.every((line) => !line.changed)).toBe(true)
    expect(summarise(lines)).toMatchObject({
      customers: 3,
      deliveredCustomers: 3,
      deliveredItems: 3,
      byUnit: [{ unit: 'liter', quantity: 6 }],
      revenue: 372,
      changed: 0,
    })
  })

  it('recalculates only the edited product (the brief’s 6.5 L example)', () => {
    const lines = buildLines([RAM, SITA, HARI], {
      p2: { quantity: '1.5', skipped: false, notes: '' },
    })
    const summary = summarise(lines)

    expect(lines[0].quantityInput).toBe('2')
    expect(lines[2].quantityInput).toBe('3')
    expect(lines[1]).toMatchObject({ quantityInput: '1.5', amountValue: 93, changed: true })
    expect(summary).toMatchObject({
      customers: 3,
      deliveredCustomers: 3,
      deliveredItems: 3,
      changed: 1,
      byUnit: [{ unit: 'liter', quantity: 6.5 }],
      revenue: 403,
    })
  })

  it('treats a skipped delivery as zero litres and zero money', () => {
    const lines = buildLines([RAM, SITA, HARI], {
      p3: { quantity: '3', skipped: true, notes: 'Shop closed' },
    })
    const summary = summarise(lines)

    expect(lines[2]).toMatchObject({ skipped: true, amountValue: 0, changed: false })
    expect(summary).toMatchObject({
      customers: 3,
      deliveredCustomers: 2,
      skippedCustomers: 1,
      deliveredItems: 2,
      skippedItems: 1,
      byUnit: [{ unit: 'liter', quantity: 3 }],
      revenue: 186,
    })
  })

  it('keeps 3-decimal quantities exact in the totals', () => {
    const lines = buildLines(
      [row({ usual_quantity: '0.500', quantity: '0.500', unit_price: '100.00' })],
      { p1: { quantity: '1.250', skipped: false, notes: '' } },
    )
    expect(summarise(lines).byUnit).toEqual([{ unit: 'liter', quantity: 1.25 }])
    expect(summarise(lines).revenue).toBe(125)
  })

  it('keeps a customer with two products as one customer but two items', () => {
    const curd = row({
      profile_id: 4,
      product_id: 4,
      product_name: 'Curd',
      product_unit: 'kilogram',
      usual_quantity: '0.500',
      quantity: '0.500',
      unit_price: '95.00',
      amount: '47.50',
    })
    const summary = summarise(buildLines([RAM, curd]))

    expect(summary).toMatchObject({
      customers: 1,
      deliveredCustomers: 1,
      items: 2,
      deliveredItems: 2,
    })
    expect(summary.byUnit).toEqual([
      { unit: 'liter', quantity: 2 },
      { unit: 'kilogram', quantity: 0.5 },
    ])
    expect(summary.revenue).toBe(171.5)
    expect(formatUnitTotals(summary.byUnit)).toBe('2 L · 0.5 kg')
  })

  it('treats a one-off product as an extra line, never a usual quantity', () => {
    const lines = buildLines([RAM, curdExtra()])
    const extra = lines[1]

    expect(extra).toMatchObject({
      key: 'x1:4',
      profile_id: null,
      isExtra: true,
      quantityInput: '0.5',
      amountValue: 47.5,
      changed: false,
    })
    expect(summarise(lines)).toMatchObject({
      customers: 1,
      items: 2,
      extras: 1,
      deliveredItems: 2,
      revenue: 171.5,
    })
    expect(toItemInputs(lines)[1]).toEqual({
      customer_id: 1,
      profile_id: null,
      product_id: 4,
      quantity: '0.5',
      is_skipped: false,
      notes: undefined,
    })
  })

  it('keys lines by profile or by customer + product for extras', () => {
    expect(lineKey(RAM)).toBe('p1')
    expect(lineKey(curdExtra())).toBe('x1:4')
  })

  it('rejects zero, negative and non-numeric quantities unless the row is skipped', () => {
    expect(validateLines(buildLines([RAM], { p1: { quantity: '0', skipped: false, notes: '' } }))).toContain(
      'Ram',
    )
    expect(
      validateLines(buildLines([RAM], { p1: { quantity: '-1', skipped: false, notes: '' } })),
    ).toContain('greater than 0')
    expect(
      validateLines(buildLines([RAM], { p1: { quantity: 'abc', skipped: false, notes: '' } })),
    ).toContain('greater than 0')
    expect(validateLines(buildLines([RAM], { p1: { quantity: '0', skipped: true, notes: '' } }))).toBeNull()
  })

  it('tells the user to remove an invalid extra instead of skipping it', () => {
    const message = validateLines(
      buildLines([curdExtra('0')], {}),
    )
    expect(message).toContain('Curd')
    expect(message).toContain('remove the extra product')
  })

  it('sends skipped rows as quantity zero so the API can store the row', () => {
    const lines = buildLines([RAM, SITA], {
      p2: { quantity: '1', skipped: true, notes: '  holiday  ' },
    })
    expect(toItemInputs(lines)).toEqual([
      {
        customer_id: 1,
        profile_id: 1,
        product_id: 1,
        quantity: '2',
        is_skipped: false,
        notes: undefined,
      },
      {
        customer_id: 2,
        profile_id: 2,
        product_id: 1,
        quantity: '0',
        is_skipped: true,
        notes: 'holiday',
      },
    ])
  })

  it('round-trips edits and extras in a draft and clears it', () => {
    const key = draftKey('2026-10-23', 'morning')
    const extras = [{ customer_id: 1, product_id: 4, quantity: '0.5', notes: '' }]
    saveDraft(key, { p2: { quantity: '1.5', skipped: false, notes: '' } }, extras)

    const draft = loadDraft(key)
    expect(draft?.edits.p2.quantity).toBe('1.5')
    expect(draft?.extras).toEqual(extras)
    expect(draft?.savedAt).toBeTruthy()
    expect(draftHasChanges(draft)).toBe(true)

    clearDraft(key)
    expect(loadDraft(key)).toBeNull()
  })

  it('keeps a draft that only contains an extra product', () => {
    const key = draftKey('2026-10-23', 'morning')
    saveDraft(key, {}, [{ customer_id: 1, product_id: 4, quantity: '0.5', notes: '' }])
    expect(loadDraft(key)?.extras).toHaveLength(1)
  })

  it('removes the draft when the last edit is cleared', () => {
    const key = draftKey('2026-10-23', 'morning')
    saveDraft(key, { p2: { quantity: '1.5', skipped: false, notes: '' } })
    saveDraft(key, {}, [])
    expect(loadDraft(key)).toBeNull()
    expect(draftHasChanges(null)).toBe(false)
  })

  it('ignores a malformed extra in an old draft', () => {
    const key = draftKey('2026-10-23', 'morning')
    window.localStorage.setItem(
      key,
      JSON.stringify({ savedAt: 'x', edits: {}, extras: [{ customer_id: 'bad' }] }),
    )
    expect(loadDraft(key)?.extras).toEqual([])
  })

  it('defaults the shift from the clock', () => {
    expect(defaultShift(new Date('2026-10-23T08:30:00'))).toBe('morning')
    expect(defaultShift(new Date('2026-10-23T11:59:00'))).toBe('morning')
    expect(defaultShift(new Date('2026-10-23T12:00:00'))).toBe('evening')
    expect(defaultShift(new Date('2026-10-23T18:00:00'))).toBe('evening')
  })
})
