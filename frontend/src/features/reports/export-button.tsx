import { Download } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import type { QueryValue } from '@/lib/api/client'
import { reportsApi } from '@/lib/api/resources'
import type { ReportExportKind } from '@/lib/api/types'
import { saveBlob } from '@/lib/download'

/**
 * Download a report as CSV. The export endpoints are authenticated, so the file
 * is fetched with the bearer token and saved as a blob rather than linked
 * directly.
 */
export function ReportExportButton({
  kind,
  params,
  disabled,
}: {
  kind: ReportExportKind
  params: Record<string, QueryValue>
  disabled?: boolean
}) {
  const [pending, setPending] = React.useState(false)

  return (
    <Button
      variant="outline"
      size="sm"
      loading={pending}
      disabled={disabled}
      onClick={async () => {
        setPending(true)
        try {
          const { blob, filename } = await reportsApi.download(kind, params)
          saveBlob(blob, filename ?? `${kind}.csv`)
          toast.success('Export ready', { description: filename ?? `${kind}.csv` })
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Export failed')
        } finally {
          setPending(false)
        }
      }}
    >
      <Download />
      Export CSV
    </Button>
  )
}
