import type * as React from 'react'

import { Breadcrumbs } from '@/components/layout/breadcrumbs'
import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs = true,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  breadcrumbs?: boolean
  className?: string
}) {
  const { t } = useLanguage()
  return (
    <header className={cn('flex flex-col gap-3', className)}>
      {breadcrumbs ? <Breadcrumbs /> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            {translateNode(title, t)}
          </h1>
          {description ? (
            <p className="max-w-2xl text-[0.8125rem] text-muted-foreground">
              {translateNode(description, t)}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  )
}

export function SectionTitle({
  children,
  action,
  className,
}: {
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-center justify-between', className)}>
      <h2 className="text-sm font-semibold text-foreground">{children}</h2>
      {action}
    </div>
  )
}
