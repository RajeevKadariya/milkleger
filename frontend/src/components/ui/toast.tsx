import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react'
import { Toaster as SonnerToaster, toast } from 'sonner'

/**
 * Toast surface. Wraps Sonner so every feature uses one API and the visual
 * language (radius, borders, icons) stays consistent with the design system.
 */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      closeButton
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-success" />,
        error: <XCircle className="h-4 w-4 text-destructive" />,
        warning: <TriangleAlert className="h-4 w-4 text-warning" />,
        info: <Info className="h-4 w-4 text-info" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'group flex items-start gap-3 rounded-lg border border-border bg-card text-card-foreground shadow-overlay px-3.5 py-3',
          title: 'text-[0.8125rem] font-medium',
          description: 'text-[0.8125rem] text-muted-foreground',
          actionButton: 'rounded-md bg-primary px-2 py-1 text-2xs text-primary-foreground',
          cancelButton: 'rounded-md bg-muted px-2 py-1 text-2xs text-foreground',
          closeButton: 'border-border bg-card text-muted-foreground',
        },
      }}
    />
  )
}

export { toast }
