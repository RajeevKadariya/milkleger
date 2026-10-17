import { useSyncExternalStore } from 'react'

export interface PersistedStore<T extends object> {
  get: () => T
  set: (update: Partial<T> | ((prev: T) => T)) => void
  reset: () => void
  subscribe: (listener: () => void) => () => void
  /** React hook returning the current snapshot. */
  use: () => T
}

function load<T extends object>(key: string, initial: T): T {
  if (typeof localStorage === 'undefined') return initial
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return initial
    const parsed = JSON.parse(raw) as Partial<T>
    return { ...initial, ...parsed }
  } catch {
    return initial
  }
}

/**
 * Tiny persisted store built on `useSyncExternalStore` — no external state
 * library. Preferences written here survive reloads (requirement: "persist
 * user preferences").
 */
export function createPersistedStore<T extends object>(
  key: string,
  initial: T,
): PersistedStore<T> {
  let state = load(key, initial)
  const listeners = new Set<() => void>()

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  const get = () => state

  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify(state))
    } catch {
      /* storage unavailable (private mode) — keep in-memory state */
    }
  }

  const set = (update: Partial<T> | ((prev: T) => T)) => {
    const next =
      typeof update === 'function' ? (update as (prev: T) => T)(state) : { ...state, ...update }
    state = next
    persist()
    listeners.forEach((l) => l())
  }

  const reset = () => {
    state = initial
    persist()
    listeners.forEach((l) => l())
  }

  const use = () => useSyncExternalStore(subscribe, get, get)

  return { get, set, reset, subscribe, use }
}
