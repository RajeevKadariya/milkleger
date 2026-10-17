import { createPersistedStore } from '@/lib/store'

export interface SessionState {
  accessToken: string | null
  refreshToken: string | null
  expiresAt: number | null
}

const initial: SessionState = { accessToken: null, refreshToken: null, expiresAt: null }

export const sessionStore = createPersistedStore<SessionState>('milkleger.session.v1', initial)

export interface TokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
}

export function setSession(token: TokenResponse): void {
  sessionStore.set({
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + token.expires_in * 1000,
  })
}

export function clearSession(): void {
  sessionStore.set(initial)
}

export function accessToken(): string | null {
  return sessionStore.get().accessToken
}

export function refreshToken(): string | null {
  return sessionStore.get().refreshToken
}

export function isAuthenticated(): boolean {
  return Boolean(sessionStore.get().accessToken)
}
