export type ReportTab = 'overview' | 'sales' | 'procurement' | 'production' | 'expenses' | 'products'

export const REPORT_TABS: { value: ReportTab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'sales', label: 'Sales' },
  { value: 'procurement', label: 'Procurement' },
  { value: 'production', label: 'Production' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'products', label: 'Products' },
]

/** Stable empty array so table row identity does not churn between renders. */
export const EMPTY_ROWS: never[] = []
