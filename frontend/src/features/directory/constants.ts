import type { PaymentMethod, ProductCategory, Unit } from '@/lib/api/types'

/** Option lists shared by the Directory screens (products, farmers, customers). */

export const CATEGORY_OPTIONS: { value: ProductCategory; label: string }[] = [
  { value: 'raw_milk', label: 'Raw milk' },
  { value: 'yogurt', label: 'Yogurt' },
  { value: 'paneer', label: 'Paneer' },
  { value: 'ghee', label: 'Ghee' },
  { value: 'butter', label: 'Butter' },
  { value: 'other', label: 'Other' },
]

export const UNIT_OPTIONS: { value: Unit; label: string }[] = [
  { value: 'liter', label: 'Liter' },
  { value: 'kilogram', label: 'Kilogram' },
  { value: 'piece', label: 'Piece' },
]

export const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

export function categoryLabel(value: string): string {
  return CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? value.replace(/_/g, ' ')
}
