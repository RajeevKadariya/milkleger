import * as React from 'react'

import { isoDaysAgo, todayIso } from '@/lib/format'

/** Debounce a value (used for search inputs → server queries). */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = React.useState(value)
  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

export interface PageState {
  page: number
  pageSize: number
  setPage: (page: number) => void
  setPageSize: (size: number) => void
  reset: () => void
}

export function usePagination(initialSize = 25): PageState {
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(initialSize)

  const changeSize = React.useCallback((size: number) => {
    setPageSize(size)
    setPage(1)
  }, [])

  const reset = React.useCallback(() => setPage(1), [])

  return { page, pageSize, setPage, setPageSize: changeSize, reset }
}

/** Default reporting window: last 30 days. */
export function useDateRange(initialFrom = isoDaysAgo(29), initialTo = todayIso()) {
  const [from, setFrom] = React.useState(initialFrom)
  const [to, setTo] = React.useState(initialTo)
  return { from, to, setFrom, setTo, reset: () => { setFrom(initialFrom); setTo(initialTo) } }
}

/** Persist a value to localStorage with SSR/test safety. */
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = React.useState<T>(() => {
    if (typeof localStorage === 'undefined') return initial
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  React.useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* ignore */
    }
  }, [key, value])
  return [value, setValue] as const
}
