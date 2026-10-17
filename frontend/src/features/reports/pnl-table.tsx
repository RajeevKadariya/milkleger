import * as React from 'react'

import type { ProfitReport } from '@/lib/api/types'
import { formatMoney, percent, toNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

type Emphasis = 'none' | 'subtotal' | 'total'

function PnlRow({
  label,
  value,
  hint,
  emphasis = 'none',
  negative,
  testId,
}: {
  label: React.ReactNode
  value: React.ReactNode
  hint?: React.ReactNode
  emphasis?: Emphasis
  negative?: boolean
  testId?: string
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'flex items-baseline justify-between gap-4 py-2',
        emphasis !== 'none' && 'border-t border-border',
      )}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        <span
          className={cn(
            'truncate text-[0.8125rem]',
            emphasis === 'total'
              ? 'font-semibold text-foreground'
              : emphasis === 'subtotal'
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
          )}
        >
          {label}
        </span>
        {hint ? <span className="shrink-0 text-2xs text-muted-foreground">{hint}</span> : null}
      </div>
      <span
        className={cn(
          'tnum shrink-0 text-right',
          emphasis === 'total'
            ? 'text-base font-semibold'
            : emphasis === 'subtotal'
              ? 'font-medium'
              : '',
          negative ? 'text-destructive' : 'text-foreground',
        )}
      >
        {value}
      </span>
    </div>
  )
}

/**
 * Profit & loss statement for a date range. Purely presentational: it renders
 * whatever the `/reports/profit` aggregate returns, with no interpretation.
 */
export function PnlTable({ report, className }: { report: ProfitReport; className?: string }) {
  const grossNegative = toNumber(report.gross_profit) < 0
  const netNegative = toNumber(report.net_profit) < 0

  return (
    <div className={cn('space-y-0', className)} data-testid="pnl-table">
      <PnlRow
        label="Revenue"
        hint="invoiced sales"
        value={formatMoney(report.revenue)}
        testId="pnl-revenue"
      />
      <PnlRow
        label="Cost of goods sold"
        value={`−${formatMoney(report.cost_of_goods)}`}
        testId="pnl-cogs"
      />
      <PnlRow
        label="Gross profit"
        hint={`${percent(report.gross_margin_percent)} margin`}
        value={formatMoney(report.gross_profit)}
        emphasis="subtotal"
        negative={grossNegative}
        testId="pnl-gross"
      />
      <PnlRow label="Milk purchase cost" value={formatMoney(report.milk_purchase_cost)} testId="pnl-milk" />
      <PnlRow
        label="Operating expenses"
        value={`−${formatMoney(report.operating_expenses)}`}
        testId="pnl-opex"
      />
      <PnlRow
        label="Net profit"
        hint={`${percent(report.net_margin_percent)} margin`}
        value={formatMoney(report.net_profit)}
        emphasis="total"
        negative={netNegative}
        testId="pnl-net"
      />
    </div>
  )
}
