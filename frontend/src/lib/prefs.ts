import { createPersistedStore } from '@/lib/store'

/** UI preferences that persist across sessions. */
export interface Preferences {
  theme: 'light' | 'dark' | 'system'
  density: 'compact' | 'comfortable'
  language: Language
  sidebarCollapsed: boolean
  /** Column visibility / sizing / filters keyed by table id. */
  tableState: Record<string, unknown>
}

export type Language = 'en' | 'ne'

const initial: Preferences = {
  theme: 'system',
  density: 'comfortable',
  language: 'en',
  sidebarCollapsed: false,
  tableState: {},
}

export const prefsStore = createPersistedStore<Preferences>('milkleger.prefs.v1', initial)

export const TABLE_STATE_VERSION = 1

export function setTableState(tableId: string, state: unknown): void {
  prefsStore.set((prev) => ({
    ...prev,
    tableState: { ...prev.tableState, [tableId]: state },
  }))
}

export function getTableState<T>(tableId: string): T | undefined {
  return prefsStore.get().tableState[tableId] as T | undefined
}

// Persist across the tab via the storage event (multi-tab consistency).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === 'milkleger.prefs.v1') {
      // Force subscribers to re-read by writing the parsed value back.
      try {
        if (event.newValue) prefsStore.set(JSON.parse(event.newValue) as Partial<Preferences>)
      } catch {
        /* ignore malformed */
      }
    }
  })
}
