import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[color,background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-card hover:bg-primary/90 active:bg-primary/95',
        secondary:
          'border border-border bg-card text-foreground shadow-card hover:bg-muted/70 active:bg-muted',
        outline:
          'border border-border bg-transparent text-foreground hover:bg-muted/60 active:bg-muted',
        ghost: 'text-foreground hover:bg-muted/70 active:bg-muted',
        subtle: 'bg-muted text-foreground hover:bg-muted/70',
        destructive:
          'bg-destructive text-destructive-foreground shadow-card hover:bg-destructive/90',
        success: 'bg-success text-success-foreground shadow-card hover:bg-success/90',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 rounded-md px-2.5 text-[0.8125rem]',
        default: 'h-9 px-3.5',
        lg: 'h-10 rounded-lg px-5',
        icon: 'h-9 w-9',
        'icon-sm': 'h-8 w-8',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
  ref,
) {
  const { t } = useLanguage()
  const content = translateNode(children, t)
  const ariaLabel =
    typeof props['aria-label'] === 'string' ? t(props['aria-label']) : props['aria-label']
  const title = typeof props.title === 'string' ? t(props.title) : props.title
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
      aria-label={ariaLabel}
      title={title}
    >
      {loading ? (
        <>
          <Loader2 className="animate-spin" aria-hidden />
          {content}
        </>
      ) : (
        content
      )}
    </Comp>
  )
})
