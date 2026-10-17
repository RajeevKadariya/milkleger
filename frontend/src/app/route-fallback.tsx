import { Skeleton } from '@/components/ui/skeleton'

/**
 * Placeholder shown while a lazily-loaded chunk arrives.
 *
 * Used for the authenticated shell itself (so the login screen never pays for
 * it) and for each screen inside it. It mirrors the page rhythm — a header, a
 * row of cards, a table block — so the swap is calm rather than a blank flash.
 */
export function RouteFallback() {
  return (
    <div className="space-y-4 p-4 sm:p-6" role="status" aria-busy="true">
      <span className="sr-only">Loading screen</span>
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-80" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}
