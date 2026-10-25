import * as React from 'react'

import { prefsStore } from '@/lib/prefs'

export interface TableState {
  sorting: Array<{ id: string; desc: boolean }>
  visibility: Record<string, boolean>
  pageSize: number
}

const DEFAULT: TableState = { sorting: [], visibility: {}, pageSize: 25 }

/** Read persisted table state (sorting / column visibility / page size). */
export function usePersistentTableState(tableId: string, initial?: Partial<TableState>) {
  const stored = prefsStore.get().tableState[tableId] as TableState | undefined
  const first = React.useRef({ ...DEFAULT, ...initial, ...stored })

  const [state, setState] = React.useState<TableState>(first.current)
  const mounted = React.useRef(false)

  React.useEffect(() => {
    // Persist outside the render phase so the preference store is never asked
    // to update while a table is rendering.
    if (!mounted.current) {
      mounted.current = true
      return
    }
    prefsStore.set((p) => ({
      ...p,
      tableState: { ...p.tableState, [tableId]: state },
    }))
  }, [state, tableId])

  const update = React.useCallback((patch: Partial<TableState>) => {
    setState((prev) => ({ ...prev, ...patch }))
  }, [])

  const reset = React.useCallback(() => {
    setState(DEFAULT)
  }, [])

  return { state, update, reset }
}

/**
 * Persisted string/number filter bag for list pages. Survives navigation and
 * reloads, and is written back on every change.
 */
export function usePersistentFilters<T extends Record<string, string | number | boolean | undefined>>(
  key: string,
  initial: T,
): [T, (patch: Partial<T>) => void, () => void] {
  const stored = prefsStore.get().tableState[`filters:${key}`] as T | undefined
  const first = React.useRef({ ...initial, ...stored })
  const [filters, setFilters] = React.useState<T>(first.current)
  const mounted = React.useRef(false)

  React.useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    prefsStore.set((p) => ({
      ...p,
      tableState: { ...p.tableState, [`filters:${key}`]: filters },
    }))
  }, [filters, key])

  const update = React.useCallback((patch: Partial<T>) => {
    setFilters((prev) => ({ ...prev, ...patch }))
  }, [])

  const reset = React.useCallback(() => {
    setFilters(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return [filters, update, reset]
}
