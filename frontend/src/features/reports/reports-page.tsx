import { PageHeader } from '@/components/layout/page-header'
import { DateRangeControl } from '@/components/data/date-range-control'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { REPORT_TABS, type ReportTab } from '@/features/reports/constants'
import { OverviewTab } from '@/features/reports/overview-tab'
import {
  ExpensesTab,
  ProcurementTab,
  ProductionTab,
  ProductsTab,
  SalesTab,
} from '@/features/reports/report-tabs'
import { isoDaysAgo, todayIso } from '@/lib/format'
import { rangeForPreset, repairRange, type DateRange, type RangePreset } from '@/lib/date-range'
import { usePersistentFilters } from '@/lib/table-state'

interface ReportsFilters {
  [key: string]: string
  tab: ReportTab
  preset: RangePreset
  date_from: string
  date_to: string
}

export function ReportsPage() {
  const [filters, setFilters] = usePersistentFilters<ReportsFilters>('reports', {
    tab: 'overview',
    preset: '30d',
    date_from: isoDaysAgo(29),
    date_to: todayIso(),
  })

  const range: DateRange = {
    date_from: filters.date_from,
    date_to: filters.date_to,
  }

  const handlePreset = (preset: RangePreset) => {
    if (preset === 'custom') {
      setFilters({ preset })
      return
    }
    const next = rangeForPreset(preset, range)
    setFilters({ preset, date_from: next.date_from, date_to: next.date_to })
  }

  const handleRange = (next: DateRange) => {
    const repaired = repairRange(next, range)
    setFilters({ preset: 'custom', ...repaired })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Read-only aggregates across procurement, production, sales, expenses and stock. Every table exports to CSV and honours the date window below."
      />

      <DateRangeControl
        range={range}
        preset={filters.preset}
        onPresetChange={handlePreset}
        onRangeChange={handleRange}
      />

      <Tabs
        value={filters.tab}
        onValueChange={(value) => setFilters({ tab: value as ReportTab })}
      >
        <TabsList className="h-auto flex-wrap" aria-label="Report views">
          {REPORT_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* All panes stay mounted (`forceMount`) so switching tabs is instant
            and each report is fetched once for the current window. */}
        <TabsContent value="overview" forceMount className="data-[state=inactive]:hidden">
          <OverviewTab range={range} />
        </TabsContent>
        <TabsContent value="sales" forceMount className="data-[state=inactive]:hidden">
          <SalesTab range={range} />
        </TabsContent>
        <TabsContent value="procurement" forceMount className="data-[state=inactive]:hidden">
          <ProcurementTab range={range} />
        </TabsContent>
        <TabsContent value="production" forceMount className="data-[state=inactive]:hidden">
          <ProductionTab range={range} />
        </TabsContent>
        <TabsContent value="expenses" forceMount className="data-[state=inactive]:hidden">
          <ExpensesTab range={range} />
        </TabsContent>
        <TabsContent value="products" forceMount className="data-[state=inactive]:hidden">
          <ProductsTab range={range} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
