import * as React from 'react'

/** True when the event target is a text-entry surface. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    target.getAttribute('role') === 'textbox' ||
    target.getAttribute('role') === 'combobox'
  )
}

interface HotkeyOptions {
  /** Fire even while typing in a field (only safe for modifier combos). */
  allowInInput?: boolean
  enabled?: boolean
}

function matches(event: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split('+')
  const key = parts[parts.length - 1]
  const needCtrl = parts.includes('mod') || parts.includes('ctrl')
  const needMeta = parts.includes('meta')
  const needShift = parts.includes('shift')
  const needAlt = parts.includes('alt')

  const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform)
  const modOk = needCtrl ? (isMac ? event.metaKey : event.ctrlKey) || event.ctrlKey || event.metaKey : true

  if (needCtrl && !(event.ctrlKey || event.metaKey)) return false
  if (needMeta && !event.metaKey) return false
  if (needShift && !event.shiftKey) return false
  if (needAlt && !event.altKey) return false
  void modOk

  return event.key.toLowerCase() === key
}

/** Register a keyboard shortcut. Plain-key shortcuts are ignored while typing. */
export function useHotkey(combo: string, handler: (e: KeyboardEvent) => void, options: HotkeyOptions = {}) {
  const { allowInInput = false, enabled = true } = options
  const handlerRef = React.useRef(handler)
  handlerRef.current = handler

  React.useEffect(() => {
    if (!enabled) return
    const listener = (event: KeyboardEvent) => {
      if (!allowInInput && isTypingTarget(event.target)) return
      if (!matches(event, combo)) return
      handlerRef.current(event)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [combo, allowInInput, enabled])
}
