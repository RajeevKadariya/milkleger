import { render, screen } from '@testing-library/react'

import { StatementTable } from '@/features/directory/statement-table'
import type { StatementLine } from '@/lib/api/types'

const LINES: StatementLine[] = [
  {
    date: '2026-10-01',
    kind: 'opening',
    reference: 'Opening balance',
    debit: '0.00',
    credit: '0.00',
    balance: '500.00',
  },
  {
    date: '2026-10-02',
    kind: 'invoice',
    reference: 'Invoice INV-1',
    debit: '1200.00',
    credit: '0.00',
    balance: '1700.00',
  },
  {
    date: '2026-10-03',
    kind: 'receipt',
    reference: 'Receipt RCP-1',
    debit: '0.00',
    credit: '200.00',
    balance: '1500.00',
  },
]

describe('StatementTable', () => {
  it('renders ledger lines with debit, credit and running balance', () => {
    render(<StatementTable lines={LINES} openingBalance="500.00" closingBalance="1500.00" />)

    expect(screen.getByText('Invoice INV-1')).toBeInTheDocument()
    expect(screen.getByText('Receipt RCP-1')).toBeInTheDocument()
    // Debit only on the invoice row; credit only on the receipt row.
    expect(screen.getByText('₹1,200.00')).toBeInTheDocument()
    expect(screen.getByText('₹200.00')).toBeInTheDocument()
    // Closing balance appears both in the summary and as the final running balance.
    expect(screen.getAllByText('₹1,500.00').length).toBeGreaterThan(0)
  })

  it('shows opening and closing balance totals when provided', () => {
    render(<StatementTable lines={LINES} openingBalance="500.00" closingBalance="1500.00" />)

    // "Opening balance" also labels the opening ledger line, so allow repeats.
    expect(screen.getAllByText('Opening balance').length).toBeGreaterThan(0)
    expect(screen.getByText('Closing balance')).toBeInTheDocument()
    expect(screen.getAllByText('₹500.00').length).toBeGreaterThan(0)
  })

  it('renders an empty state when there are no lines', () => {
    render(<StatementTable lines={[]} />)
    expect(screen.getByText('No ledger activity in this range.')).toBeInTheDocument()
  })
})
