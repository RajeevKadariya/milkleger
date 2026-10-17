import { render, screen, within } from '@testing-library/react'

import { PnlTable } from '@/features/reports/pnl-table'
import { formatMoney } from '@/lib/format'
import type { ProfitReport } from '@/lib/api/types'

const REPORT: ProfitReport = {
  range: { date_from: '2026-09-17', date_to: '2026-10-16' },
  revenue: '439588.00',
  cost_of_goods: '305317.70',
  gross_profit: '134270.30',
  milk_purchase_cost: '289466.56',
  operating_expenses: '72498.49',
  net_profit: '61771.81',
  gross_margin_percent: '30.54',
  net_margin_percent: '14.05',
  expense_by_category: [],
  revenue_by_product: [],
}

describe('PnlTable', () => {
  it('renders each profit & loss line', () => {
    render(<PnlTable report={REPORT} />)

    expect(screen.getByTestId('pnl-revenue')).toHaveTextContent('Revenue')
    expect(screen.getByTestId('pnl-cogs')).toHaveTextContent('Cost of goods sold')
    expect(screen.getByTestId('pnl-gross')).toHaveTextContent('Gross profit')
    expect(screen.getByTestId('pnl-opex')).toHaveTextContent('Operating expenses')
    expect(screen.getByTestId('pnl-net')).toHaveTextContent('Net profit')
  })

  it('formats revenue and rounds margins to one decimal', () => {
    render(<PnlTable report={REPORT} />)

    expect(within(screen.getByTestId('pnl-revenue')).getByText(formatMoney('439588.00'))).toBeVisible()
    expect(screen.getByText('30.5% margin')).toBeInTheDocument()
    expect(screen.getByText('14.1% margin')).toBeInTheDocument()
  })

  it('marks a net loss in the destructive tone', () => {
    render(<PnlTable report={{ ...REPORT, net_profit: '-500.00', net_margin_percent: '-1.20' }} />)

    const value = within(screen.getByTestId('pnl-net')).getByText(formatMoney('-500.00'))
    expect(value).toHaveClass('text-destructive')
  })

  it('keeps a positive bottom line in the default tone', () => {
    render(<PnlTable report={REPORT} />)

    const value = within(screen.getByTestId('pnl-net')).getByText(formatMoney('61771.81'))
    expect(value).not.toHaveClass('text-destructive')
  })
})
