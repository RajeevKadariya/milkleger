import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as React from 'react'

import { authApi } from '@/lib/api/resources'
import type { User } from '@/lib/api/types'
import { clearSession, sessionStore, setSession } from '@/lib/auth/session'

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  isAdmin: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const session = sessionStore.use()
  const authed = Boolean(session.accessToken)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['me'],
    queryFn: ({ signal }) => authApi.me(signal),
    enabled: authed,
    retry: false,
    staleTime: 5 * 60_000,
  })

  // A rejected token must not leave the app in a half-authenticated state.
  React.useEffect(() => {
    if (isError) clearSession()
  }, [isError])

  const login = React.useCallback(
    async (email: string, password: string) => {
      const token = await authApi.login(email, password)
      setSession(token)
      const user = await queryClient.fetchQuery({
        queryKey: ['me'],
        queryFn: ({ signal }) => authApi.me(signal),
      })
      return user
    },
    [queryClient],
  )

  const logout = React.useCallback(() => {
    clearSession()
    queryClient.clear()
  }, [queryClient])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user: data ?? null,
      isLoading: authed && isLoading,
      isAuthenticated: authed && Boolean(data),
      isAdmin: data?.role === 'admin',
      login,
      logout,
    }),
    [data, authed, isLoading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
