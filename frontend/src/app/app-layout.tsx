import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'

import { RouteFallback } from '@/app/route-fallback'
import { UIProvider } from '@/app/ui-context'
import { AppShell } from '@/components/layout/app-shell'
import { SettingsProvider } from '@/lib/settings-context'
import { useApplyPreferences } from '@/lib/theme'

/** Authenticated shell: settings + UI providers, preferences, chrome, outlet. */
export function AppLayout() {
  useApplyPreferences()
  return (
    <SettingsProvider>
      <UIProvider>
        <AppShell>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </AppShell>
      </UIProvider>
    </SettingsProvider>
  )
}
