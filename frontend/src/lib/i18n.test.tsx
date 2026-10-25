import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { Button } from '@/components/ui/button'
import { LanguageProvider, useLanguage } from '@/lib/i18n'
import { prefsStore } from '@/lib/prefs'

function LanguageSwitch() {
  const { language, setLanguage } = useLanguage()
  return (
    <div>
      <span data-testid="language">{language}</span>
      <Button onClick={() => setLanguage(language === 'en' ? 'ne' : 'en')}>Save changes</Button>
    </div>
  )
}

function renderTranslator() {
  prefsStore.set({ language: 'ne' })
  return renderHook(() => useLanguage(), { wrapper: LanguageProvider })
}

describe('language preferences', () => {
  beforeEach(() => {
    prefsStore.reset()
  })

  it('defaults to English and translates interface copy to Nepali', async () => {
    const user = userEvent.setup()
    render(
      <LanguageProvider>
        <LanguageSwitch />
      </LanguageProvider>,
    )

    expect(screen.getByTestId('language')).toHaveTextContent('en')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByTestId('language')).toHaveTextContent('ne')
    expect(screen.getByRole('button', { name: 'परिवर्तन सेभ गर्नुहोस्' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('ne')
    expect(JSON.parse(localStorage.getItem('milkleger.prefs.v1') ?? '{}').language).toBe('ne')
  })

  it('uses conversational copy for page names and count rules', () => {
    const { result } = renderTranslator()
    expect(result.current.t('Dashboard')).toBe('ड्यासबोर्ड')
    expect(result.current.t('Delivery register')).toBe('डेलिभरी रजिस्टर')
    expect(result.current.t('Daily deliveries')).toBe('दैनिक डेलिभरी')
    expect(result.current.t('2 unsaved changes')).toBe('2 सेभ नगरिएको परिवर्तन')
    expect(result.current.t('{count} invoices today', { count: 2 })).toBe('आज 2 बिल')
  })
})
