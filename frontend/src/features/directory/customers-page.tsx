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
import { CustomerDetailSheet } from '@/features/directory/customer-detail-sheet'
import { CustomerForm } from '@/features/directory/customer-form'
import { useCustomers } from '@/lib/api/queries'
import type { Customer } from '@/lib/api/types'
import { toNumber } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type CustomerFilters = {
  status: string
  type: string
  sort: string
}

export function CustomersPage() {
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<CustomerFilters>('customers', {
    status: 'all',
    type: 'all',
    sort: 'name',
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.status, filters.type, filters.sort])

  const list = useCustomers({
    page,
    page_size: pageSize,
    q: query || undefined,
    is_active: filters.status === 'all' ? undefined : filters.status === 'active',
    is_walk_in: filters.type === 'all' ? undefined : filters.type === 'walk-in',
    sort: filters.sort,
  })

  const [detailId, setDetailId] = React.useState<number | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Customer | null>(null)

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
  const openEdit = React.useCallback((customer: Customer) => {
    setDetailId(null)
    setEditing(customer)
    setFormOpen(true)
  }, [])

  const columns = React.useMemo<ColumnDef<Customer, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Customer" />,
        cell: ({ row }) => <EntityCell primary={row.original.name} secondary={row.original.code} />,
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
        id: 'credit_limit',
        accessorFn: (row) => toNumber(row.credit_limit),
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Credit limit" align="right" />
        ),
        cell: ({ row }) => <MoneyCell value={row.original.credit_limit} tone="muted" />,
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
        id: 'type',
        header: 'Type',
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={row.original.is_walk_in ? 'neutral' : 'info'}>
            {row.original.is_walk_in ? 'Walk-in' : 'Account'}
          </Badge>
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
        title="Customers"
        description="Buyers and accounts — credit limits, balances and statements. Open a customer to see their ledger, invoices and receipts."
        actions={
          <Button onClick={openCreate}>
            <Plus />
            New customer
          </Button>
        }
      />

      <DataTable<Customer>
        tableId="customers"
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
        onRowClick={(customer) => setDetailId(customer.id)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, code or phone…"
        emptyTitle="No customers match these filters"
        emptyDescription="Try clearing the filters or add a new customer."
        emptyAction={
          <Button variant="secondary" onClick={openCreate}>
            <Plus /> New customer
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
            <Select value={filters.type} onValueChange={(v) => setFilters({ type: v })}>
              <SelectTrigger className="h-8 w-[8.5rem]" aria-label="Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="account">Account</SelectItem>
                <SelectItem value="walk-in">Walk-in</SelectItem>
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
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'New customer'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update contact details, credit terms and status.'
                : 'Add a buyer or account. A code is generated automatically.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {formOpen ? (
              <CustomerForm
                key={editing?.id ?? 'new'}
                customer={editing}
                onDone={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <CustomerDetailSheet
        customerId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={openEdit}
      />
    </div>
  )
}
