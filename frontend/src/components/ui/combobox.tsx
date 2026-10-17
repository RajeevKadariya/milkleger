import { Check, ChevronsUpDown } from 'lucide-react'
import * as React from 'react'
import { Command } from 'cmdk'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface ComboboxOption {
  value: string
  label: string
  hint?: string
  keywords?: string
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyText = 'No results found.',
  disabled,
  id,
  invalid,
  className,
  renderValue,
}: {
  value: string | undefined
  onChange: (value: string) => void
  options: ComboboxOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  id?: string
  invalid?: boolean
  className?: string
  renderValue?: (option: ComboboxOption | undefined) => React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const selected = options.find((o) => o.value === value)

  React.useEffect(() => {
    if (!open) setSearch('')
  }, [open])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="secondary"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            'h-9 w-full justify-between px-3 font-normal',
            !selected && 'text-muted-foreground/80',
            invalid && 'border-destructive ring-1 ring-destructive/30',
            className,
          )}
        >
          <span className="truncate">
            {renderValue ? renderValue(selected) : (selected?.label ?? placeholder)}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[16rem] p-0"
        align="start"
      >
        <Command shouldFilter className="flex flex-col">
          <div className="flex items-center border-b border-border px-3">
            <Command.Input
              autoFocus
              value={search}
              onValueChange={setSearch}
              placeholder={searchPlaceholder}
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
            />
          </div>
          <Command.List className="max-h-64 overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-[0.8125rem] text-muted-foreground">
              {emptyText}
            </Command.Empty>
            {options.map((option) => (
              <Command.Item
                key={option.value}
                value={`${option.label} ${option.hint ?? ''} ${option.keywords ?? ''}`}
                onSelect={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[0.8125rem] data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
              >
                <Check
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 text-primary',
                    option.value === value ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <span className="flex-1 truncate">{option.label}</span>
                {option.hint ? (
                  <span className="shrink-0 text-2xs text-muted-foreground">{option.hint}</span>
                ) : null}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
