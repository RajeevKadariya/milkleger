import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium leading-tight [&_svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary-muted text-primary',
        neutral: 'border-border bg-muted text-muted-foreground',
        outline: 'border-border bg-transparent text-muted-foreground',
        success: 'border-transparent bg-success-muted text-success',
        warning: 'border-transparent bg-warning-muted text-warning',
        destructive: 'border-transparent bg-destructive-muted text-destructive',
        info: 'border-transparent bg-info-muted text-info',
      },
    },
    defaultVariants: { variant: 'default' },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, children, title, ...props }: BadgeProps) {
  const { t } = useLanguage()
  return (
    <span
      className={cn(badgeVariants({ variant }), className)}
      {...props}
      title={typeof title === 'string' ? t(title) : title}
    >
      {translateNode(children, t)}
    </span>
  )
}

export { badgeVariants }
