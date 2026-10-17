import { Banknote, Factory, Milk, Receipt, TrendingUp, Wallet } from 'lucide-react'

import { MoneyCell } from '@/components/data/cells'
import { StatCard } from '@/components/data/stat-card'
import { ErrorState } from '@/components/feedback/error-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SkeletonRows } from '@/components/ui/skeleton'
import type { DateRange } from '@/lib/date-range'
import { PnlTable } from '@/features/reports/pnl-table'
import { useProfitReport, useReportSummary } from '@/lib/api/queries'
import { formatMoney, formatQty, percent, toNumber } from '@/lib/format'

const DASH = '—'

export function OverviewTab({ range }: { range: DateRange }) {
  const summary = useReportSummary(range)
  const profit = useProfitReport(range)

  if (summary.isError) {
    return <ErrorState error={summary.error} onRetry={summary.refetch} />
  }

  const s = summary.data
  const loading = summary.isLoading
  const money = (value: number | string | undefined) =>
    loading || value === undefined ? DASH : formatMoney(value)

  const grossTone = toNumber(profit.data?.gross_profit) < 0 ? 'negative' : 'positive'
  const netTone = toNumber(profit.data?.net_profit) < 0 ? 'negative' : 'positive'
  const marginHint = (value: string | undefined) =>
    profit.isLoading || value === undefined ? undefined : `${percent(value)} margin`

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Scoped hook for the KPI cards: the P&L table reuses these same labels
            ("Revenue", "Gross profit", "Net profit"), so assertions must not be
            page-wide or they become ambiguous once the report loads. */}
        <div
          data-testid="kpi-cards"
          className="grid gap-4 sm:grid-cols-2 lg:col-span-2 xl:grid-cols-3"
        >
          <StatCard
            label="Revenue"
            value={money(s?.sales_total)}
            hint={loading ? undefined : `Cost of goods ${formatMoney(s?.sales_cost)}`}
            icon={TrendingUp}
          />
          <StatCard
            label="Gross profit"
            value={money(s?.gross_profit)}
            hint={marginHint(profit.data?.gross_margin_percent)}
            icon={Wallet}
            tone={loading ? 'default' : grossTone}
          />
          <StatCard
            label="Net profit"
            value={money(s?.net_profit)}
            hint={marginHint(profit.data?.net_margin_percent)}
            icon={Banknote}
            tone={loading ? 'default' : netTone}
          />
          <StatCard
            label="Milk collected"
            value={loading ? DASH : `${formatQty(s?.milk_liters)} L`}
            hint={loading ? undefined : `${formatMoney(s?.milk_cost)} paid to farmers`}
            icon={Milk}
          />
          <StatCard
            label="Production output"
            value={loading ? DASH : formatQty(s?.production_output)}
            hint={loading ? undefined : `${s?.production_batches ?? 0} completed batches`}
            icon={Factory}
          />
          <StatCard
            label="Cash collected"
            value={money(s?.collections_total)}
            hint={loading ? undefined : `${formatMoney(s?.expenses_total)} spent`}
            icon={Receipt}
          />
        </div>

        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Profit &amp; loss</CardTitle>
            <CardDescription>
              {range.date_from} → {range.date_to}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {profit.isError ? (
              <ErrorState error={profit.error} onRetry={profit.refetch} className="border-0 bg-transparent px-0 py-4" />
            ) : profit.isLoading || !profit.data ? (
              <SkeletonRows rows={6} className="py-2" />
            ) : (
              <PnlTable report={profit.data} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBreakdown profit={profit} />
        <ProductBreakdown profit={profit} />
      </div>
    </div>
  )
}

function CategoryBreakdown({ profit }: { profit: ReturnType<typeof useProfitReport> }) {
  const rows = profit.data?.expense_by_category ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>Operating expenses by category</CardTitle>
        <CardDescription>Where the spend went in this range.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {profit.isLoading ? (
          <SkeletonRows rows={4} className="px-4 pb-4" />
        ) : rows.length === 0 ? (
          <EmptyState title="No expenses in this range" className="py-8" />
        ) : (
          <table className="w-full border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-4 py-2 text-left font-semibold">
                  Category
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  Entries
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.category_id} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2 text-foreground">{row.category_name}</td>
                  <td className="tnum px-4 py-2 text-right text-muted-foreground">{row.entries}</td>
                  <td className="px-4 py-2">
                    <MoneyCell value={row.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  )
}

function ProductBreakdown({ profit }: { profit: ReturnType<typeof useProfitReport> }) {
  const rows = profit.data?.revenue_by_product ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>Revenue by product</CardTitle>
        <CardDescription>Invoiced value per product line.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {profit.isLoading ? (
          <SkeletonRows rows={4} className="px-4 pb-4" />
        ) : rows.length === 0 ? (
          <EmptyState title="No sales in this range" className="py-8" />
        ) : (
          <table className="w-full border-collapse text-[0.8125rem]">
            <thead>
              <tr className="border-b border-border text-2xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-4 py-2 text-left font-semibold">
                  Product
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  Quantity
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.product_id} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2 text-foreground">{row.name}</td>
                  <td className="tnum px-4 py-2 text-right text-muted-foreground">
                    {formatQty(row.quantity)}
                  </td>
                  <td className="px-4 py-2">
                    <MoneyCell value={row.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  )
}
