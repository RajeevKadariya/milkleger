import type { LucideIcon } from 'lucide-react'

import { actionIcon, actionLabel, actionTone, entityLabel } from '@/features/audit/constants'
import { parseChanges } from '@/features/audit/changes'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { AuditLog } from '@/lib/api/types'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Slide-over detail for one audit entry.
 *
 * Every field comes from the row the list already loaded, so opening the panel
 * costs no extra request. The log is append-only and immutable — there is
 * deliberately nothing to act on here.
 */
export function AuditDetailSheet({
  entry,
  onClose,
}: {
  entry: AuditLog | null
  onClose: () => void
}) {
  const open = entry !== null

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" width="max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            {entry ? <ActionGlyph icon={actionIcon(entry.action)} /> : null}
            {entry ? actionLabel(entry.action) : 'Audit entry'}
            {entry ? <Badge variant={actionTone(entry.action)}>{entry.action}</Badge> : null}
          </SheetTitle>
          <SheetDescription>
            {entry?.summary ?? 'No summary was recorded for this event.'}
          </SheetDescription>
        </SheetHeader>

        <SheetBody>
          {entry ? (
            <div className="space-y-5">
              <dl className="grid grid-cols-1 gap-3 text-[0.8125rem] sm:grid-cols-2">
                <Detail label="When" value={formatDateTime(entry.created_at)} />
                <Detail label="Actor" value={entry.actor_email ?? 'System'} />
                <Detail
                  label="Entity"
                  value={`${entityLabel(entry.entity_type)}${entry.entity_id ? ` #${entry.entity_id}` : ''}`}
                />
                <Detail label="IP address" value={entry.ip_address ?? '—'} />
                <Detail label="Event" value={`#${entry.id}`} />
              </dl>

              <ChangesSection changes={entry.changes} />
            </div>
          ) : null}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

function ChangesSection({ changes }: { changes: Record<string, unknown> | null }) {
  const view = parseChanges(changes)

  if (view.kind === 'empty') {
    return (
      <div className="rounded-lg border border-border bg-muted/20 px-3 py-4 text-center">
        <p className="text-[0.8125rem] text-muted-foreground">
          No field-level detail was recorded for this event.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <h3 className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
        {view.kind === 'diff' ? 'What changed' : 'Event detail'}
      </h3>

      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full border-collapse text-[0.8125rem]">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-2xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Field
              </th>
              {view.kind === 'diff' ? (
                <>
                  <th scope="col" className="px-3 py-2 text-left font-semibold">
                    Before
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-semibold">
                    After
                  </th>
                </>
              ) : (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Value
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row) => (
              <tr key={row.key} className="border-b border-border/70 last:border-0">
                <td className="px-3 py-2 align-top text-muted-foreground">{row.label}</td>
                {view.kind === 'diff' ? (
                  <>
                    <td className="px-3 py-2 align-top text-muted-foreground line-through decoration-border">
                      {row.before}
                    </td>
                    <td className="px-3 py-2 align-top font-medium text-foreground">{row.after}</td>
                  </>
                ) : (
                  <td className="px-3 py-2 align-top font-medium text-foreground">{row.value}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {view.kind === 'diff' && view.unchangedCount > 0 ? (
        <p className="text-2xs text-muted-foreground">
          {view.unchangedCount} other {view.unchangedCount === 1 ? 'field was' : 'fields were'}{' '}
          unchanged.
        </p>
      ) : null}

      {changes ? (
        <details className="group">
          <summary className="cursor-pointer text-2xs text-muted-foreground hover:text-foreground">
            Raw payload
          </summary>
          <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg border border-border bg-muted/30 p-3 text-2xs leading-relaxed text-foreground">
            {JSON.stringify(changes, null, 2)}
          </pre>
        </details>
      ) : null}
    </div>
  )
}

function Detail({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-foreground">{value}</dd>
    </div>
  )
}

/** Icon-as-prop, the same shape the sidebar uses for navigation glyphs. */
function ActionGlyph({ icon: Icon }: { icon: LucideIcon }) {
  return <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />
}
