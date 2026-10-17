import type { PaymentMethod } from '@/lib/api/types'

/** Payment methods offered by the expense form (mirrors the backend enum). */
export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

const LABELS: Record<string, string> = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.label]),
)

/** Human label for a payment method, falling back to a title-cased enum value. */
export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return '—'
  return LABELS[method] ?? method.replace(/_/g, ' ')
}
