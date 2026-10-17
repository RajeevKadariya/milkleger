import { Monitor, Moon, Rows2, Rows3, Settings2, Sun } from 'lucide-react'

import { Segmented } from '@/components/ui/segmented'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { prefsStore } from '@/lib/prefs'

export function PreferencesMenu() {
  const prefs = prefsStore.use()

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Display preferences" title="Display preferences">
          <Settings2 />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4">
        <div className="space-y-2">
          <Label>Theme</Label>
          <Segmented
            aria-label="Theme"
            value={prefs.theme}
            onChange={(theme) => prefsStore.set({ theme })}
            options={[
              { value: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
              { value: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
              { value: 'system', label: 'System', icon: <Monitor className="h-3.5 w-3.5" /> },
            ]}
            className="w-full"
          />
        </div>
        <div className="space-y-2">
          <Label>Table density</Label>
          <Segmented
            aria-label="Density"
            value={prefs.density}
            onChange={(density) => prefsStore.set({ density })}
            options={[
              { value: 'compact', label: 'Compact', icon: <Rows3 className="h-3.5 w-3.5" /> },
              {
                value: 'comfortable',
                label: 'Comfortable',
                icon: <Rows2 className="h-3.5 w-3.5" />,
              },
            ]}
            className="w-full"
          />
        </div>
        <p className="text-2xs text-muted-foreground">
          Preferences are stored on this device and apply immediately.
        </p>
      </PopoverContent>
    </Popover>
  )
}
