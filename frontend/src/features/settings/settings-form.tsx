import { AlertTriangle, RotateCcw, Save } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ComboboxOption } from '@/components/ui/combobox'
import {
  SETTING_DEFINITIONS,
  SETTING_GROUPS,
  computeChanges,
  settingsToMap,
  validateSetting,
} from '@/features/settings/constants'
import { SettingField } from '@/features/settings/setting-field'
import type { Setting } from '@/lib/api/types'
import { useLanguage } from '@/lib/i18n'

export interface SettingsFormProps {
  settings: Setting[]
  productOptions: ComboboxOption[]
  productSkus: Set<string>
  /** Read-only mode for non-administrators. */
  disabled?: boolean
  saving?: boolean
  onSave: (changes: { key: string; value: string }[]) => void
}

/**
 * Drafts the whole settings bag locally, validates it, and hands the caller only
 * the keys that actually changed. The parent remounts this component (via `key`)
 * whenever the server values change, so the draft never goes stale.
 */
export function SettingsForm({
  settings,
  productOptions,
  productSkus,
  disabled,
  saving,
  onSave,
}: SettingsFormProps) {
  const { t } = useLanguage()
  const initial = React.useMemo(() => settingsToMap(settings), [settings])
  const [draft, setDraft] = React.useState<Record<string, string>>(initial)

  const errors: Record<string, string> = {}
  for (const definition of SETTING_DEFINITIONS) {
    const message = validateSetting(definition, draft[definition.key] ?? '', { productSkus })
    if (message) errors[definition.key] = message
  }

  const changes = computeChanges(draft, initial)
  const hasErrors = Object.keys(errors).length > 0
  const dirty = changes.length > 0

  const update = (key: string, value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }))

  return (
    <div className="space-y-4">
      {disabled ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-muted/40 px-3 py-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p className="text-[0.8125rem] text-muted-foreground">
            {t('Only administrators can change these settings. The current configuration is shown read-only.')}
          </p>
        </div>
      ) : null}

      {SETTING_GROUPS.map((group) => (
        <Card key={group.id}>
          <CardHeader>
            <CardTitle>{group.title}</CardTitle>
            {group.description ? <CardDescription>{group.description}</CardDescription> : null}
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {SETTING_DEFINITIONS.filter((definition) => definition.group === group.id).map(
              (definition) => (
                <SettingField
                  key={definition.key}
                  definition={definition}
                  value={draft[definition.key] ?? ''}
                  error={errors[definition.key]}
                  disabled={disabled}
                  productOptions={productOptions}
                  onChange={(value) => update(definition.key, value)}
                />
              ),
            )}
          </CardContent>
        </Card>
      ))}

      {!disabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
          <p className="text-[0.8125rem] text-muted-foreground" role="status">
            {hasErrors
              ? t('Fix the highlighted fields to save.')
              : dirty
                ? t(`${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}`)
                : t('All changes saved.')}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" disabled={!dirty || saving} onClick={() => setDraft(initial)}>
              <RotateCcw />
              Reset
            </Button>
            <Button disabled={!dirty || hasErrors} loading={saving} onClick={() => onSave(changes)}>
              <Save />
              Save changes
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
