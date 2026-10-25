import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'
import { formatMoney, formatQty, toNumber } from '@/lib/format'
import type { BatchStatus, DocumentStatus, MovementType } from '@/lib/api/types'

export function MoneyCell({
  value,
  currency = 'INR',
  tone = 'default',
  className,
}: {
  value: string | number | null | undefined
  currency?: string
  tone?: 'default' | 'muted' | 'positive' | 'negative' | 'warning'
  className?: string
}) {
  const toneClass = {
    default: 'text-foreground',
    muted: 'text-muted-foreground',
    positive: 'text-success',
    negative: 'text-destructive',
    warning: 'text-warning',
  }[tone]
  return (
    <span className={cn('tnum block text-right', toneClass, className)}>
      {formatMoney(value, { currency })}
    </span>
  )
}

export function QtyCell({
  value,
  unit,
  dp = 3,
  className,
}: {
  value: string | number | null | undefined
  unit?: string
  dp?: number
  className?: string
}) {
  return (
    <span className={cn('tnum inline-flex items-baseline gap-1', className)}>
      {formatQty(value, dp)}
      {unit ? <span className="text-2xs text-muted-foreground">{unit}</span> : null}
    </span>
  )
}

export function Muted({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('text-muted-foreground', className)}>{children}</span>
}

export function EntityCell({
  primary,
  secondary,
  className,
}: {
  primary: React.ReactNode
  secondary?: React.ReactNode
  className?: string
}) {
  const { t } = useLanguage()
  return (
    <div className={cn('flex flex-col leading-tight', className)}>
      <span className="font-medium text-foreground">{primary}</span>
      {secondary ? (
        <span className="text-2xs text-muted-foreground">{translateNode(secondary, t)}</span>
      ) : null}
    </div>
  )
}

const STATUS_TONE: Record<string, 'success' | 'warning' | 'destructive' | 'neutral' | 'info'> = {
  posted: 'info',
  draft: 'warning',
  completed: 'success',
  reversed: 'destructive',
  morning: 'warning',
  evening: 'info',
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={STATUS_TONE[status] ?? 'neutral'} className={cn('capitalize', className)}>
      {status.replace(/_/g, ' ')}
    </Badge>
  )
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <StatusBadge status={status} />
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  return <StatusBadge status={status} />
}

export function MovementBadge({ type }: { type: MovementType }) {
  const inflow = ['opening', 'purchase', 'production_in', 'return_in'].includes(type)
  const reversal = type === 'reversal'
  const variant = reversal ? 'warning' : inflow ? 'success' : 'neutral'
  return (
    <Badge variant={variant} className="capitalize">
      {type.replace(/_/g, ' ')}
    </Badge>
  )
}

/** Signed quantity with +/- and colour, used in the movement ledger. */
export function SignedQty({ value, unit }: { value: string | number; unit?: string }) {
  const n = toNumber(value)
  return (
    <span
      className={cn('tnum inline-flex items-baseline gap-1', n < 0 ? 'text-destructive' : 'text-success')}
    >
      {n > 0 ? '+' : ''}
      {formatQty(value, 3)}
      {unit ? <span className="text-2xs text-muted-foreground">{unit}</span> : null}
    </span>
  )
}

export function LowStockBadge() {
  return (
    <Badge variant="warning" title="At or below reorder level">
      Low
    </Badge>
  )
}
