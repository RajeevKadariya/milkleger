import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export interface SegmentedOption<T extends string> {
  value: T
  label: React.ReactNode
  icon?: React.ReactNode
  title?: string
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'default',
  className,
  'aria-label': ariaLabel,
}: {
  value: T
  onChange: (value: T) => void
  options: SegmentedOption<T>[]
  size?: 'sm' | 'default'
  className?: string
  'aria-label'?: string
}) {
  const { t } = useLanguage()
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel ? t(ariaLabel) : undefined}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={typeof opt.title === 'string' ? t(opt.title) : opt.title}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              size === 'sm' ? 'h-7 px-2 text-2xs' : 'h-8 px-2.5 text-[0.8125rem]',
              active
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {opt.icon}
            {translateNode(opt.label, t)}
          </button>
        )
      })}
    </div>
  )
}
