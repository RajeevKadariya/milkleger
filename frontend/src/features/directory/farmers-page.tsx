import type { ColumnDef } from '@tanstack/react-table'
import { Eye, Pencil, Plus } from 'lucide-react'
import * as React from 'react'
import { useSearchParams } from 'react-router-dom'

import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell, MoneyCell } from '@/components/data/cells'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { FarmerDetailSheet } from '@/features/directory/farmer-detail-sheet'
import { FarmerForm } from '@/features/directory/farmer-form'
import { useFarmers } from '@/lib/api/queries'
import type { Farmer } from '@/lib/api/types'
import { toNumber } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type FarmerFilters = {
  status: string
  sort: string
}

export function FarmersPage() {
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<FarmerFilters>('farmers', {
    status: 'all',
    sort: 'name',
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.status, filters.sort])

  const list = useFarmers({
    page,
    page_size: pageSize,
    q: query || undefined,
    is_active: filters.status === 'all' ? undefined : filters.status === 'active',
    sort: filters.sort,
  })

  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Farmer | null>(null)

  const [searchParams, setSearchParams] = useSearchParams()
  React.useEffect(() => {
    const focus = searchParams.get('focus')
    if (focus && /^\d+$/.test(focus)) {
      setDetailId(Number(focus))
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('focus')
          return next
        },
        { replace: true },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const openCreate = React.useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])
  const openEdit = React.useCallback((farmer: Farmer) => {
    setDetailId(null)
    setEditing(farmer)
    setFormOpen(true)
  }, [])

  const columns = React.useMemo<ColumnDef<Farmer, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Farmer" />,
        cell: ({ row }) => <EntityCell primary={row.original.name} secondary={row.original.code} />,
      },
      {
        accessorKey: 'village',
        header: 'Village',
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.village ?? '—'}</span>,
      },
      {
        accessorKey: 'phone',
        header: 'Phone',
        cell: ({ row }) => (
          <span className="tnum whitespace-nowrap text-muted-foreground">
            {row.original.phone ?? '—'}
          </span>
        ),
      },
      {
        id: 'default_rate_per_liter',
        accessorFn: (row) => toNumber(row.default_rate_per_liter),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Rate / L" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.default_rate_per_liter} tone="muted" />,
      },
      {
        id: 'opening_balance',
        accessorFn: (row) => toNumber(row.opening_balance),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Opening" align="right" />
        ),
        cell: ({ row }) => (
          <MoneyCell
            value={row.original.opening_balance}
            tone={toNumber(row.original.opening_balance) > 0 ? 'warning' : 'muted'}
          />
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? 'success' : 'neutral'}>
            {row.original.is_active ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div
            className="flex justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
            role="presentation"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`View ${row.original.name}`}
              title="View"
              onClick={() => setDetailId(row.original.id)}
            >
              <Eye />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${row.original.name}`}
              title="Edit"
              onClick={() => openEdit(row.original)}
            >
              <Pencil />
            </Button>
          </div>
        ),
      },
    ],
    [openEdit],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Farmers"
        description="Milk suppliers — collection rates, payable balances and statements. Open a farmer to see their collections, ledger and payouts."
        actions={
          <Button onClick={openCreate}>
            <Plus />
            New farmer
          </Button>
        }
      />

      <DataTable<Farmer>
        tableId="farmers"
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
        onRowClick={(farmer) => setDetailId(farmer.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, code, phone or village…"
        emptyTitle="No farmers match these filters"
        emptyDescription="Try clearing the filters or add a new farmer."
        emptyAction={
          <Button variant="secondary" onClick={openCreate}>
            <Plus /> New farmer
          </Button>
        }
        filters={
          <>
            <Select value={filters.status} onValueChange={(v) => setFilters({ status: v })}>
              <SelectTrigger className="h-8 w-[8.5rem]" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.sort} onValueChange={(v) => setFilters({ sort: v })}>
              <SelectTrigger className="h-8 w-[9.5rem]" aria-label="Sort by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Sort: name</SelectItem>
                <SelectItem value="code">Sort: code</SelectItem>
                <SelectItem value="created_at">Sort: newest</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'New farmer'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update contact details, rate and status.'
                : 'Add a milk supplier. A code is generated automatically.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {formOpen ? (
              <FarmerForm
                key={editing?.id ?? 'new'}
                farmer={editing}
                onDone={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <FarmerDetailSheet
        farmerId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={openEdit}
      />
    </div>
  )
}
