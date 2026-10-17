import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { FullSpinner } from '@/components/ui/spinner'
import { useAuth } from '@/lib/auth/auth-context'

/** Route guard: waits for the session to resolve, then redirects if needed. */
export function RequireAuth() {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <FullSpinner label="Loading workspace…" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return <Outlet />
}
