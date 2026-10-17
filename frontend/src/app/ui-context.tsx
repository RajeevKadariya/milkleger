import * as React from 'react'

export type QuickEntryKind = 'milk' | 'sale' | 'payment' | 'expense' | 'adjustment' | 'batch'

interface UIContextValue {
  commandOpen: boolean
  setCommandOpen: (open: boolean) => void
  notificationsOpen: boolean
  setNotificationsOpen: (open: boolean) => void
  mobileNavOpen: boolean
  setMobileNavOpen: (open: boolean) => void
  quickEntry: QuickEntryKind | null
  /** Optional payload for the open quick-entry form, e.g. a preselected product. */
  quickEntryProductId: number | null
  openQuickEntry: (kind: QuickEntryKind, options?: { productId?: number }) => void
  closeQuickEntry: () => void
}

const UIContext = React.createContext<UIContextValue | null>(null)

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [notificationsOpen, setNotificationsOpen] = React.useState(false)
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false)
  const [quickEntry, setQuickEntry] = React.useState<QuickEntryKind | null>(null)
  const [quickEntryProductId, setQuickEntryProductId] = React.useState<number | null>(null)

  const value = React.useMemo<UIContextValue>(
    () => ({
      commandOpen,
      setCommandOpen,
      notificationsOpen,
      setNotificationsOpen,
      mobileNavOpen,
      setMobileNavOpen,
      quickEntry,
      quickEntryProductId,
      openQuickEntry: (kind, options) => {
        setQuickEntryProductId(options?.productId ?? null)
        setQuickEntry(kind)
      },
      closeQuickEntry: () => {
        setQuickEntry(null)
        setQuickEntryProductId(null)
      },
    }),
    [commandOpen, notificationsOpen, mobileNavOpen, quickEntry, quickEntryProductId],
  )

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useUI(): UIContextValue {
  const ctx = React.useContext(UIContext)
  if (!ctx) throw new Error('useUI must be used within <UIProvider>')
  return ctx
}
