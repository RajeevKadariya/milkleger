import * as React from 'react'

import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { translateNode, useLanguage } from '@/lib/i18n'

export interface FieldProps {
  label?: React.ReactNode
  htmlFor?: string
  error?: string
  hint?: React.ReactNode
  required?: boolean
  className?: string
  children: React.ReactNode
}

/**
 * Form field wrapper: label + control + hint/error with correct aria wiring.
 * Keeps validation presentation consistent across every form.
 */
export function Field({ label, htmlFor, error, hint, required, className, children }: FieldProps) {
  const { t } = useLanguage()
  const errorId = htmlFor ? `${htmlFor}-error` : undefined
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <Label htmlFor={htmlFor}>
          {label}
          {required ? (
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          ) : null}
        </Label>
      ) : null}
      {children}
      {error ? (
        <p id={errorId} role="alert" className="text-[0.8125rem] text-destructive">
          {t(error)}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[0.8125rem] text-muted-foreground">
          {translateNode(hint, t)}
        </p>
      ) : null}
    </div>
  )
}
