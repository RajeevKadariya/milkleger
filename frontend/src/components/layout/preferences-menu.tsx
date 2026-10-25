import { Monitor, Moon, Rows2, Rows3, Settings2, Sun } from 'lucide-react'

import { Segmented } from '@/components/ui/segmented'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { prefsStore } from '@/lib/prefs'
import { useLanguage } from '@/lib/i18n'

export function PreferencesMenu() {
  const prefs = prefsStore.use()
  const { t, language, setLanguage } = useLanguage()

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Display preferences')}
          title={t('Display preferences')}
        >
          <Settings2 />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <div className="space-y-2">
          <Label>{t('Language')}</Label>
          <Segmented
            aria-label="Language"
            value={language}
            onChange={(value) => setLanguage(value)}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ne', label: 'नेपाली' },
            ]}
            className="w-full"
          />
        </div>
        <div className="space-y-2">
          <Label>{t('Theme')}</Label>
          <Segmented
            aria-label="Theme"
            value={prefs.theme}
            onChange={(theme) => prefsStore.set({ theme })}
            options={[
              { value: 'light', label: t('Light'), icon: <Sun className="h-3.5 w-3.5" /> },
              { value: 'dark', label: t('Dark'), icon: <Moon className="h-3.5 w-3.5" /> },
              { value: 'system', label: t('System'), icon: <Monitor className="h-3.5 w-3.5" /> },
            ]}
            className="w-full"
          />
        </div>
        <div className="space-y-2">
          <Label>{t('Table density')}</Label>
          <Segmented
            aria-label="Density"
            value={prefs.density}
            onChange={(density) => prefsStore.set({ density })}
            options={[
              { value: 'compact', label: t('Compact'), icon: <Rows3 className="h-3.5 w-3.5" /> },
              {
                value: 'comfortable',
                label: t('Comfortable'),
                icon: <Rows2 className="h-3.5 w-3.5" />,
              },
            ]}
            className="w-full"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
