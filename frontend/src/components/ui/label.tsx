import * as LabelPrimitive from '@radix-ui/react-label'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export const Label = React.forwardRef<
  React.ComponentRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(function Label({ className, children, ...props }, ref) {
  const { t } = useLanguage()
  return (
    <LabelPrimitive.Root
      ref={ref}
      className={cn(
        'text-[0.8125rem] font-medium leading-none text-foreground',
        'peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
      {...props}
    >
      {translateNode(children, t)}
    </LabelPrimitive.Root>
  )
})
