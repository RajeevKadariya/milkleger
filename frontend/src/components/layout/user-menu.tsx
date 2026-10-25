import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import * as React from 'react'

import { ChangePasswordDialog } from '@/components/account/change-password-dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/auth/auth-context'
import { initials } from '@/lib/format'
import { useLanguage } from '@/lib/i18n'

export function UserMenu() {
  const { user, logout } = useAuth()
  const { t } = useLanguage()
  const [passwordOpen, setPasswordOpen] = React.useState(false)

  if (!user) return null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 rounded-md p-1 pr-2 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t('Account menu')}
          >
            <Avatar className="h-7 w-7">
              <AvatarFallback>{initials(user.full_name)}</AvatarFallback>
            </Avatar>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-[0.8125rem] font-medium text-foreground">
                {user.full_name}
              </span>
              <span className="block text-2xs capitalize text-muted-foreground">{user.role}</span>
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <span className="block truncate text-[0.8125rem] font-medium normal-case tracking-normal text-foreground">
              {user.full_name}
            </span>
            <span className="block truncate text-2xs font-normal normal-case tracking-normal text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <div className="px-2 pb-1.5">
            <Badge variant={user.role === 'admin' ? 'default' : 'neutral'}>
              <ShieldCheck className="h-3 w-3" />
              {user.role}
            </Badge>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setTimeout(() => setPasswordOpen(true), 0)}>
            <KeyRound />
            {t('Change password')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => logout()}>
            <LogOut />
            {t('Sign out')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </>
  )
}
