import * as React from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

/**
 * Accessible confirmation dialog. When `requireReason` is set (reversals),
 * the confirm button stays disabled until a reason of `minReasonLength` is typed.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  requireReason = false,
  minReasonLength = 3,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Why is this being reversed?',
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  loading?: boolean
  requireReason?: boolean
  minReasonLength?: number
  reasonLabel?: string
  reasonPlaceholder?: string
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = React.useState('')
  const [touched, setTouched] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setReason('')
      setTouched(false)
    }
  }, [open])

  const reasonValid = !requireReason || reason.trim().length >= minReasonLength

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="sm"
        onEscapeKeyDown={(e) => loading && e.preventDefault()}
        onInteractOutside={(e) => loading && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        {requireReason ? (
          <div className="mt-4">
            <Field
              label={reasonLabel}
              htmlFor="confirm-reason"
              error={touched && !reasonValid ? `Enter at least ${minReasonLength} characters.` : undefined}
              hint={`At least ${minReasonLength} characters — recorded in the audit log.`}
            >
              <Input
                id="confirm-reason"
                autoFocus
                value={reason}
                invalid={touched && !reasonValid}
                onChange={(e) => setReason(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder={reasonPlaceholder}
              />
            </Field>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            loading={loading}
            onClick={() => {
              setTouched(true)
              if (!reasonValid) return
              onConfirm(reason.trim())
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
