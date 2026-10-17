import * as React from 'react'

import { ApiError } from '@/lib/api/client'
import { toast } from '@/components/ui/toast'

export interface FormSubmitState {
  submitting: boolean
  error: string | null
  fieldErrors: Record<string, string>
  submit: (fn: () => Promise<unknown>) => Promise<boolean>
  reset: () => void
}

/**
 * Standard form submission lifecycle: loading flag, top-level error message,
 * per-field errors from the API's structured validation payload, and a toast
 * on success.
 */
export function useFormSubmit(options: {
  successMessage?: string
  onSuccess?: () => void
} = {}): FormSubmitState {
  const { successMessage, onSuccess } = options
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({})

  const reset = React.useCallback(() => {
    setError(null)
    setFieldErrors({})
  }, [])

  const submit = React.useCallback(
    async (fn: () => Promise<unknown>) => {
      setSubmitting(true)
      setError(null)
      setFieldErrors({})
      try {
        await fn()
        if (successMessage) toast.success(successMessage)
        onSuccess?.()
        return true
      } catch (err) {
        if (err instanceof ApiError) {
          setError(err.message)
          if (err.fieldErrors) setFieldErrors(err.fieldErrors)
        } else {
          setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
        }
        return false
      } finally {
        setSubmitting(false)
      }
    },
    [successMessage, onSuccess],
  )

  return { submitting, error, fieldErrors, submit, reset }
}
