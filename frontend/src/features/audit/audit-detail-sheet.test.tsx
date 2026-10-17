import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { AuditDetailSheet } from '@/features/audit/audit-detail-sheet'
import type { AuditLog } from '@/lib/api/types'

/**
 * The detail panel is the only place the raw `changes` payload is shown, and it
 * has to render three different shapes: no payload, a flat event record, and a
 * before/after diff. The fixtures are verbatim rows from the live
 * `GET /audit-logs` endpoint, so a backend change in payload shape surfaces
 * here rather than in production.
 */
const ENTRY: AuditLog = {
  id: 1738,
  actor_id: 1,
  actor_email: 'admin@milkleger.app',
  action: 'auth.login',
  entity_type: 'user',
  entity_id: '1',
  summary: 'admin@milkleger.app signed in',
  changes: null,
  ip_address: '127.0.0.1',
  created_at: '2026-10-16T05:22:44',
}

function renderSheet(entry: Partial<AuditLog>) {
  render(<AuditDetailSheet entry={{ ...ENTRY, ...entry }} onClose={vi.fn()} />)
  return screen.getByRole('dialog')
}

describe('AuditDetailSheet', () => {
  it('shows the resolved details of a sign-in with no payload', () => {
    const sheet = renderSheet({})

    expect(within(sheet).getByText('Signed in')).toBeInTheDocument()
    // The machine code stays visible so the entry can be matched against logs.
    expect(within(sheet).getByText('auth.login')).toBeInTheDocument()
    expect(within(sheet).getByText('admin@milkleger.app')).toBeInTheDocument()
    expect(within(sheet).getByText('User #1')).toBeInTheDocument()
    expect(within(sheet).getByText('127.0.0.1')).toBeInTheDocument()
    expect(within(sheet).getByText('#1738')).toBeInTheDocument()
    expect(
      within(sheet).getByText('No field-level detail was recorded for this event.'),
    ).toBeInTheDocument()
  })

  it('renders a flat event payload as labelled fields', () => {
    const sheet = renderSheet({
      action: 'inventory.adjust',
      entity_type: 'product',
      entity_id: '1',
      summary: 'adjustment 1.000 liter of Raw Milk (procured): E2E inventory probe undo',
      changes: {
        quantity_delta: '1.000',
        balance_after: '51.628',
        reason: 'E2E inventory probe undo',
        movement_type: 'adjustment',
      },
    })

    expect(within(sheet).getByText('Event detail')).toBeInTheDocument()
    expect(within(sheet).getByText('Quantity change')).toBeInTheDocument()
    expect(within(sheet).getByText('Balance after')).toBeInTheDocument()
    expect(within(sheet).getByText('E2E inventory probe undo')).toBeInTheDocument()
    // Unknown keys still get a readable label rather than the raw snake_case.
    expect(within(sheet).getByText('Movement type')).toBeInTheDocument()
  })

  it('renders a scalar diff (setting.update) as one before → after row', () => {
    const sheet = renderSheet({
      action: 'setting.update',
      entity_type: 'app_setting',
      entity_id: 'business_name',
      summary: "Set business_name to 'panchamrit Dudh Dairy'",
      changes: { before: 'ZZ-QA Dairy 1792126578007', after: 'panchamrit Dudh Dairy' },
    })

    expect(within(sheet).getByText('What changed')).toBeInTheDocument()
    const row = within(sheet).getAllByRole('row')[1]
    expect(within(row).getByText('Value')).toBeInTheDocument()
    expect(within(row).getByText('ZZ-QA Dairy 1792126578007')).toBeInTheDocument()
    expect(within(row).getByText('panchamrit Dudh Dairy')).toBeInTheDocument()
  })

  it('shows only the changed fields of a snapshot diff', () => {
    const sheet = renderSheet({
      action: 'product.update',
      entity_type: 'product',
      entity_id: '2',
      summary: 'Updated product Full Cream Milk (buffalo)',
      changes: {
        before: {
          name: 'Full Cream Milk',
          unit: 'liter',
          unit_price: '62.00',
          is_sellable: true,
        },
        after: {
          name: 'Full Cream Milk (buffalo)',
          unit: 'liter',
          unit_price: '120',
          is_sellable: true,
        },
      },
    })

    expect(within(sheet).getByText('What changed')).toBeInTheDocument()
    // Two rows changed, two did not — only the changed ones are listed.
    const rows = within(sheet).getAllByRole('row')
    expect(rows).toHaveLength(3) // header + name + unit price
    expect(within(sheet).getByText('Full Cream Milk (buffalo)')).toBeInTheDocument()
    expect(
      within(sheet).getByText('2 other fields were unchanged.'),
    ).toBeInTheDocument()
    expect(within(sheet).getByText('Raw payload')).toBeInTheDocument()
  })

  it('names the actor as System when the account has gone', () => {
    const sheet = renderSheet({ actor_id: null, actor_email: null })

    expect(within(sheet).getByText('System')).toBeInTheDocument()
  })

  it('degrades an unmapped action code to a readable label', () => {
    const sheet = renderSheet({ action: 'mystery.thing_happened' })

    expect(within(sheet).getByText('Mystery thing happened')).toBeInTheDocument()
    expect(within(sheet).getByText('mystery.thing_happened')).toBeInTheDocument()
  })
})
