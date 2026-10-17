import { AlertTriangle, RotateCcw, Save } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ComboboxOption } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  SETTING_DEFINITIONS,
  SETTING_GROUPS,
  computeChanges,
  definitionFor,
  settingsToMap,
  validateSetting,
} from '@/features/settings/constants'
import { SettingField } from '@/features/settings/setting-field'
import type { Setting } from '@/lib/api/types'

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
  const initial = React.useMemo(() => settingsToMap(settings), [settings])
  const [draft, setDraft] = React.useState<Record<string, string>>(initial)

  const unknownKeys = React.useMemo(
    () => settings.map((setting) => setting.key).filter((key) => !definitionFor(key)),
    [settings],
  )

  const errors: Record<string, string> = {}
  for (const definition of SETTING_DEFINITIONS) {
    const message = validateSetting(definition, draft[definition.key] ?? '', { productSkus })
    if (message) errors[definition.key] = message
  }
  for (const key of unknownKeys) {
    if ((draft[key] ?? '').length > 2000) errors[key] = 'Keep it under 2000 characters.'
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
            Only administrators can change these settings. The current configuration is shown
            read-only.
          </p>
        </div>
      ) : null}

      {SETTING_GROUPS.map((group) => (
        <Card key={group.id}>
          <CardHeader>
            <CardTitle>{group.title}</CardTitle>
            <CardDescription>{group.description}</CardDescription>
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

      {unknownKeys.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Additional settings</CardTitle>
            <CardDescription>
              Keys added outside the standard set, stored as plain text.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {unknownKeys.map((key) => (
              <Field
                key={key}
                label={key}
                htmlFor={`setting-${key}`}
                error={errors[key]}
                hint={settings.find((setting) => setting.key === key)?.description ?? undefined}
              >
                <Input
                  id={`setting-${key}`}
                  value={draft[key] ?? ''}
                  disabled={disabled}
                  invalid={Boolean(errors[key])}
                  onChange={(event) => update(key, event.target.value)}
                />
              </Field>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {!disabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
          <p className="text-[0.8125rem] text-muted-foreground" role="status">
            {hasErrors
              ? 'Fix the highlighted fields to save.'
              : dirty
                ? `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}`
                : 'All changes saved.'}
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
