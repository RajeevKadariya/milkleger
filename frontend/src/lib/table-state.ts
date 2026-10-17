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

  const update = React.useCallback(
    (patch: Partial<TableState>) => {
      setState((prev) => {
        const next = { ...prev, ...patch }
        prefsStore.set((p) => ({
          ...p,
          tableState: { ...p.tableState, [tableId]: next },
        }))
        return next
      })
    },
    [tableId],
  )

  const reset = React.useCallback(() => {
    setState(DEFAULT)
    prefsStore.set((p) => ({ ...p, tableState: { ...p.tableState, [tableId]: DEFAULT } }))
  }, [tableId])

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

  const update = React.useCallback(
    (patch: Partial<T>) => {
      setFilters((prev) => {
        const next = { ...prev, ...patch }
        prefsStore.set((p) => ({
          ...p,
          tableState: { ...p.tableState, [`filters:${key}`]: next },
        }))
        return next
      })
    },
    [key],
  )

  const reset = React.useCallback(() => {
    setFilters(initial)
    prefsStore.set((p) => ({
      ...p,
      tableState: { ...p.tableState, [`filters:${key}`]: initial },
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return [filters, update, reset]
}
