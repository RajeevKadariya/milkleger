import type { LucideIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: LucideIcon
  tone?: 'default' | 'positive' | 'negative' | 'warning' | 'info'
  className?: string
}) {
  const { t } = useLanguage()
  const toneClass = {
    default: 'bg-muted text-muted-foreground',
    positive: 'bg-success-muted text-success',
    negative: 'bg-destructive-muted text-destructive',
    warning: 'bg-warning-muted text-warning',
    info: 'bg-info-muted text-info',
  }[tone]

  return (
    <div className={cn('rounded-xl border border-border bg-card p-4 shadow-card', className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.8125rem] font-medium text-muted-foreground">{translateNode(label, t)}</p>
        {Icon ? (
          <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', toneClass)}>
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className="tnum mt-2 text-xl font-semibold tracking-tight text-foreground">{value}</p>
      {hint ? <p className="mt-1 text-2xs text-muted-foreground">{translateNode(hint, t)}</p> : null}
    </div>
  )
}
