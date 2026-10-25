import { useQuery } from '@tanstack/react-query'
import {
  Boxes,
  Command as CommandIcon,
  Factory,
  Moon,
  Package,
  ReceiptText,
  Rows3,
  Search,
  SlidersHorizontal,
  Sun,
  Users,
} from 'lucide-react'
import * as React from 'react'
import { Command } from 'cmdk'
import { useNavigate } from 'react-router-dom'

import { NAV_ITEMS } from '@/app/navigation'
import { useUI } from '@/app/ui-context'
import { customersApi, farmersApi, productsApi } from '@/lib/api/resources'
import { useAuth } from '@/lib/auth/auth-context'
import { formatMoney } from '@/lib/format'
import { useDebounced } from '@/lib/hooks'
import { useHotkey } from '@/lib/hotkeys'
import { prefsStore } from '@/lib/prefs'
import { translateNode, useLanguage } from '@/lib/i18n'

export function CommandPalette() {
  const { commandOpen, setCommandOpen, openQuickEntry } = useUI()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const { t } = useLanguage()
  const prefs = prefsStore.use()

  const [query, setQuery] = React.useState('')
  const debounced = useDebounced(query.trim(), 250)
  const canSearch = debounced.length >= 2

  // Ctrl/⌘+K opens the palette. A modifier combo, so it is safe to fire while typing.
  useHotkey(
    'mod+k',
    (e) => {
      e.preventDefault()
      setCommandOpen(!commandOpen)
    },
    { allowInInput: true },
  )

  React.useEffect(() => {
    if (!commandOpen) setQuery('')
  }, [commandOpen])

  const customers = useQuery({
    queryKey: ['palette', 'customers', debounced],
    queryFn: ({ signal }) => customersApi.list({ q: debounced, page_size: 5 }, signal),
    enabled: commandOpen && canSearch,
    staleTime: 30_000,
  })
  const farmers = useQuery({
    queryKey: ['palette', 'farmers', debounced],
    queryFn: ({ signal }) => farmersApi.list({ q: debounced, page_size: 5 }, signal),
    enabled: commandOpen && canSearch,
    staleTime: 30_000,
  })
  const products = useQuery({
    queryKey: ['palette', 'products', debounced],
    queryFn: ({ signal }) => productsApi.list({ q: debounced, page_size: 5 }, signal),
    enabled: commandOpen && canSearch,
    staleTime: 30_000,
  })

  const run = React.useCallback(
    (fn: () => void) => {
      setCommandOpen(false)
      // Defer so the dialog unmounts before the action fires.
      setTimeout(fn, 0)
    },
    [setCommandOpen],
  )

  const navItems = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin)
  const hasEntityResults =
    (customers.data?.items.length ?? 0) +
      (farmers.data?.items.length ?? 0) +
      (products.data?.items.length ?? 0) >
    0

  return (
    <Command.Dialog
      open={commandOpen}
      onOpenChange={setCommandOpen}
      label="Command palette"
      shouldFilter={!canSearch}
      className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]"
      overlayClassName="fixed inset-0 z-[60] bg-black/40 data-[state=open]:animate-fade-in"
      contentClassName=""
    >
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder={t('Search actions, customers, farmers, products…')}
            className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 font-mono text-2xs text-muted-foreground">
            Esc
          </kbd>
        </div>
        <Command.List className="max-h-[24rem] overflow-y-auto p-1.5">
          <Command.Empty className="px-3 py-6 text-center text-[0.8125rem] text-muted-foreground">
            {t('No matches found.')}
          </Command.Empty>

          <Command.Group
            heading={t('Quick actions')}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            <PaletteItem icon={Boxes} onSelect={() => run(() => openQuickEntry('milk'))}>
              New milk collection
            </PaletteItem>
            <PaletteItem icon={ReceiptText} onSelect={() => run(() => openQuickEntry('sale'))}>
              New sale invoice
            </PaletteItem>
            <PaletteItem icon={ReceiptText} onSelect={() => run(() => openQuickEntry('payment'))}>
              Record customer payment
            </PaletteItem>
            <PaletteItem icon={ReceiptText} onSelect={() => run(() => openQuickEntry('expense'))}>
              Record expense
            </PaletteItem>
            <PaletteItem icon={Factory} onSelect={() => run(() => openQuickEntry('batch'))}>
              New production batch
            </PaletteItem>
            <PaletteItem
              icon={SlidersHorizontal}
              onSelect={() => run(() => openQuickEntry('adjustment'))}
            >
              Adjust stock
            </PaletteItem>
            <PaletteItem
              icon={prefs.theme === 'dark' ? Sun : Moon}
              onSelect={() =>
                run(() =>
                  prefsStore.set({ theme: prefs.theme === 'dark' ? 'light' : 'dark' }),
                )
              }
            >
              Switch to {prefs.theme === 'dark' ? 'light' : 'dark'} theme
            </PaletteItem>
            <PaletteItem
              icon={Rows3}
              onSelect={() =>
                run(() =>
                  prefsStore.set({
                    density: prefs.density === 'compact' ? 'comfortable' : 'compact',
                  }),
                )
              }
            >
              Toggle {prefs.density === 'compact' ? 'comfortable' : 'compact'} density
            </PaletteItem>
          </Command.Group>

          {canSearch ? (
            <>
              <EntityGroup
                heading={t('Customers')}
                icon={Users}
                loading={customers.isFetching}
                items={(customers.data?.items ?? []).map((c) => ({
                  id: `c-${c.id}`,
                  label: c.name,
                  hint: c.code,
                  onSelect: () => run(() => navigate(`/customers?focus=${c.id}`)),
                }))}
              />
              <EntityGroup
                heading={t('Farmers')}
                icon={Users}
                loading={farmers.isFetching}
                items={(farmers.data?.items ?? []).map((f) => ({
                  id: `f-${f.id}`,
                  label: f.name,
                  hint: f.village ?? f.code,
                  onSelect: () => run(() => navigate(`/farmers?focus=${f.id}`)),
                }))}
              />
              <EntityGroup
                heading={t('Products')}
                icon={Package}
                loading={products.isFetching}
                items={(products.data?.items ?? []).map((p) => ({
                  id: `p-${p.id}`,
                  label: p.name,
                  hint: `${p.sku} · ${formatMoney(p.unit_price)}`,
                  onSelect: () => run(() => navigate(`/products?focus=${p.id}`)),
                }))}
              />
              {!hasEntityResults &&
              !customers.isFetching &&
              !farmers.isFetching &&
              !products.isFetching ? (
                <p className="px-3 py-2 text-2xs text-muted-foreground">
                  No entities match “{debounced}”.
                </p>
              ) : null}
            </>
          ) : null}

          <Command.Group
            heading={t('Go to')}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {navItems.map((item) => (
              <PaletteItem
                key={item.path}
                icon={item.icon}
                shortcut={item.path === '/' ? 'G H' : undefined}
                onSelect={() => run(() => navigate(item.path))}
              >
                {t(item.label)}
              </PaletteItem>
            ))}
          </Command.Group>
        </Command.List>
      </div>
    </Command.Dialog>
  )
}

function PaletteItem({
  icon: Icon,
  children,
  onSelect,
  shortcut,
}: {
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
  onSelect: () => void
  shortcut?: string
}) {
  const { t } = useLanguage()
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-[0.8125rem] text-foreground data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
    >
      <Icon className="h-4 w-4 text-muted-foreground" />
      <span className="flex-1">{translateNode(children, t)}</span>
      {shortcut ? <CommandIcon className="h-3 w-3 text-muted-foreground/60" /> : null}
    </Command.Item>
  )
}

function EntityGroup({
  heading,
  icon: Icon,
  items,
  loading,
}: {
  heading: string
  icon: React.ComponentType<{ className?: string }>
  items: Array<{ id: string; label: string; hint?: string; onSelect: () => void }>
  loading: boolean
}) {
  const { t } = useLanguage()
  if (!items.length) return null
  return (
    <Command.Group
      heading={`${heading}${loading ? ` · ${t('searching…')}` : ''}`}
      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground"
    >
      {items.map((item) => (
        <Command.Item
          key={item.id}
          value={`${item.label} ${item.hint ?? ''}`}
          onSelect={item.onSelect}
          className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-[0.8125rem] data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
        >
          <Icon className="h-4 w-4 text-muted-foreground" />
          <span className="flex-1 truncate">{item.label}</span>
          {item.hint ? <span className="text-2xs text-muted-foreground">{item.hint}</span> : null}
        </Command.Item>
      ))}
    </Command.Group>
  )
}
