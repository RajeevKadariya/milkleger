import type { Column, ColumnDef } from '@tanstack/react-table'
import * as React from 'react'

import { EntityCell, MoneyCell, QtyCell } from '@/components/data/cells'
import { DataTableColumnHeader } from '@/components/data/data-table'
import { EMPTY_ROWS } from '@/features/reports/constants'
import { ReportExportButton } from '@/features/reports/export-button'
import type { DateRange } from '@/lib/date-range'
import { ReportTable } from '@/features/reports/report-table'
import {
  useReportCollections,
  useReportExpenses,
  useReportProduction,
  useReportProducts,
  useReportSales,
} from '@/lib/api/queries'
import type {
  ExpenseReportRow,
  MilkReportRow,
  ProductBreakdownRow,
  ProductionReportRow,
  SalesReportRow,
} from '@/lib/api/types'
import { formatDate, toNumber } from '@/lib/format'

type Num = number | string | null | undefined

function sum<T>(rows: T[], pick: (row: T) => Num): number {
  return rows.reduce((acc, row) => acc + toNumber(pick(row)), 0)
}

function RightQty({ value, dp = 3 }: { value: Num; dp?: number }) {
  return (
    <div className="flex justify-end">
      <QtyCell value={value} dp={dp} />
    </div>
  )
}

function RightNum({ value }: { value: Num }) {
  return <span className="tnum block text-right">{toNumber(value).toLocaleString()}</span>
}

function NumHeader<T>({ column, title }: { column: Column<T, unknown>; title: string }) {
  return <DataTableColumnHeader column={column} title={title} align="right" />
}

function ProfitCell({ value }: { value: Num }) {
  return <MoneyCell value={value} tone={toNumber(value) < 0 ? 'negative' : 'default'} />
}

/* -------------------------------------------------------------------------- */
/* Procurement — milk collected per farmer per day                            */
/* -------------------------------------------------------------------------- */

export function ProcurementTab({ range }: { range: DateRange }) {
  const query = useReportCollections(range)
  const rows = query.data ?? EMPTY_ROWS

  const columns = React.useMemo<ColumnDef<MilkReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.date)}</span>
        ),
      },
      {
        accessorKey: 'farmer_name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Farmer" />,
        cell: ({ row }) => (
          <EntityCell primary={row.original.farmer_name} secondary={`#${row.original.farmer_id}`} />
        ),
      },
      {
        id: 'morning_liters',
        accessorFn: (row) => toNumber(row.morning_liters),
        header: ({ column }) => <NumHeader column={column} title="Morning L" />,
        cell: ({ row }) => <RightQty value={row.original.morning_liters} />,
      },
      {
        id: 'evening_liters',
        accessorFn: (row) => toNumber(row.evening_liters),
        header: ({ column }) => <NumHeader column={column} title="Evening L" />,
        cell: ({ row }) => <RightQty value={row.original.evening_liters} />,
      },
      {
        id: 'total_liters',
        accessorFn: (row) => toNumber(row.total_liters),
        header: ({ column }) => <NumHeader column={column} title="Total L" />,
        cell: ({ row }) => <RightQty value={row.original.total_liters} />,
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => <NumHeader column={column} title="Amount" />,
        cell: ({ row }) => <MoneyCell value={row.original.amount} />,
      },
    ],
    [],
  )

  return (
    <ReportTable<MilkReportRow>
      tableId="report-procurement"
      caption="Milk collected by farmer and day"
      columns={columns}
      rows={rows}
      initialSorting={[{ id: 'date', desc: true }]}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      isError={query.isError}
      error={query.error}
      onRetry={query.refetch}
      emptyTitle="No collections in this range"
      emptyDescription="Milk collections logged in the selected window will appear here."
      toolbar={<ReportExportButton kind="collections" params={range} disabled={rows.length === 0} />}
      totals={(list) => ({
        total_liters: <RightQty value={sum(list, (r) => r.total_liters)} />,
        amount: <MoneyCell value={sum(list, (r) => r.amount)} className="font-semibold" />,
      })}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* Sales — invoiced sales per day                                             */
/* -------------------------------------------------------------------------- */

export function SalesTab({ range }: { range: DateRange }) {
  const query = useReportSales(range)
  const rows = query.data ?? EMPTY_ROWS

  const columns = React.useMemo<ColumnDef<SalesReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.date)}</span>
        ),
      },
      {
        id: 'invoices',
        accessorFn: (row) => row.invoices,
        header: ({ column }) => <NumHeader column={column} title="Invoices" />,
        cell: ({ row }) => <RightNum value={row.original.invoices} />,
      },
      {
        id: 'quantity',
        accessorFn: (row) => toNumber(row.quantity),
        header: ({ column }) => <NumHeader column={column} title="Quantity" />,
        cell: ({ row }) => <RightQty value={row.original.quantity} />,
      },
      {
        id: 'subtotal',
        accessorFn: (row) => toNumber(row.subtotal),
        header: ({ column }) => <NumHeader column={column} title="Subtotal" />,
        cell: ({ row }) => <MoneyCell value={row.original.subtotal} tone="muted" />,
      },
      {
        id: 'discount',
        accessorFn: (row) => toNumber(row.discount),
        header: ({ column }) => <NumHeader column={column} title="Discount" />,
        cell: ({ row }) => <MoneyCell value={row.original.discount} tone="muted" />,
      },
      {
        id: 'total',
        accessorFn: (row) => toNumber(row.total),
        header: ({ column }) => <NumHeader column={column} title="Total" />,
        cell: ({ row }) => <MoneyCell value={row.original.total} />,
      },
      {
        id: 'cost',
        accessorFn: (row) => toNumber(row.cost),
        header: ({ column }) => <NumHeader column={column} title="Cost" />,
        cell: ({ row }) => <MoneyCell value={row.original.cost} tone="muted" />,
      },
      {
        id: 'profit',
        accessorFn: (row) => toNumber(row.profit),
        header: ({ column }) => <NumHeader column={column} title="Profit" />,
        cell: ({ row }) => <ProfitCell value={row.original.profit} />,
      },
    ],
    [],
  )

  return (
    <ReportTable<SalesReportRow>
      tableId="report-sales"
      caption="Invoiced sales by day"
      columns={columns}
      rows={rows}
      initialSorting={[{ id: 'date', desc: true }]}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      isError={query.isError}
      error={query.error}
      onRetry={query.refetch}
      emptyTitle="No sales in this range"
      emptyDescription="Invoices raised in the selected window will appear here."
      toolbar={<ReportExportButton kind="sales" params={range} disabled={rows.length === 0} />}
      totals={(list) => ({
        invoices: <RightNum value={sum(list, (r) => r.invoices)} />,
        quantity: <RightQty value={sum(list, (r) => r.quantity)} />,
        subtotal: <MoneyCell value={sum(list, (r) => r.subtotal)} tone="muted" />,
        discount: <MoneyCell value={sum(list, (r) => r.discount)} tone="muted" />,
        total: <MoneyCell value={sum(list, (r) => r.total)} className="font-semibold" />,
        cost: <MoneyCell value={sum(list, (r) => r.cost)} tone="muted" />,
        profit: <MoneyCell value={sum(list, (r) => r.profit)} className="font-semibold" />,
      })}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* Production — batches per day                                               */
/* -------------------------------------------------------------------------- */

export function ProductionTab({ range }: { range: DateRange }) {
  const query = useReportProduction(range)
  const rows = query.data ?? EMPTY_ROWS

  const columns = React.useMemo<ColumnDef<ProductionReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'date',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap">{formatDate(row.original.date)}</span>
        ),
      },
      {
        id: 'batches',
        accessorFn: (row) => row.batches,
        header: ({ column }) => <NumHeader column={column} title="Batches" />,
        cell: ({ row }) => <RightNum value={row.original.batches} />,
      },
      {
        id: 'input_quantity',
        accessorFn: (row) => toNumber(row.input_quantity),
        header: ({ column }) => <NumHeader column={column} title="Input" />,
        cell: ({ row }) => <RightQty value={row.original.input_quantity} />,
      },
      {
        id: 'output_quantity',
        accessorFn: (row) => toNumber(row.output_quantity),
        header: ({ column }) => <NumHeader column={column} title="Output" />,
        cell: ({ row }) => <RightQty value={row.original.output_quantity} />,
      },
      {
        id: 'waste_quantity',
        accessorFn: (row) => toNumber(row.waste_quantity),
        header: ({ column }) => <NumHeader column={column} title="Waste" />,
        cell: ({ row }) => <RightQty value={row.original.waste_quantity} />,
      },
      {
        id: 'cost',
        accessorFn: (row) => toNumber(row.cost),
        header: ({ column }) => <NumHeader column={column} title="Cost" />,
        cell: ({ row }) => <MoneyCell value={row.original.cost} />,
      },
    ],
    [],
  )

  return (
    <ReportTable<ProductionReportRow>
      tableId="report-production"
      caption="Completed production batches by day"
      columns={columns}
      rows={rows}
      initialSorting={[{ id: 'date', desc: true }]}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      isError={query.isError}
      error={query.error}
      onRetry={query.refetch}
      emptyTitle="No production in this range"
      emptyDescription="Completed batches in the selected window will appear here."
      toolbar={<ReportExportButton kind="production" params={range} disabled={rows.length === 0} />}
      totals={(list) => ({
        batches: <RightNum value={sum(list, (r) => r.batches)} />,
        input_quantity: <RightQty value={sum(list, (r) => r.input_quantity)} />,
        output_quantity: <RightQty value={sum(list, (r) => r.output_quantity)} />,
        waste_quantity: <RightQty value={sum(list, (r) => r.waste_quantity)} />,
        cost: <MoneyCell value={sum(list, (r) => r.cost)} className="font-semibold" />,
      })}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* Expenses — spend per category                                              */
/* -------------------------------------------------------------------------- */

export function ExpensesTab({ range }: { range: DateRange }) {
  const query = useReportExpenses(range)
  const rows = query.data ?? EMPTY_ROWS

  const columns = React.useMemo<ColumnDef<ExpenseReportRow, unknown>[]>(
    () => [
      {
        accessorKey: 'category_name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />,
        cell: ({ row }) => <span className="text-foreground">{row.original.category_name}</span>,
      },
      {
        id: 'entries',
        accessorFn: (row) => row.entries,
        header: ({ column }) => <NumHeader column={column} title="Entries" />,
        cell: ({ row }) => <RightNum value={row.original.entries} />,
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => <NumHeader column={column} title="Amount" />,
        cell: ({ row }) => <MoneyCell value={row.original.amount} />,
      },
    ],
    [],
  )

  return (
    <ReportTable<ExpenseReportRow>
      tableId="report-expenses"
      caption="Operating expenses by category"
      columns={columns}
      rows={rows}
      initialSorting={[{ id: 'amount', desc: true }]}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      isError={query.isError}
      error={query.error}
      onRetry={query.refetch}
      emptyTitle="No expenses in this range"
      emptyDescription="Reversed entries are excluded from this report."
      toolbar={<ReportExportButton kind="expenses" params={range} disabled={rows.length === 0} />}
      totals={(list) => ({
        entries: <RightNum value={sum(list, (r) => r.entries)} />,
        amount: <MoneyCell value={sum(list, (r) => r.amount)} className="font-semibold" />,
      })}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* Products — revenue, cost and profit per product                            */
/* -------------------------------------------------------------------------- */

export function ProductsTab({ range }: { range: DateRange }) {
  const query = useReportProducts(range)
  const rows = query.data ?? EMPTY_ROWS

  const columns = React.useMemo<ColumnDef<ProductBreakdownRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Product" />,
        cell: ({ row }) => (
          <EntityCell primary={row.original.name} secondary={row.original.sku} />
        ),
      },
      {
        id: 'quantity',
        accessorFn: (row) => toNumber(row.quantity),
        header: ({ column }) => <NumHeader column={column} title="Quantity" />,
        cell: ({ row }) => <RightQty value={row.original.quantity} />,
      },
      {
        id: 'amount',
        accessorFn: (row) => toNumber(row.amount),
        header: ({ column }) => <NumHeader column={column} title="Revenue" />,
        cell: ({ row }) => <MoneyCell value={row.original.amount} />,
      },
      {
        id: 'cost',
        accessorFn: (row) => toNumber(row.cost),
        header: ({ column }) => <NumHeader column={column} title="Cost" />,
        cell: ({ row }) => <MoneyCell value={row.original.cost} tone="muted" />,
      },
      {
        id: 'profit',
        accessorFn: (row) => toNumber(row.profit),
        header: ({ column }) => <NumHeader column={column} title="Profit" />,
        cell: ({ row }) => <ProfitCell value={row.original.profit} />,
      },
    ],
    [],
  )

  return (
    <ReportTable<ProductBreakdownRow>
      tableId="report-products"
      caption="Sales, cost and profit per product"
      columns={columns}
      rows={rows}
      initialSorting={[{ id: 'profit', desc: true }]}
      isLoading={query.isLoading}
      isFetching={query.isFetching}
      isError={query.isError}
      error={query.error}
      onRetry={query.refetch}
      emptyTitle="No product activity in this range"
      emptyDescription="Products sold in the selected window will appear here."
      toolbar={<ReportExportButton kind="products" params={range} disabled={rows.length === 0} />}
      totals={(list) => ({
        quantity: <RightQty value={sum(list, (r) => r.quantity)} />,
        amount: <MoneyCell value={sum(list, (r) => r.amount)} className="font-semibold" />,
        cost: <MoneyCell value={sum(list, (r) => r.cost)} tone="muted" />,
        profit: <MoneyCell value={sum(list, (r) => r.profit)} className="font-semibold" />,
      })}
    />
  )
}
