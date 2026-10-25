import { ChevronsLeft, ChevronsRight, Milk } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { NAV_GROUPS, NAV_ITEMS } from '@/app/navigation'
import { useAuth } from '@/lib/auth/auth-context'
import { prefsStore } from '@/lib/prefs'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

export function BrandMark({ collapsed }: { collapsed?: boolean }) {
  const { t } = useLanguage()
  return (
    <div className="flex items-center gap-2.5 overflow-hidden">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Milk className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.25} />
      </span>
      {!collapsed ? (
        <span className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight text-sidebar-foreground">MilkLedger</span>
          <span className="text-2xs text-sidebar-muted">{t('Dairy operations')}</span>
        </span>
      ) : null}
    </div>
  )
}

function NavItemLink({
  to,
  label,
  icon: Icon,
  collapsed,
  end,
  onNavigate,
}: {
  to: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  collapsed: boolean
  end?: boolean
  onNavigate?: () => void
}) {
  const link = (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[0.8125rem] font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          collapsed && 'justify-center px-0',
          isActive
            ? 'bg-sidebar-accent text-sidebar-foreground'
            : 'text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary transition-opacity',
              isActive ? 'opacity-100' : 'opacity-0',
            )}
            aria-hidden
          />
          <Icon className="h-4 w-4 shrink-0" />
          {!collapsed ? <span className="truncate">{label}</span> : null}
        </>
      )}
    </NavLink>
  )
  return collapsed ? <Tooltip label={label} side="right">{link}</Tooltip> : link
}

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const { isAdmin } = useAuth()
  const { t } = useLanguage()
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)

  return (
    <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-2 py-3" aria-label="Primary">
      {NAV_GROUPS.map((group) => {
        const groupItems = items.filter((i) => i.group === group)
        if (!groupItems.length) return null
        return (
          <div key={group} className="flex flex-col gap-0.5">
            {!collapsed ? (
              <p className="px-2.5 pb-1 text-2xs font-semibold uppercase tracking-wider text-sidebar-muted/70">
                {t(group)}
              </p>
            ) : (
              <div className="mx-auto my-1 h-px w-6 bg-sidebar-border" aria-hidden />
            )}
            {groupItems.map((item) => (
              <NavItemLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                label={t(item.label)}
                icon={item.icon}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        )
      })}
    </nav>
  )
}

export function Sidebar() {
  const prefs = prefsStore.use()
  const { t } = useLanguage()
  const collapsed = prefs.sidebarCollapsed

  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[4.25rem]' : 'w-60',
      )}
      aria-label="Sidebar"
    >
      <div className={cn('flex h-14 items-center border-b border-sidebar-border', collapsed ? 'justify-center px-2' : 'px-3')}>
        <BrandMark collapsed={collapsed} />
      </div>
      <SidebarNav collapsed={collapsed} />
      <div className="border-t border-sidebar-border p-2">
        <button
          type="button"
          onClick={() => prefsStore.set({ sidebarCollapsed: !collapsed })}
          className={cn(
            'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[0.8125rem] font-medium text-sidebar-muted transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            collapsed && 'justify-center px-0',
          )}
          aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          title={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          {!collapsed ? <span>{t('Collapse')}</span> : null}
        </button>
      </div>
    </aside>
  )
}
