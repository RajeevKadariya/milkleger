import {
  Activity,
  Ban,
  CircleCheck,
  LogIn,
  Pencil,
  Plus,
  Settings2,
  SlidersHorizontal,
  Undo2,
  type LucideIcon,
} from 'lucide-react'

import type { BadgeProps } from '@/components/ui/badge'

type BadgeVariant = NonNullable<BadgeProps['variant']>

export interface ActionMeta {
  label: string
  tone: BadgeVariant
  icon: LucideIcon
}

/**
 * Presentation for the actions the API writes (`GET /audit-logs/actions`).
 *
 * The filter list itself is fetched live — this map only turns a machine code
 * into a readable label, so an unknown action degrades to a generated one
 * rather than disappearing.
 */
export const ACTION_META: Record<string, ActionMeta> = {
  'auth.login': { label: 'Signed in', tone: 'neutral', icon: LogIn },

  'user.create': { label: 'User created', tone: 'success', icon: Plus },
  'user.update': { label: 'User updated', tone: 'info', icon: Pencil },
  'user.deactivate': { label: 'User deactivated', tone: 'warning', icon: Ban },

  'customer.create': { label: 'Customer created', tone: 'success', icon: Plus },
  'customer.update': { label: 'Customer updated', tone: 'info', icon: Pencil },
  'customer.deactivate': { label: 'Customer deactivated', tone: 'warning', icon: Ban },

  'product.create': { label: 'Product created', tone: 'success', icon: Plus },
  'product.update': { label: 'Product updated', tone: 'info', icon: Pencil },
  'product.deactivate': { label: 'Product deactivated', tone: 'warning', icon: Ban },
  'inventory.adjust': { label: 'Stock adjusted', tone: 'warning', icon: SlidersHorizontal },

  'farmer.create': { label: 'Farmer created', tone: 'success', icon: Plus },
  'farmer.update': { label: 'Farmer updated', tone: 'info', icon: Pencil },
  'farmer_payment.create': { label: 'Farmer paid', tone: 'success', icon: Plus },
  'milk_collection.create': { label: 'Collection recorded', tone: 'success', icon: Plus },
  'milk_collection.reverse': { label: 'Collection reversed', tone: 'destructive', icon: Undo2 },

  'sale.create': { label: 'Invoice created', tone: 'success', icon: Plus },
  'sale.reverse': { label: 'Invoice reversed', tone: 'destructive', icon: Undo2 },
  'payment.create': { label: 'Payment recorded', tone: 'success', icon: Plus },
  'payment.reverse': { label: 'Payment reversed', tone: 'destructive', icon: Undo2 },

  'expense.create': { label: 'Expense recorded', tone: 'success', icon: Plus },
  'expense.reverse': { label: 'Expense reversed', tone: 'destructive', icon: Undo2 },

  'production.create': { label: 'Batch created', tone: 'neutral', icon: Plus },
  'production.complete': { label: 'Batch completed', tone: 'success', icon: CircleCheck },
  'production.reverse': { label: 'Batch reversed', tone: 'destructive', icon: Undo2 },

  'delivery.confirm': { label: 'Deliveries confirmed', tone: 'success', icon: CircleCheck },
  'delivery.correct': { label: 'Deliveries corrected', tone: 'warning', icon: Pencil },
  'delivery_profile.create': { label: 'Regular customer added', tone: 'success', icon: Plus },
  'delivery_profile.update': { label: 'Regular quantity changed', tone: 'info', icon: Pencil },
  'delivery_profile.deactivate': {
    label: 'Regular customer removed',
    tone: 'warning',
    icon: Ban,
  },

  'setting.update': { label: 'Setting changed', tone: 'info', icon: Settings2 },
}

/** Title-case a dotted action code: `foo.bar_baz` → "Foo bar baz". */
function humanise(action: string): string {
  const words = action.replace(/[._]/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function actionLabel(action: string): string {
  return ACTION_META[action]?.label ?? humanise(action)
}

export function actionTone(action: string): BadgeVariant {
  return ACTION_META[action]?.tone ?? 'neutral'
}

export function actionIcon(action: string): LucideIcon {
  return ACTION_META[action]?.icon ?? Activity
}

export interface EntityTypeOption {
  value: string
  label: string
  group: string
}

/**
 * Entity types the backend actually records (`entity_type=` at every
 * `audit.record` call site). There is no endpoint that lists them — only
 * `/audit-logs/actions` — so this list is the documented set, verified against
 * live rows. Note `setting.update` logs `app_setting`, and `auth.login` logs
 * `user`, which is why the filter is not derived from the action prefix.
 */
export const ENTITY_TYPES: EntityTypeOption[] = [
  { value: 'user', label: 'User', group: 'People' },
  { value: 'customer', label: 'Customer', group: 'Sales' },
  { value: 'sale', label: 'Sale', group: 'Sales' },
  { value: 'payment', label: 'Payment', group: 'Sales' },
  { value: 'farmer', label: 'Farmer', group: 'Procurement' },
  { value: 'farmer_payment', label: 'Farmer payment', group: 'Procurement' },
  { value: 'milk_collection', label: 'Milk collection', group: 'Procurement' },
  { value: 'production_batch', label: 'Production batch', group: 'Operations' },
  { value: 'delivery_register', label: 'Delivery register', group: 'Operations' },
  { value: 'customer_delivery_profile', label: 'Delivery profile', group: 'Operations' },
  { value: 'expense', label: 'Expense', group: 'Operations' },
  { value: 'product', label: 'Product', group: 'Catalogue' },
  { value: 'app_setting', label: 'Setting', group: 'Configuration' },
]

/** Preserve the curated order while grouping the options for a picker. */
export const ENTITY_GROUPS: { group: string; options: EntityTypeOption[] }[] = ENTITY_TYPES.reduce(
  (groups, option) => {
    const existing = groups.find((g) => g.group === option.group)
    if (existing) existing.options.push(option)
    else groups.push({ group: option.group, options: [option] })
    return groups
  },
  [] as { group: string; options: EntityTypeOption[] }[],
)

export function entityLabel(entityType: string): string {
  return ENTITY_TYPES.find((option) => option.value === entityType)?.label ?? entityType
}
