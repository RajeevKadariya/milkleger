import { isoDaysAgo, todayIso } from '@/lib/format'

/**
 * A from/to date window shared by date-filtered screens.
 *
 * Query params are passed straight to the API, so keep the string index
 * signature — the object doubles as a React Query `Params` record.
 * Either bound may be empty, which means "unbounded on that side".
 */
export interface DateRange {
  [key: string]: string
  date_from: string
  date_to: string
}

export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'month' | 'all' | 'custom'

export interface RangePresetOption {
  value: RangePreset
  label: string
}

/** Presets for aggregated reports, where a concrete window is always needed. */
export const RANGE_PRESETS: RangePresetOption[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
]

/** Presets for an event log, where "everything" is a meaningful window too. */
export const LOG_RANGE_PRESETS: RangePresetOption[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom' },
]

/** An unbounded window — both params are omitted from the request. */
export const ALL_TIME: DateRange = { date_from: '', date_to: '' }

function monthStartIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
}

/** Resolve a preset to a concrete date range (`custom` keeps the current one). */
export function rangeForPreset(preset: RangePreset, current: DateRange): DateRange {
  switch (preset) {
    case 'today':
      return { date_from: todayIso(), date_to: todayIso() }
    case '7d':
      return { date_from: isoDaysAgo(6), date_to: todayIso() }
    case '30d':
      return { date_from: isoDaysAgo(29), date_to: todayIso() }
    case '90d':
      return { date_from: isoDaysAgo(89), date_to: todayIso() }
    case 'month':
      return { date_from: monthStartIso(), date_to: todayIso() }
    case 'all':
      return { ...ALL_TIME }
    default:
      return current
  }
}

/**
 * Keep a typed window valid: if the bounds are inverted, whichever field the
 * user just touched wins and the other follows it.
 */
export function repairRange(next: DateRange, previous: DateRange): DateRange {
  let { date_from, date_to } = next
  if (date_from && date_to && date_from > date_to) {
    if (date_from !== previous.date_from) date_to = date_from
    else date_from = date_to
  }
  return { date_from, date_to }
}
