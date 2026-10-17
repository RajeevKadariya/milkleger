import { useEffect } from 'react'

import { prefsStore, type Preferences } from '@/lib/prefs'

export function resolveTheme(theme: Preferences['theme']): 'light' | 'dark' {
  if (theme === 'system') {
    return typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }
  return theme
}

function apply(theme: Preferences['theme'], density: Preferences['density']) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const resolved = resolveTheme(theme)
  root.classList.toggle('dark', resolved === 'dark')
  root.dataset.density = density
  root.style.colorScheme = resolved
}

/** Apply theme + density to <html> and react to OS theme changes. */
export function useApplyPreferences(): void {
  const prefs = prefsStore.use()

  useEffect(() => {
    apply(prefs.theme, prefs.density)
  }, [prefs.theme, prefs.density])

  useEffect(() => {
    if (prefs.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => apply('system', prefs.density)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [prefs.theme, prefs.density])
}

/** Apply preferences before React mounts to avoid a flash of the wrong theme. */
export function bootstrapPreferences(): void {
  const prefs = prefsStore.get()
  apply(prefs.theme, prefs.density)
}
