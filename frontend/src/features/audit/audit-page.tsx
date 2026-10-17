import type { ColumnDef } from '@tanstack/react-table'
import { Eye, X } from 'lucide-react'
import * as React from 'react'

import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { DateRangeControl } from '@/components/data/date-range-control'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AuditDetailSheet } from '@/features/audit/audit-detail-sheet'
import { ENTITY_GROUPS, actionLabel, actionTone, entityLabel } from '@/features/audit/constants'
import { useAuditActions, useAuditLogs, useUsers } from '@/lib/api/queries'
import type { AuditLog } from '@/lib/api/types'
import {
  LOG_RANGE_PRESETS,
  rangeForPreset,
  repairRange,
  type DateRange,
  type RangePreset,
} from '@/lib/date-range'
import { formatDateTime } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

interface AuditFilters {
  [key: string]: string
  preset: RangePreset
  date_from: string
  date_to: string
  action: string
  entity_type: string
  actor_id: string
}

const DEFAULT_FILTERS: AuditFilters = {
  // The trail is "everything" by nature, so start unbounded rather than
  // silently hiding older events behind a 30-day window.
  preset: 'all',
  date_from: '',
  date_to: '',
  action: 'all',
  entity_type: 'all',
  actor_id: 'all',
}

export function AuditPage() {
  const [filters, setFilters, resetFilters] = usePersistentFilters<AuditFilters>(
    'audit',
    DEFAULT_FILTERS,
  )
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)
  const [selected, setSelected] = React.useState<AuditLog | null>(null)

  const range: DateRange = { date_from: filters.date_from, date_to: filters.date_to }

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.date_from, filters.date_to, filters.action, filters.entity_type, filters.actor_id])

  const list = useAuditLogs({
    page,
    page_size: pageSize,
    q: query || undefined,
    date_from: filters.date_from || undefined,
    date_to: filters.date_to || undefined,
    action: filters.action === 'all' ? undefined : filters.action,
    entity_type: filters.entity_type === 'all' ? undefined : filters.entity_type,
    actor_id: filters.actor_id === 'all' ? undefined : Number(filters.actor_id),
  })

  const actions = useAuditActions()
  const users = useUsers({ page_size: 100 })

  const handlePreset = (preset: RangePreset) => {
    if (preset === 'custom') {
      setFilters({ preset })
      return
    }
    const next = rangeForPreset(preset, range)
    setFilters({ preset, date_from: next.date_from, date_to: next.date_to })
  }

  const handleRange = (next: DateRange) => {
    setFilters({ preset: 'custom', ...repairRange(next, range) })
  }

  const isFiltered =
    query !== '' ||
    filters.action !== 'all' ||
    filters.entity_type !== 'all' ||
    filters.actor_id !== 'all' ||
    filters.date_from !== '' ||
    filters.date_to !== ''

  const clearFilters = React.useCallback(() => {
    setSearch('')
    resetFilters()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetFilters])

  const columns = React.useMemo<ColumnDef<AuditLog, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: ({ column }) => <DataTableColumnHeader column={column} title="When" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDateTime(row.original.created_at)}
          </span>
        ),
      },
      {
        id: 'action',
        accessorFn: (row) => row.action,
        header: ({ column }) => <DataTableColumnHeader column={column} title="Action" />,
        cell: ({ row }) => (
          <Badge variant={actionTone(row.original.action)}>{actionLabel(row.original.action)}</Badge>
        ),
      },
      {
        id: 'entity',
        accessorFn: (row) => `${row.entity_type} ${row.entity_id ?? ''}`.trim(),
        header: ({ column }) => <DataTableColumnHeader column={column} title="Entity" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            <span className="text-foreground">{entityLabel(row.original.entity_type)}</span>
            {row.original.entity_id ? (
              <span className="tnum text-muted-foreground"> #{row.original.entity_id}</span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'actor',
        accessorFn: (row) => row.actor_email ?? '',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Actor" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {row.original.actor_email ?? 'System'}
          </span>
        ),
      },
      {
        id: 'summary',
        accessorFn: (row) => row.summary ?? '',
        header: 'Summary',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="block max-w-[22rem] truncate text-foreground" title={row.original.summary ?? ''}>
            {row.original.summary ?? '—'}
          </span>
        ),
      },
      {
        id: 'ip_address',
        accessorFn: (row) => row.ip_address ?? '',
        header: 'IP',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tnum text-muted-foreground">{row.original.ip_address ?? '—'}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div
            className="flex justify-end"
            onClick={(event) => event.stopPropagation()}
            role="presentation"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              title="View details"
              aria-label={`View details for ${actionLabel(row.original.action)} event #${row.original.id}`}
              onClick={() => setSelected(row.original)}
            >
              <Eye />
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="An append-only record of every sign-in, money movement and stock change. Nothing here can be edited or deleted — open a row to see the recorded field-level detail."
        actions={
          isFiltered ? (
            <Button variant="outline" onClick={clearFilters}>
              <X />
              Clear filters
            </Button>
          ) : undefined
        }
      />

      <DateRangeControl
        range={range}
        preset={filters.preset}
        presets={LOG_RANGE_PRESETS}
        onPresetChange={handlePreset}
        onRangeChange={handleRange}
      />

      <DataTable<AuditLog>
        tableId="audit"
        columns={columns}
        data={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={list.data?.page ?? page}
        pageSize={list.data?.page_size ?? pageSize}
        pages={list.data?.pages ?? 1}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        isLoading={list.isLoading}
        isFetching={list.isFetching}
        isError={list.isError}
        error={list.error}
        onRetry={list.refetch}
        onRowClick={setSelected}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search summary, actor or entity id…"
        emptyTitle={isFiltered ? 'No audit entries match these filters' : 'Nothing recorded yet'}
        emptyDescription={
          isFiltered
            ? 'Widen the date range or clear a filter to see more of the trail.'
            : 'Actions taken in the workspace will appear here.'
        }
        emptyAction={
          isFiltered ? (
            <Button variant="secondary" onClick={clearFilters}>
              <X />
              Clear filters
            </Button>
          ) : undefined
        }
        filters={
          <>
            <Select
              value={filters.action}
              onValueChange={(value) => setFilters({ action: value })}
            >
              <SelectTrigger className="h-8 w-[11.5rem]" aria-label="Action">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="all">All actions</SelectItem>
                {(actions.data ?? []).map((action) => (
                  <SelectItem key={action} value={action}>
                    {actionLabel(action)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={filters.entity_type}
              onValueChange={(value) => setFilters({ entity_type: value })}
            >
              <SelectTrigger className="h-8 w-[10.5rem]" aria-label="Entity type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="all">All entities</SelectItem>
                {ENTITY_GROUPS.map((group) => (
                  <SelectGroup key={group.group}>
                    <SelectLabel>{group.group}</SelectLabel>
                    {group.options.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.actor_id} onValueChange={(value) => setFilters({ actor_id: value })}>
              <SelectTrigger className="h-8 w-[12.5rem]" aria-label="Actor">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                <SelectItem value="all">Anyone</SelectItem>
                {(users.data?.items ?? []).map((user) => (
                  <SelectItem key={user.id} value={String(user.id)}>
                    {user.email}
                    {user.is_active ? '' : ' (inactive)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />

      <AuditDetailSheet entry={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
