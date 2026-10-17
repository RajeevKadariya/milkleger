import { useQuery } from '@tanstack/react-query'
import * as React from 'react'

import { settingsApi } from '@/lib/api/resources'
import type { Setting } from '@/lib/api/types'

interface SettingsContextValue {
  settings: Setting[]
  get: (key: string, fallback?: string) => string
  currency: string
  businessName: string
  isLoading: boolean
}

const DEFAULTS: Record<string, string> = {
  business_name: 'MilkLedger Dairy',
  currency: 'INR',
  default_milk_rate: '42.00',
}

const SettingsContext = React.createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: ({ signal }) => settingsApi.list(signal),
    staleTime: 5 * 60_000,
  })

  const map = React.useMemo(() => {
    const out: Record<string, string> = { ...DEFAULTS }
    for (const s of data ?? []) out[s.key] = s.value ?? ''
    return out
  }, [data])

  const value = React.useMemo<SettingsContextValue>(
    () => ({
      settings: data ?? [],
      get: (key: string, fallback = '') => map[key] ?? fallback,
      currency: map.currency || 'INR',
      businessName: map.business_name || 'MilkLedger Dairy',
      isLoading,
    }),
    [data, map, isLoading],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  const ctx = React.useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within <SettingsProvider>')
  return ctx
}

/** Currency formatter bound to the live setting. */
export function useMoney() {
  const { currency } = useSettings()
  return React.useCallback(
    (value: string | number | null | undefined, dp = 2) =>
      new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
        style: 'currency',
        currency,
        minimumFractionDigits: dp,
        maximumFractionDigits: dp,
      }).format(Number(value ?? 0) || 0),
    [currency],
  )
}
