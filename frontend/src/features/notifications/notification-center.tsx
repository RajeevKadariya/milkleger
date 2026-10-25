import { Bell, Boxes, CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { useNotifications, type AppNotification } from '@/features/notifications/use-notifications'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

const ICONS = {
  warning: TriangleAlert,
  error: CircleAlert,
  info: Info,
  success: Boxes,
} as const

const TONES = {
  warning: 'bg-warning-muted text-warning',
  error: 'bg-destructive-muted text-destructive',
  info: 'bg-info-muted text-info',
  success: 'bg-success-muted text-success',
} as const

function NotificationRow({
  item,
  unread,
  onOpen,
}: {
  item: AppNotification
  unread: boolean
  onOpen: () => void
}) {
  const Icon = ICONS[item.level]
  const { t } = useLanguage()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', TONES[item.level])}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[0.8125rem] font-medium text-foreground">{item.title}</span>
          {unread ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label={t('Unread')} /> : null}
        </span>
        <span className="mt-0.5 block text-2xs leading-snug text-muted-foreground">{item.description}</span>
      </span>
    </button>
  )
}

export function NotificationCenter() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { notifications, unread, unreadCount, markAllRead, isLoading } = useNotifications()
  const unreadSet = new Set(unread.map((n) => n.id))

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${unreadCount} unread)`}>
          <Bell />
          {unreadCount > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-semibold text-destructive-foreground">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[0.8125rem] font-semibold">{t('Notifications')}</span>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-primary-muted px-1.5 text-2xs font-medium text-primary">
                {unreadCount} {t('new')}
              </span>
            ) : null}
          </div>
          {unreadCount > 0 ? (
            <Button variant="link" size="sm" className="h-auto p-0 text-2xs" onClick={markAllRead}>
              Mark all read
            </Button>
          ) : null}
        </div>

        <div className="max-h-[22rem] overflow-y-auto p-1.5">
          {isLoading ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-start gap-3 px-1 py-1.5">
                  <Skeleton className="h-7 w-7 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="You’re all caught up"
              description="Low stock, credit-limit and reconciliation alerts appear here."
              className="py-10"
            />
          ) : (
            notifications.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                unread={unreadSet.has(item.id)}
                onOpen={() => {
                  if (item.to) navigate(item.to)
                }}
              />
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
