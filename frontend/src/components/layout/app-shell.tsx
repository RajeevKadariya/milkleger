import * as React from 'react'

import { useUI } from '@/app/ui-context'
import { CommandPalette } from '@/components/command/command-palette'
import { BrandMark, Sidebar, SidebarNav } from '@/components/layout/sidebar'
import { Topbar } from '@/components/layout/topbar'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { QuickEntryHost } from '@/features/quick-entry/quick-entry-host'
import { useLanguage } from '@/lib/i18n'

function MobileNav() {
  const { mobileNavOpen, setMobileNavOpen } = useUI()
  const { t } = useLanguage()
  return (
    <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <SheetContent side="left" width="max-w-[16rem]" className="bg-sidebar p-0">
        <SheetTitle className="sr-only">{t('Navigation')}</SheetTitle>
        <div className="flex h-14 items-center border-b border-sidebar-border px-3">
          <BrandMark />
        </div>
        <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
      </SheetContent>
    </Sheet>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex-1 px-4 py-5 sm:px-5 lg:px-6">
          <div className="mx-auto w-full max-w-[1180px] space-y-5">{children}</div>
        </main>
      </div>
      <MobileNav />
      <CommandPalette />
      <QuickEntryHost />
    </div>
  )
}
