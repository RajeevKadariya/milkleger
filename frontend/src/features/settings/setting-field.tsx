import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { SettingDefinition } from '@/features/settings/constants'
import { useLanguage } from '@/lib/i18n'

/** Renders the control that matches a setting's declared `kind`. */
export function SettingField({
  definition,
  value,
  error,
  disabled,
  productOptions,
  onChange,
}: {
  definition: SettingDefinition
  value: string
  error?: string
  disabled?: boolean
  productOptions: ComboboxOption[]
  onChange: (value: string) => void
}) {
  const { t } = useLanguage()
  const id = `setting-${definition.key}`

  if (definition.kind === 'boolean') {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
        <div className="min-w-0">
          <label htmlFor={id} className="text-[0.8125rem] font-medium text-foreground">
            {t(definition.label)}
          </label>
          {definition.help ? (
            <p className="text-2xs text-muted-foreground">{t(definition.help)}</p>
          ) : null}
        </div>
        <Switch
          id={id}
          checked={value === 'true'}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(checked ? 'true' : 'false')}
        />
      </div>
    )
  }

  if (definition.kind === 'select') {
    return (
      <Field label={definition.label} htmlFor={id} hint={definition.help} error={error}>
        <Select value={value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(definition.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    )
  }

  if (definition.kind === 'product') {
    return (
      <Field label={definition.label} htmlFor={id} error={error} hint={definition.help}>
        <Combobox
          id={id}
          value={value}
          onChange={onChange}
          options={productOptions}
          disabled={disabled}
          invalid={Boolean(error)}
          placeholder={t('None')}
          searchPlaceholder={t('Search products…')}
          emptyText={t('No products match.')}
        />
      </Field>
    )
  }

  return (
    <Field label={definition.label} htmlFor={id} hint={definition.help} error={error}>
      <Input
        id={id}
        value={value}
        disabled={disabled}
        invalid={Boolean(error)}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        placeholder={definition.placeholder}
        inputMode={definition.kind === 'money' ? 'decimal' : undefined}
      />
    </Field>
  )
}
