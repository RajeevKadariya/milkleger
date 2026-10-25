import { CalendarDays, Menu, Search } from 'lucide-react'

import { useUI } from '@/app/ui-context'
import { NotificationCenter } from '@/features/notifications/notification-center'
import { PreferencesMenu } from '@/components/layout/preferences-menu'
import { UserMenu } from '@/components/layout/user-menu'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { formatDate, todayIso } from '@/lib/format'
import { useLanguage } from '@/lib/i18n'

export function Topbar() {
  const { setCommandOpen, setMobileNavOpen } = useUI()
  const { t } = useLanguage()

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={() => setMobileNavOpen(true)}
        aria-label={t('Open navigation')}
      >
        <Menu />
      </Button>

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="flex h-9 flex-1 items-center gap-2 rounded-md border border-border bg-card px-3 text-left text-[0.8125rem] text-muted-foreground shadow-card transition-colors hover:border-input hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-sm"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="flex-1 truncate">{t('Search or jump to…')}</span>
        <span className="hidden items-center gap-0.5 sm:flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      <div className="ml-auto flex items-center gap-1">
        <div
          className="mr-1 hidden items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[0.8125rem] text-muted-foreground shadow-card md:flex"
          title={t('Business date')}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          <span className="tnum">{formatDate(todayIso(), 'EEE, dd MMM yyyy')}</span>
        </div>
        <NotificationCenter />
        <PreferencesMenu />
        <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
        <UserMenu />
      </div>
    </header>
  )
}
