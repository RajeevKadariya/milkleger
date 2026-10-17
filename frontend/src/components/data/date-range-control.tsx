import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import {
  RANGE_PRESETS,
  type DateRange,
  type RangePreset,
  type RangePresetOption,
} from '@/lib/date-range'

/**
 * Date-range control shared by the reports and the audit log: quick presets
 * plus explicit from/to dates. Editing a date switches the preset to "custom".
 *
 * Either bound may be left empty when the caller passes presets that allow it
 * (e.g. "All time"), which the API reads as "unbounded on that side".
 */
export function DateRangeControl({
  range,
  preset,
  presets = RANGE_PRESETS,
  onPresetChange,
  onRangeChange,
}: {
  range: DateRange
  preset: RangePreset
  presets?: RangePresetOption[]
  onPresetChange: (preset: RangePreset) => void
  onRangeChange: (range: DateRange) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        size="sm"
        value={preset}
        onChange={onPresetChange}
        options={presets}
        aria-label="Date range preset"
      />
      <div className="flex items-center gap-1.5">
        <Input
          type="date"
          value={range.date_from}
          max={range.date_to || undefined}
          onChange={(e) => onRangeChange({ ...range, date_from: e.target.value })}
          className="h-8 w-[9.5rem]"
          aria-label="From date"
        />
        <span aria-hidden className="text-muted-foreground">
          →
        </span>
        <Input
          type="date"
          value={range.date_to}
          min={range.date_from || undefined}
          onChange={(e) => onRangeChange({ ...range, date_to: e.target.value })}
          className="h-8 w-[9.5rem]"
          aria-label="To date"
        />
      </div>
    </div>
  )
}
