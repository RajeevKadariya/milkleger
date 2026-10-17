import { ShieldAlert } from 'lucide-react'
import type * as React from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/lib/auth/auth-context'

/**
 * Route guard for administrator-only screens (`/users`, `/audit`).
 *
 * The API already refuses these endpoints with **403**, so this guard exists to
 * explain the situation in the UI instead of surfacing a raw error, and to make
 * the nav's `adminOnly` flag honest for someone who types the URL by hand.
 */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth()

  if (!isAdmin) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/10 text-warning">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Administrators only</p>
            <p className="mx-auto max-w-md text-[0.8125rem] text-muted-foreground">
              Your account does not have permission to open this screen. Ask an administrator if
              you need access.
            </p>
          </div>
          <Button variant="secondary" size="sm" asChild>
            <Link to="/">Back to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return <>{children}</>
}
