import { ChevronRight, Home } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

import { labelForPath } from '@/app/navigation'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

export function Breadcrumbs({ className }: { className?: string }) {
  const { pathname } = useLocation()
  const { t } = useLanguage()
  const segments = pathname.split('/').filter(Boolean)

  const crumbs = segments.map((_, index) => {
    const path = '/' + segments.slice(0, index + 1).join('/')
    return { path, label: t(labelForPath(path)) }
  })

  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1 text-[0.8125rem]', className)}>
      <Link
        to="/"
        className="flex items-center gap-1 rounded px-1 py-0.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <Home className="h-3.5 w-3.5" />
        <span className="sr-only">{t('Home')}</span>
      </Link>
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1
        return (
          <span key={crumb.path} className="flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" aria-hidden />
            {last ? (
              <span aria-current="page" className="font-medium text-foreground">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.path}
                className="rounded px-1 py-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        )
      })}
    </nav>
  )
}
