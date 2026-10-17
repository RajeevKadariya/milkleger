import { lazy, type ComponentType } from 'react'

/**
 * Route-level code splitting for a **named** export.
 *
 * `React.lazy` only understands modules with a `default` export, while this
 * codebase deliberately uses named ones. This maps `{ SalesPage }` to a lazy
 * component without renaming anything or adding fake default exports, so the
 * import style in `router.tsx` stays readable:
 *
 * ```ts
 * const SalesPage = lazyPage(() => import('@/features/sales/sales-page'), 'SalesPage')
 * ```
 *
 * The chunk is fetched on first navigation; the `Suspense` boundary in
 * `AppLayout` keeps the sidebar and topbar mounted while it arrives.
 */
export function lazyPage<M extends Record<string, unknown>>(
  loader: () => Promise<M>,
  name: keyof M & string,
) {
  return lazy(async () => {
    const module = await loader()
    return { default: module[name] as ComponentType }
  })
}
