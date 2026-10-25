import type { LucideIcon } from 'lucide-react'
import { Inbox } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const { t } = useLanguage()
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{translateNode(title, t)}</p>
        {description ? (
          <p className="mx-auto max-w-sm text-[0.8125rem] text-muted-foreground">
            {translateNode(description, t)}
          </p>
        ) : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  )
}
