/**
 * Typed presentation for the admin-editable `app_settings` key/value store.
 *
 * The API stores everything as strings and only knows six keys by default
 * (`app/services/app_settings.py::DEFAULTS`), so this module turns each known
 * key into a labelled, validated control and treats anything else as a plain
 * text setting.
 */

export type SettingKind = 'text' | 'money' | 'select' | 'boolean' | 'product'

export type SettingGroupId = 'business' | 'operations'

export interface SettingOption {
  value: string
  label: string
}

export interface SettingGroup {
  id: SettingGroupId
  title: string
  description: string
}

export const SETTING_GROUPS: SettingGroup[] = [
  {
    id: 'business',
    title: 'Business profile',
    description: 'Identity and formatting used on invoices, reports and across the app.',
  },
  {
    id: 'operations',
    title: 'Operations',
    description: 'Defaults applied when recording collections and tracking stock.',
  },
]

export const CURRENCIES: SettingOption[] = [
  { value: 'INR', label: 'INR · Indian Rupee' },
  { value: 'USD', label: 'USD · US Dollar' },
  { value: 'EUR', label: 'EUR · Euro' },
  { value: 'GBP', label: 'GBP · Pound Sterling' },
  { value: 'AED', label: 'AED · UAE Dirham' },
  { value: 'KES', label: 'KES · Kenyan Shilling' },
]

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export const FISCAL_MONTHS: SettingOption[] = MONTH_NAMES.map((name, index) => ({
  value: String(index + 1),
  label: name,
}))

/** Context a validator needs beyond the raw value. */
export interface ValidationContext {
  productSkus: Set<string>
}

export interface SettingDefinition {
  key: string
  label: string
  group: SettingGroupId
  kind: SettingKind
  help?: string
  placeholder?: string
  options?: SettingOption[]
  /** Return an error message, or `null` when the raw value is acceptable. */
  validate?: (value: string, ctx: ValidationContext) => string | null
}

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  {
    key: 'business_name',
    label: 'Business name',
    group: 'business',
    kind: 'text',
    help: 'Printed on invoices and reports.',
    placeholder: 'MilkLedger Dairy',
    validate: (value) => {
      const trimmed = value.trim()
      if (trimmed.length < 2) return 'Enter at least 2 characters.'
      if (trimmed.length > 120) return 'Keep it under 120 characters.'
      return null
    },
  },
  {
    key: 'currency',
    label: 'Currency',
    group: 'business',
    kind: 'select',
    help: 'ISO code used for display across the app.',
    options: CURRENCIES,
  },
  {
    key: 'fiscal_year_start_month',
    label: 'Financial year starts',
    group: 'business',
    kind: 'select',
    help: 'First month of the financial year.',
    options: FISCAL_MONTHS,
  },
  {
    key: 'default_milk_rate',
    label: 'Default milk rate',
    group: 'operations',
    kind: 'money',
    help: 'Fallback price per litre when a farmer has no rate of their own.',
    placeholder: '42.00',
    validate: (value) => {
      if (!value.trim()) return 'Enter a rate.'
      const n = Number(value)
      if (!Number.isFinite(n)) return 'Enter a valid number.'
      if (n <= 0) return 'Rate must be greater than zero.'
      return null
    },
  },
  {
    key: 'raw_milk_product_sku',
    label: 'Raw milk product',
    group: 'operations',
    kind: 'product',
    help: 'Collections are received into this product. Choose "None" to disable stock intake.',
    validate: (value, ctx) => {
      if (!value) return null
      return ctx.productSkus.has(value) ? null : `No product has the SKU “${value}”.`
    },
  },
  {
    key: 'low_stock_alerts',
    label: 'Low-stock alerts',
    group: 'operations',
    kind: 'boolean',
    help: 'Highlight low-stock items on the dashboard.',
  },
]

const DEFINITION_BY_KEY = new Map(SETTING_DEFINITIONS.map((d) => [d.key, d]))

export function definitionFor(key: string): SettingDefinition | undefined {
  return DEFINITION_BY_KEY.get(key)
}

/** Validate one raw value; returns an error message or `null`. */
export function validateSetting(
  definition: SettingDefinition,
  value: string,
  ctx: ValidationContext,
): string | null {
  return definition.validate ? definition.validate(value, ctx) : null
}

/**
 * Diff a draft against the values last loaded from the server, so a save only
 * PUTs the keys that actually changed.
 */
export function computeChanges(
  draft: Record<string, string>,
  initial: Record<string, string>,
): { key: string; value: string }[] {
  return Object.keys(draft)
    .filter((key) => (draft[key] ?? '') !== (initial[key] ?? ''))
    .sort()
    .map((key) => ({ key, value: draft[key] ?? '' }))
}

export function settingsToMap(settings: { key: string; value: string | null }[]): Record<string, string> {
  return Object.fromEntries(settings.map((s) => [s.key, s.value ?? '']))
}
