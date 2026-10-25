import {
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Moon,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Settings2,
  SkipForward,
  Sun,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import * as React from 'react'

import { StatCard } from '@/components/data/stat-card'
import { ErrorState } from '@/components/feedback/error-state'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { SkeletonRows } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toast'
import {
  useConfirmDelivery,
  useCorrectDelivery,
  useDeliveryPreview,
  useDeliveryProfiles,
  useProducts,
} from '@/lib/api/queries'
import type { Shift } from '@/lib/api/types'
import { useAuth } from '@/lib/auth/auth-context'
import { useLanguage } from '@/lib/i18n'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatQty,
  normalizeDecimalInput,
  toNumber,
  todayIso,
} from '@/lib/format'
import { cn } from '@/lib/utils'

import { AddProductDialog } from './add-product-dialog'
import { ConfirmDeliveryDialog } from './confirm-delivery-dialog'
import {
  buildLines,
  clearDraft,
  defaultShift,
  draftHasChanges,
  draftKey,
  formatUnitTotals,
  isQuantityValid,
  lineKey,
  loadDraft,
  makeExtraRow,
  saveDraft,
  summarise,
  toItemInputs,
  unitLabel,
  validateLines,
  type DeliveryEdits,
  type DeliveryExtra,
  type DeliveryLine,
  type ExtraCustomer,
  type ExtraProduct,
} from './delivery-utils'
import { RegularCustomersDialog } from './regular-customers-dialog'
import { SetUsualDialog } from './set-usual-dialog'

const SHIFT_LABEL: Record<Shift, string> = { morning: 'morning', evening: 'evening' }

/**
 * The daily delivery register.
 *
 * The table is a working copy: every row starts at the customer's saved
 * quantity, the user edits only the exceptions, and nothing is written until
 * "Confirm register". Drafts survive a reload via localStorage.
 */
export function DailyDeliveriesPage() {
  const { isAdmin } = useAuth()
  const { t } = useLanguage()
  const [date, setDate] = React.useState(todayIso)
  const [shift, setShift] = React.useState<Shift>(() => defaultShift())
  const [search, setSearch] = React.useState('')
  const [onlyChanged, setOnlyChanged] = React.useState(false)
  const [edits, setEdits] = React.useState<DeliveryEdits>({})
  const [extras, setExtras] = React.useState<DeliveryExtra[]>([])
  /** Saved lines removed in the current correction; omitted from the payload. */
  const [removedKeys, setRemovedKeys] = React.useState<string[]>([])
  const [hydratedKey, setHydratedKey] = React.useState<string | null>(null)
  const [draftRestored, setDraftRestored] = React.useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [manageOpen, setManageOpen] = React.useState(false)
  const [addProductOpen, setAddProductOpen] = React.useState(false)
  const [usualLine, setUsualLine] = React.useState<DeliveryLine | null>(null)
  const [correcting, setCorrecting] = React.useState(false)
  const [correctionReason, setCorrectionReason] = React.useState('')
  const [actionError, setActionError] = React.useState<string | null>(null)
  const inputRefs = React.useRef<Map<string, HTMLInputElement>>(new Map())

  const preview = useDeliveryPreview(date, shift)
  const profiles = useDeliveryProfiles(false)
  const products = useProducts({
    page: 1,
    page_size: 200,
    is_active: true,
    sellable_only: true,
  })
  const confirm = useConfirmDelivery()
  const correct = useCorrectDelivery()

  const activeKey = draftKey(date, shift)

  // Restore (or start) the draft for this date + shift.
  React.useEffect(() => {
    const draft = loadDraft(activeKey)
    setEdits(draft?.edits ?? {})
    setExtras(draft?.extras ?? [])
    setRemovedKeys([])
    setDraftRestored(draftHasChanges(draft) ? (draft?.savedAt ?? null) : null)
    setHydratedKey(activeKey)
    setCorrecting(false)
    setCorrectionReason('')
    setActionError(null)
  }, [activeKey])

  const productRows = React.useMemo(() => preview.data?.rows ?? [], [preview.data])
  const saved = preview.data?.saved_register ?? null
  const readOnly = Boolean(saved) && !correcting

  // A confirmed register is history, not a draft. Drop any stale pre-confirm
  // draft instead of painting it over the frozen rows. Do not interfere while
  // an admin is actively correcting it (a profile edit can refetch the preview).
  React.useEffect(() => {
    if (!saved || correcting) return
    setEdits({})
    setExtras([])
    setRemovedKeys([])
    setDraftRestored(null)
    clearDraft(activeKey)
  }, [saved, activeKey, correcting])

  // Persist only once the matching draft has been hydrated and only before
  // confirmation, so switching dates can never copy yesterday's edits into
  // today's register (and a correction never leaves a misleading draft).
  React.useEffect(() => {
    if (hydratedKey !== activeKey || saved) return
    saveDraft(activeKey, edits, extras)
    if (Object.keys(edits).length === 0 && extras.length === 0) setDraftRestored(null)
  }, [edits, extras, activeKey, hydratedKey, saved])

  const customersById = React.useMemo(() => {
    const map = new Map<number, ExtraCustomer>()
    for (const row of productRows) {
      if (!map.has(row.customer_id)) {
        map.set(row.customer_id, {
          id: row.customer_id,
          name: row.customer_name,
          code: row.customer_code,
          phone: row.phone,
        })
      }
    }
    return map
  }, [productRows])

  const productsById = React.useMemo(() => {
    const map = new Map<number, ExtraProduct>()
    for (const product of products.data?.items ?? []) {
      map.set(product.id, {
        id: product.id,
        name: product.name,
        unit: product.unit,
        unit_price: product.unit_price,
      })
    }
    return map
  }, [products.data])

  // Extras are local until confirmation. Resolve names/prices from the live
  // product list so a draft never carries stale prices.
  const extraRows = React.useMemo(
    () =>
      extras.flatMap((extra) => {
        const customer = customersById.get(extra.customer_id)
        const product = productsById.get(extra.product_id)
        return customer && product ? [makeExtraRow(extra, customer, product)] : []
      }),
    [extras, customersById, productsById],
  )

  const rows = React.useMemo(
    () =>
      [...productRows, ...extraRows].filter(
        (row) => !removedKeys.includes(lineKey(row)),
      ),
    [productRows, extraRows, removedKeys],
  )
  const lines = React.useMemo(() => buildLines(rows, edits), [rows, edits])
  const summary = React.useMemo(() => summarise(lines), [lines])
  const problem = lines.length > 0 ? validateLines(lines) : null
  /** Edits or extras that exist only in this browser, not in the ledger. */
  const hasDraft = Object.keys(edits).length > 0 || extras.length > 0
  const existingProducts = React.useMemo(
    () =>
      [...productRows, ...extraRows].map((row) => ({
        customer_id: row.customer_id,
        product_id: row.product_id,
      })),
    [productRows, extraRows],
  )

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase()
    return lines.filter((line) => {
      if (
        term &&
        !`${line.customer_name} ${line.customer_code} ${line.phone ?? ''} ${line.product_name}`
          .toLowerCase()
          .includes(term)
      ) {
        return false
      }
      if (onlyChanged && !line.changed && !line.skipped && !line.isExtra) return false
      return true
    })
  }, [lines, search, onlyChanged])

  const setQuantity = (line: DeliveryLine, value: string) => {
    setEdits((prev) => ({
      ...prev,
      [line.key]: {
        quantity: value,
        skipped: prev[line.key]?.skipped ?? line.skipped,
        notes: prev[line.key]?.notes ?? (line.notes ?? ''),
      },
    }))
  }

  const toggleSkip = (line: DeliveryLine) => {
    if (line.isExtra) return
    const nextSkipped = !line.skipped
    setEdits((prev) => {
      const current = prev[line.key]
      const currentQuantity = Number(
        normalizeDecimalInput(current?.quantity ?? line.quantityInput),
      )
      return {
        ...prev,
        [line.key]: {
          quantity:
            currentQuantity > 0
              ? (current?.quantity ?? line.quantityInput)
              : formatQty(line.usual_quantity),
          skipped: nextSkipped,
          notes: current?.notes ?? (line.notes ?? ''),
        },
      }
    })
  }

  const resetLine = (key: string) => {
    setEdits((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const focusNext = (key: string) => {
    const index = filtered.findIndex((line) => line.key === key)
    const next = filtered[index + 1]
    if (next) {
      const input = inputRefs.current.get(next.key)
      input?.focus()
      input?.select()
    }
  }

  const removeLine = (line: DeliveryLine) => {
    if (!line.isExtra) return
    const isDraftExtra = extras.some(
      (extra) =>
        extra.customer_id === line.customer_id && extra.product_id === line.product_id,
    )
    if (isDraftExtra) {
      setExtras((prev) =>
        prev.filter(
          (extra) =>
            !(
              extra.customer_id === line.customer_id &&
              extra.product_id === line.product_id
            ),
        ),
      )
    } else {
      // A saved one-off line is removed by omitting it from the correction.
      setRemovedKeys((prev) => (prev.includes(line.key) ? prev : [...prev, line.key]))
    }
    resetLine(line.key)
  }

  const discardDraft = () => {
    clearDraft(activeKey)
    setEdits({})
    setExtras([])
    setRemovedKeys([])
    setDraftRestored(null)
    setActionError(null)
  }

  const handleConfirm = async (notes: string) => {
    setActionError(null)
    const issue = validateLines(lines)
    if (issue) {
      setActionError(issue)
      return
    }
    try {
      await confirm.mutateAsync({
        delivery_date: date,
        shift,
        notes: notes || null,
        items: toItemInputs(lines),
      })
      clearDraft(activeKey)
      setEdits({})
      setExtras([])
      setRemovedKeys([])
      setDraftRestored(null)
      setConfirmOpen(false)
      toast.success('Delivery register confirmed')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not confirm the register.')
    }
  }

  const handleCorrect = async () => {
    if (!saved) return
    setActionError(null)
    const issue = validateLines(lines)
    if (issue) {
      setActionError(issue)
      return
    }
    if (correctionReason.trim().length < 3) {
      setActionError('Enter a reason (at least 3 characters) for the correction.')
      return
    }
    try {
      await correct.mutateAsync({
        id: saved.id,
        body: { reason: correctionReason.trim(), items: toItemInputs(lines) },
      })
      clearDraft(activeKey)
      setEdits({})
      setExtras([])
      setRemovedKeys([])
      setDraftRestored(null)
      setCorrecting(false)
      setCorrectionReason('')
      toast.success('Register corrected')
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not correct the register.')
    }
  }

  const cancelCorrection = () => {
    setCorrecting(false)
    setCorrectionReason('')
    setEdits({})
    setExtras([])
    setRemovedKeys([])
    setActionError(null)
  }

  const showNoProfiles = !profiles.isLoading && (profiles.data?.length ?? 0) === 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="Daily deliveries"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setAddProductOpen(true)}
              disabled={readOnly || lines.length === 0}
              title={
                readOnly ? t('Start a correction to add a product to this register') : undefined
              }
            >
              <Plus />
              Add product
            </Button>
            <Button variant="secondary" onClick={() => setManageOpen(true)}>
              <Settings2 />
              Manage regulars
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 shadow-card lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={date}
            max={todayIso()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label={t('Delivery date')}
            className="h-8 w-[9.5rem]"
          />
          <Segmented
            aria-label={t('Delivery shift')}
            value={shift}
            onChange={setShift}
            options={[
              { value: 'morning', label: t('Morning'), icon: <Sun className="h-3.5 w-3.5" /> },
              { value: 'evening', label: t('Evening'), icon: <Moon className="h-3.5 w-3.5" /> },
            ]}
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDate(todayIso())
              setShift(defaultShift())
            }}
          >
            Today
          </Button>
          {preview.isFetching && preview.data ? (
            <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              <RotateCw className="h-3 w-3 animate-spin" /> {t('Updating')}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search customer or product…')}
              aria-label={t('Search customers or products')}
              className="h-8 pl-8"
            />
          </div>
          <label className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
            <Switch id="only-changed" checked={onlyChanged} onCheckedChange={setOnlyChanged} />
            {t('Only changes')}
          </label>
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive-muted/40 px-3 py-2 text-[0.8125rem] text-destructive"
        >
          <span className="flex items-start gap-1.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded p-0.5 hover:bg-destructive/10"
            aria-label={t('Dismiss error')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {preview.isError ? (
        <ErrorState
          title="Could not load the delivery register"
          error={preview.error}
          onRetry={() => preview.refetch()}
        />
      ) : preview.isLoading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <SkeletonRows rows={8} />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Customers"
              value={summary.deliveredCustomers}
              hint={
                summary.skippedCustomers > 0
                  ? t('{count} fully skipped this {shift}', {
                      count: summary.skippedCustomers,
                      shift: t(SHIFT_LABEL[shift]),
                    })
                  : t('All {count} regulars delivered', { count: summary.customers })
              }
              icon={Users}
              tone="info"
            />
            <StatCard
              label="Quantity"
              value={formatUnitTotals(summary.byUnit)}
              hint={t(
                summary.items === 1
                  ? '{count} item across all products'
                  : '{count} items across all products',
                { count: summary.items },
              )}
              icon={Package}
            />
            <StatCard
              label="Expected revenue"
              value={formatMoney(summary.revenue)}
              hint={t('At the saved price of each product')}
              icon={IndianRupee}
              tone="positive"
            />
            <StatCard
              label="Changes"
              value={summary.changed + summary.extras}
              hint={
                summary.changed > 0 && summary.extras > 0
                  ? t('{count} changed · {count2} extra', {
                      count: summary.changed,
                      count2: summary.extras,
                    })
                  : summary.extras > 0
                    ? t(
                        summary.extras === 1
                          ? '{count} extra product added'
                          : '{count} extra products added',
                        { count: summary.extras },
                      )
                    : summary.skippedItems > 0
                      ? t('{count} skipped items', { count: summary.skippedItems })
                      : t('Quantities differing from usual')
              }
              icon={Pencil}
              tone={
                summary.changed > 0 || summary.skippedItems > 0 || summary.extras > 0
                  ? 'warning'
                  : 'default'
              }
            />
          </div>

          {saved ? (
            <div className="flex flex-col gap-2 rounded-xl border border-success/30 bg-success-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <div>
                  <p className="text-[0.8125rem] font-medium text-foreground">
                    {t('Confirmed for {date} ({shift}) by {user} · {time}', {
                      date: formatDate(saved.register_date),
                      shift: t(SHIFT_LABEL[saved.shift]),
                      user: saved.confirmed_by_name ?? t('unknown user'),
                      time: formatDateTime(saved.confirmed_at),
                    })}
                  </p>
                  <p className="text-2xs text-muted-foreground">
                    {t('{count} customers · {count2} items · {qty} · {amount} expected', {
                      count: saved.customer_count,
                      count2: saved.item_count,
                      qty: formatUnitTotals(
                        saved.totals_by_unit.map((total) => ({
                          unit: total.unit,
                          quantity: toNumber(total.quantity),
                        })),
                      ),
                      amount: formatMoney(saved.total_amount),
                    })}
                    {saved.correction_count > 0
                      ? t(' · corrected {count}× — {reason}', {
                          count: saved.correction_count,
                          reason: saved.last_correction_reason ?? '',
                        })
                      : ''}
                  </p>
                </div>
              </div>
              {isAdmin && !correcting ? (
                <Button size="sm" variant="secondary" onClick={() => setCorrecting(true)}>
                  <Pencil />
                  Correct register
                </Button>
              ) : null}
            </div>
          ) : null}

          {!saved && hasDraft ? (
            <div className="flex flex-col gap-2 rounded-lg border border-info/30 bg-info-muted/40 px-3 py-2 text-[0.8125rem] sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-1.5 text-info">
                <RotateCcw className="h-3.5 w-3.5" />
                {draftRestored
                  ? t('Unsaved draft restored from {time}.', {
                      time: formatDateTime(draftRestored),
                    })
                  : t('Unsaved changes are kept on this device until you confirm.')}
              </span>
              <Button variant="ghost" size="sm" onClick={discardDraft}>
                Discard draft
              </Button>
            </div>
          ) : null}

          {saved && correcting ? (
            <div className="rounded-xl border border-warning/40 bg-warning-muted/30 p-3">
              <p className="text-[0.8125rem] font-medium text-foreground">
                {t('Correction mode — edit the quantities below, then record why.')}
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="correction-reason"
                    className="mb-1 block text-[0.8125rem] font-medium text-foreground"
                  >
                    {t('Reason')}
                  </label>
                  <Input
                    id="correction-reason"
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder={t('e.g. Hotel Blue Lagoon returned 5 L')}
                    invalid={correctionReason.length > 0 && correctionReason.trim().length < 3}
                  />
                </div>
                <Button onClick={handleCorrect} loading={correct.isPending}>
                  Save correction
                </Button>
                <Button variant="ghost" onClick={cancelCorrection}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {lines.length === 0 ? (
            showNoProfiles ? (
              <div className="rounded-xl border border-border bg-card">
                <EmptyState
                  icon={Users}
                  title="No regular customers yet"
                  description="Add the customers who receive a standing delivery. Their usual quantity will pre-fill every register."
                  action={
                    <Button onClick={() => setManageOpen(true)}>
                      <Settings2 />
                      Manage regulars
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card">
                <EmptyState
                  icon={Moon}
                  title={t('No {shift} regulars', { shift: t(SHIFT_LABEL[shift]) })}
                  description={t('Nobody is set up for a {shift} delivery. Add one, or switch the shift above.', {
                    shift: t(SHIFT_LABEL[shift]),
                  })}
                  action={
                    <Button variant="secondary" onClick={() => setManageOpen(true)}>
                      <Settings2 />
                      Manage regulars
                    </Button>
                  }
                />
              </div>
            )
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <div className="max-h-[58vh] overflow-auto">
                <table className="w-full border-collapse text-[0.8125rem]">
                  <caption className="sr-only">
                    {t('{shift} deliveries for {date}', {
                      shift: t(SHIFT_LABEL[shift]),
                      date: formatDate(date),
                    })}
                  </caption>
                  <thead className="sticky top-0 z-10 bg-muted/70">
                    <tr className="border-b border-border text-left text-2xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="px-3 py-2 font-semibold">
                        {t('Customer')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        {t('Usual')}
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        {t('Today')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        {t('Price')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        {t('Amount')}
                      </th>
                      <th scope="col" className="px-3 py-2 font-semibold">
                        {t('Status')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">
                        {t('Actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((line) => (
                      <tr
                        key={line.key}
                        className={cn(
                          'border-b border-border/70 transition-colors last:border-0',
                          line.skipped && 'bg-muted/40',
                          line.changed && 'bg-warning-muted/25',
                        )}
                      >
                        <td className="px-3 py-1.5">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                            {line.customer_name}
                            {line.isExtra ? <Badge variant="info">extra</Badge> : null}
                          </p>
                          <p className="text-2xs text-muted-foreground">
                            {line.product_name} · {line.customer_code}
                            {line.phone ? ` · ${line.phone}` : ''}
                          </p>
                        </td>
                        <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                          {line.isExtra
                            ? '—'
                            : `${formatQty(line.usual_quantity)} ${unitLabel(line.product_unit)}`}
                        </td>
                        <td className="px-3 py-1.5">
                          {line.skipped ? (
                            <span className="text-2xs font-medium text-warning">{t('Not delivered')}</span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Input
                                ref={(el) => {
                                  if (el) inputRefs.current.set(line.key, el)
                                  else inputRefs.current.delete(line.key)
                                }}
                                aria-label={`Today's quantity for ${line.customer_name} — ${line.product_name}`}
                                inputMode="decimal"
                                value={line.quantityInput}
                                disabled={readOnly}
                                invalid={!isQuantityValid(line)}
                                onChange={(e) => setQuantity(line, e.target.value)}
                                onFocus={(e) => e.target.select()}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    focusNext(line.key)
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault()
                                    resetLine(line.key)
                                  }
                                }}
                                className={cn(
                                  'h-8 w-20 text-right',
                                  line.changed && 'border-warning',
                                )}
                              />
                              <span className="text-2xs text-muted-foreground">
                                {unitLabel(line.product_unit)}
                              </span>
                              {line.changed ? <Badge variant="warning">changed</Badge> : null}
                            </div>
                          )}
                        </td>
                        <td className="tnum px-3 py-1.5 text-right text-muted-foreground">
                          {formatMoney(line.unit_price)}
                          <span className="text-2xs">/{unitLabel(line.product_unit)}</span>
                        </td>
                        <td className="tnum px-3 py-1.5 text-right font-medium text-foreground">
                          {formatMoney(line.amountValue)}
                        </td>
                        <td className="px-3 py-1.5">
                          {line.skipped ? (
                            <Badge variant="warning">Skipped</Badge>
                          ) : (
                            <Badge variant="success">Delivered</Badge>
                          )}
                        </td>
                        <td className="px-3 py-1.5">
                          <div className="flex items-center justify-end gap-0.5">
                            {!readOnly && line.changed ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => resetLine(line.key)}
                                aria-label={`Revert ${line.customer_name}'s ${line.product_name} to the usual quantity`}
                                title="Revert to usual"
                              >
                                <Undo2 />
                              </Button>
                            ) : null}
                            {!readOnly && !line.isExtra ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => toggleSkip(line)}
                                aria-label={
                                  line.skipped
                                    ? `Restore ${line.customer_name}'s ${line.product_name}`
                                    : `Skip ${line.customer_name}'s ${line.product_name} today`
                                }
                                title={line.skipped ? 'Restore delivery' : 'Skip today'}
                              >
                                {line.skipped ? <RotateCcw /> : <SkipForward />}
                              </Button>
                            ) : null}
                            {!readOnly && line.isExtra ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => removeLine(line)}
                                aria-label={`Remove ${line.product_name} for ${line.customer_name}`}
                                title="Remove extra product"
                              >
                                <Trash2 />
                              </Button>
                            ) : null}
                            {line.profile_id && !line.skipped ? (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => setUsualLine(line)}
                                aria-label={`Set ${line.customer_name}'s usual quantity for ${line.product_name}`}
                                title="Set as usual"
                              >
                                <Pencil />
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filtered.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No customers match"
                  description="Try a different search or turn off “Only changes”."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSearch('')
                        setOnlyChanged(false)
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : null}

              <div className="flex flex-col gap-2 border-t border-border bg-card/95 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-muted-foreground">
                  <span>
                    {t('{count} items delivered', { count: summary.deliveredItems })}
                  </span>
                  <span>
                    {t('{count} customers', { count: summary.customers })}
                  </span>
                  <span>
                    <strong className="tnum text-foreground">
                      {formatUnitTotals(summary.byUnit)}
                    </strong>
                  </span>
                  <span>
                    <strong className="tnum text-foreground">{formatMoney(summary.revenue)}</strong>{' '}
                    {t('expected')}
                  </span>
                  {summary.changed > 0 ? (
                    <Badge variant="warning">{t('{count} changed', { count: summary.changed })}</Badge>
                  ) : null}
                  {summary.extras > 0 ? (
                    <Badge variant="info">
                      {t('{count} extras', { count: summary.extras })}
                    </Badge>
                  ) : null}
                  {summary.skippedItems > 0 ? (
                    <Badge variant="neutral">{t('{count} skipped', { count: summary.skippedItems })}</Badge>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {problem ? (
                    <p className="text-2xs text-destructive">{problem}</p>
                  ) : !saved ? (
                    <p className="text-2xs text-muted-foreground">
                      {t('Nothing is saved until you confirm.')}
                    </p>
                  ) : !correcting ? (
                    <p className="text-2xs text-muted-foreground">
                      {t('Confirmed registers cannot be edited.')}
                    </p>
                  ) : null}
                  {!saved ? (
                    <Button
                      onClick={() => setConfirmOpen(true)}
                      disabled={Boolean(problem) || lines.length === 0}
                    >
                      <CheckCircle2 />
                      Confirm register
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <AddProductDialog
        open={addProductOpen}
        onOpenChange={setAddProductOpen}
        customers={[...customersById.values()]}
        products={[...productsById.values()]}
        existing={existingProducts}
        onAdd={(extra) => setExtras((prev) => [...prev, extra])}
      />

      <ConfirmDeliveryDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        date={date}
        shift={shift}
        lines={lines}
        summary={summary}
        loading={confirm.isPending}
        error={actionError}
        onConfirm={handleConfirm}
      />

      <SetUsualDialog
        open={Boolean(usualLine)}
        onOpenChange={(open) => {
          if (!open) setUsualLine(null)
        }}
        line={usualLine}
        onSaved={() => {
          if (usualLine) resetLine(usualLine.key)
        }}
      />

      <RegularCustomersDialog open={manageOpen} onOpenChange={setManageOpen} />
    </div>
  )
}
