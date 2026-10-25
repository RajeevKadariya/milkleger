import { Banknote, Boxes, Droplets, PackageX, TrendingUp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'

import { StatCard } from '@/components/data/stat-card'
import { EntityCell, MoneyCell } from '@/components/data/cells'
import { ErrorState } from '@/components/feedback/error-state'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useDashboard, useSales } from '@/lib/api/queries'
import { formatDate, formatQty } from '@/lib/format'
import { useMoney } from '@/lib/settings-context'
import { useLanguage } from '@/lib/i18n'

export function DashboardPage() {
  const money = useMoney()
  const { t } = useLanguage()
  const dashboard = useDashboard()
  const recentSales = useSales({ page: 1, page_size: 6 })

  if (dashboard.isError) {
    return (
      <div className="space-y-5">
        <PageHeader title="Dashboard" />
        <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
      </div>
    )
  }

  const d = dashboard.data

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {dashboard.isLoading || !d ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[6.25rem] rounded-xl" />)
        ) : (
          <>
            <StatCard
              label="Sales today"
              value={money(d.today.sales_total)}
              hint={t('{count} invoices today', { count: d.today.invoices })}
              icon={Banknote}
              tone="info"
            />
            <StatCard
              label="Gross profit today"
              value={money(d.profit.today_gross)}
              hint={t('Net {net} after expenses', { net: money(d.profit.today_net) })}
              icon={TrendingUp}
              tone="positive"
            />
            <StatCard
              label="Milk collected today"
              value={`${formatQty(d.today.milk_liters)} L`}
              hint={t('{count} collections · {cost} payable', {
                count: d.today.milk_collections,
                cost: money(d.today.milk_cost),
              })}
              icon={Droplets}
              tone="default"
            />
            <StatCard
              label="Receivables"
              value={money(d.outstanding.receivables)}
              hint="Outstanding from customers"
              icon={Wallet}
              tone="warning"
            />
            <StatCard
              label="Payables"
              value={money(d.outstanding.payables)}
              hint="Outstanding to farmers"
              icon={Wallet}
              tone="negative"
            />
            <StatCard
              label="Inventory value"
              value={money(d.inventory.stock_value)}
              hint={t('{count} products · {low} low', {
                count: d.inventory.products,
                low: d.inventory.low_stock_count,
              })}
              icon={Boxes}
              tone="default"
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Low stock</CardTitle>
            <Badge variant={d && d.inventory.low_stock_count > 0 ? 'warning' : 'neutral'}>
              {d?.inventory.low_stock_count ?? 0}
            </Badge>
          </CardHeader>
          <CardContent>
            {dashboard.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : d && d.low_stock.length > 0 ? (
              <ul className="divide-y divide-border">
                {d.low_stock.slice(0, 6).map((item) => (
                  <li key={item.product_id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-[0.8125rem] font-medium text-foreground">
                      {item.name}
                    </span>
                    <span className="tnum shrink-0 text-[0.8125rem] text-warning">
                      {formatQty(item.quantity_on_hand)} / {formatQty(item.reorder_level)} {item.unit}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={PackageX} title="Stock levels are healthy" className="py-8" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Top debtors</CardTitle>
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link to="/customers">{t('View all')}</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {dashboard.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : d && d.top_debtors.length > 0 ? (
              <ul className="divide-y divide-border">
                {d.top_debtors.slice(0, 6).map((c) => (
                  <li key={c.customer_id} className="flex items-center justify-between gap-3 py-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-[0.8125rem] font-medium text-foreground">
                        {c.name}
                      </span>
                      {c.is_over_limit ? <Badge variant="destructive">Over limit</Badge> : null}
                    </span>
                    <MoneyCell value={c.balance_due} tone="warning" />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Wallet} title="No outstanding balances" className="py-8" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Recent sales</CardTitle>
          <Button asChild variant="link" size="sm" className="h-auto p-0">
            <Link to="/sales">{t('Open sales')}</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {recentSales.isLoading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : recentSales.data && recentSales.data.items.length > 0 ? (
            <table className="w-full text-[0.8125rem]">
              <thead className="border-y border-border bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-5 py-2 text-left font-semibold">{t('Invoice')}</th>
                  <th className="px-5 py-2 text-left font-semibold">{t('Customer')}</th>
                  <th className="px-5 py-2 text-left font-semibold">{t('Date')}</th>
                  <th className="px-5 py-2 text-right font-semibold">{t('Total')}</th>
                  <th className="px-5 py-2 text-right font-semibold">{t('Balance')}</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.data.items.map((sale) => (
                  <tr key={sale.id} className="border-b border-border/70 last:border-0">
                    <td className="tnum px-5 py-2 font-medium">{sale.invoice_number}</td>
                    <td className="px-5 py-2">
                      <EntityCell primary={sale.customer_name ?? '—'} secondary={sale.sale_type} />
                    </td>
                    <td className="tnum px-5 py-2 text-muted-foreground">
                      {formatDate(sale.sale_date)}
                    </td>
                    <td className="px-5 py-2">
                      <MoneyCell value={sale.total} />
                    </td>
                    <td className="px-5 py-2">
                      <MoneyCell
                        value={sale.balance_due}
                        tone={Number(sale.balance_due) > 0 ? 'warning' : 'muted'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState icon={Banknote} title="No sales yet" className="py-10" />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
