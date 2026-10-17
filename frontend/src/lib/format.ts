import { format, parseISO } from 'date-fns'

/**
 * The backend serialises every `Decimal` as a JSON **string** (e.g. "64.50"),
 * so all numeric helpers accept `string | number | null`.
 */
export type Numeric = string | number | null | undefined

export function toNumber(value: Numeric): number {
  if (value === null || value === undefined || value === '') return 0
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

/** Round to `dp` decimals and drop trailing zeros for legibility. */
function trim(value: number, dp: number): string {
  return value
    .toFixed(dp)
    .replace(/\.?0+$/, '')
    .replace(/^-0$/, '0')
}

export function formatQty(value: Numeric, dp = 3): string {
  return trim(toNumber(value), dp)
}

export function formatMoney(
  value: Numeric,
  options: { currency?: string; dp?: number; signed?: boolean } = {},
): string {
  const { currency = 'INR', dp = 2 } = options
  const n = toNumber(value)
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: dp,
      maximumFractionDigits: dp,
    }).format(options.signed ? Math.abs(n) : n)
  } catch {
    return `${n.toFixed(dp)} ${currency}`
  }
}

/** Currency formatter factory bound to the active currency setting. */
export function makeMoneyFormatter(currency: string) {
  return (value: Numeric, dp = 2) => formatMoney(value, { currency, dp })
}

export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en', { style: 'currency', currency }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) return value
  const d = value.length <= 10 ? parseISO(value) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatDate(value: string | Date | null | undefined, pattern = 'dd MMM yyyy'): string {
  const d = toDate(value)
  return d ? format(d, pattern) : '—'
}

export function formatDateTime(value: string | Date | null | undefined): string {
  return formatDate(value, 'dd MMM yyyy, HH:mm')
}

export function todayIso(): string {
  const now = new Date()
  const off = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - off).toISOString().slice(0, 10)
}

export function isoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const off = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - off).toISOString().slice(0, 10)
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

/** Normalise a user-typed decimal for the API (no thousands separators). */
export function normalizeDecimalInput(raw: string): string {
  return raw.replace(/[,\s]/g, '').trim()
}

export function percent(value: Numeric, dp = 1): string {
  return `${trim(toNumber(value), dp)}%`
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}
