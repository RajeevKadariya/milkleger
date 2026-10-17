import { formatDate, formatMoney, toNumber } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import type { StatementLine } from '@/lib/api/types'

const KIND_TONE: Record<string, 'info' | 'success' | 'warning' | 'neutral'> = {
  opening: 'neutral',
  invoice: 'info',
  receipt: 'success',
  milk: 'info',
  payment: 'success',
}

/**
 * Ledger statement table shared by customer (receivables) and farmer (payables)
 * statements. Debit increases the balance, credit reduces it — the running
 * `balance` column is computed by the server, so the UI only formats it.
 */
export function StatementTable({
  lines,
  openingBalance,
  closingBalance,
  emptyText = 'No ledger activity in this range.',
}: {
  lines: StatementLine[]
  openingBalance?: string
  closingBalance?: string
  emptyText?: string
}) {
  const hasTotals = openingBalance !== undefined || closingBalance !== undefined

  return (
    <div className="space-y-3">
      {hasTotals ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
            <p className="text-2xs uppercase tracking-wide text-muted-foreground">Opening balance</p>
            <p className="tnum mt-0.5 text-sm font-medium text-foreground">
              {formatMoney(openingBalance ?? 0)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
            <p className="text-2xs uppercase tracking-wide text-muted-foreground">Closing balance</p>
            <p className="tnum mt-0.5 text-sm font-medium text-foreground">
              {formatMoney(closingBalance ?? 0)}
            </p>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-[0.8125rem]">
          <thead className="bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 text-left font-semibold">Date</th>
              <th className="px-3 py-2 text-left font-semibold">Description</th>
              <th className="px-3 py-2 text-right font-semibold">Debit</th>
              <th className="px-3 py-2 text-right font-semibold">Credit</th>
              <th className="px-3 py-2 text-right font-semibold">Balance</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  {emptyText}
                </td>
              </tr>
            ) : (
              lines.map((line, idx) => (
                <tr key={`${line.date}-${line.reference}-${idx}`} className="border-t border-border/70">
                  <td className="tnum whitespace-nowrap px-3 py-2">{formatDate(line.date)}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <Badge variant={KIND_TONE[line.kind] ?? 'neutral'} className="capitalize">
                        {line.kind}
                      </Badge>
                      <span className="text-foreground">{line.reference}</span>
                    </span>
                  </td>
                  <td className="tnum px-3 py-2 text-right text-foreground">
                    {toNumber(line.debit) > 0 ? formatMoney(line.debit) : '—'}
                  </td>
                  <td className="tnum px-3 py-2 text-right text-success">
                    {toNumber(line.credit) > 0 ? formatMoney(line.credit) : '—'}
                  </td>
                  <td className="tnum px-3 py-2 text-right font-medium text-foreground">
                    {formatMoney(line.balance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
