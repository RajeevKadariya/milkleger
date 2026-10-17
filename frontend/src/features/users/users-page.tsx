import type { ColumnDef } from '@tanstack/react-table'
import { Pencil, Plus, ShieldCheck, UserX } from 'lucide-react'
import * as React from 'react'

import { DataTable, DataTableColumnHeader } from '@/components/data/data-table'
import { EntityCell } from '@/components/data/cells'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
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
import { toast } from '@/components/ui/toast'
import { UserForm } from '@/features/users/user-form'
import { useDeactivateUser, useUsers } from '@/lib/api/queries'
import type { User } from '@/lib/api/types'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatDateTime } from '@/lib/format'
import { useDebounced, usePagination } from '@/lib/hooks'
import { usePersistentFilters } from '@/lib/table-state'

type UserFilters = {
  role: string
  status: string
}

export function UsersPage() {
  const { user: me } = useAuth()
  const { page, pageSize, setPage, setPageSize, reset } = usePagination(25)
  const [search, setSearch] = React.useState('')
  const query = useDebounced(search, 300)

  const [filters, setFilters] = usePersistentFilters<UserFilters>('users', {
    role: 'all',
    status: 'all',
  })

  React.useEffect(() => {
    reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filters.role, filters.status])

  const list = useUsers({
    page,
    page_size: pageSize,
    q: query || undefined,
    role: filters.role === 'all' ? undefined : filters.role,
    is_active: filters.status === 'all' ? undefined : filters.status === 'active',
  })

  const deactivate = useDeactivateUser()

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<User | null>(null)
  const [pending, setPending] = React.useState<User | null>(null)

  const openCreate = React.useCallback(() => {
    setEditing(null)
    setFormOpen(true)
  }, [])

  const openEdit = React.useCallback((user: User) => {
    setEditing(user)
    setFormOpen(true)
  }, [])

  const confirmDeactivate = async () => {
    if (!pending) return
    const target = pending
    setPending(null)
    try {
      await deactivate.mutateAsync(target.id)
      toast.success(`${target.email} deactivated`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not deactivate the user')
    }
  }

  const columns = React.useMemo<ColumnDef<User, unknown>[]>(
    () => [
      {
        accessorKey: 'full_name',
        header: ({ column }) => <DataTableColumnHeader column={column} title="User" />,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <EntityCell primary={row.original.full_name} secondary={row.original.email} />
            {row.original.id === me?.id ? (
              <Badge variant="info" title="This is the account you are signed in with">
                You
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        id: 'role',
        accessorFn: (row) => row.role,
        header: ({ column }) => <DataTableColumnHeader column={column} title="Role" />,
        cell: ({ row }) => (
          <Badge variant={row.original.role === 'admin' ? 'default' : 'neutral'}>
            <ShieldCheck className="h-3 w-3" />
            {row.original.role === 'admin' ? 'Administrator' : 'Staff'}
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
        id: 'last_login_at',
        accessorFn: (row) => row.last_login_at ?? '',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Last sign-in" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {row.original.last_login_at ? formatDateTime(row.original.last_login_at) : 'Never'}
          </span>
        ),
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created_at,
        header: ({ column }) => <DataTableColumnHeader column={column} title="Added" />,
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDate(row.original.created_at)}
          </span>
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
            onClick={(event) => event.stopPropagation()}
            role="presentation"
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${row.original.full_name}`}
              title="Edit"
              onClick={() => openEdit(row.original)}
            >
              <Pencil />
            </Button>
            {row.original.is_active && row.original.id !== me?.id ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Deactivate ${row.original.full_name}`}
                title="Deactivate"
                onClick={() => setPending(row.original)}
              >
                <UserX />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [me?.id, openEdit],
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description="Who can sign in, and with what rights. Accounts are never deleted — deactivating one blocks sign-in but keeps its history; reactivate it from the edit dialog."
        actions={
          <Button onClick={openCreate}>
            <Plus />
            New user
          </Button>
        }
      />

      <DataTable<User>
        tableId="users"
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
        onRowClick={(user) => openEdit(user)}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name or email…"
        emptyTitle="No users match these filters"
        emptyDescription="Try clearing the filters, or add a new user."
        emptyAction={
          <Button variant="secondary" onClick={openCreate}>
            <Plus /> New user
          </Button>
        }
        filters={
          <>
            <Select value={filters.role} onValueChange={(value) => setFilters({ role: value })}>
              <SelectTrigger className="h-8 w-[9.5rem]" aria-label="Role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="admin">Administrator</SelectItem>
                <SelectItem value="staff">Staff</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.status} onValueChange={(value) => setFilters({ status: value })}>
              <SelectTrigger className="h-8 w-[8.5rem]" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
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
            <DialogTitle>{editing ? `Edit ${editing.full_name}` : 'New user'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update the name, role, password or status of this account.'
                : 'Create a sign-in for a colleague and choose what they can do.'}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {formOpen ? (
              <UserForm
                key={editing?.id ?? 'new'}
                user={editing}
                onDone={() => {
                  setFormOpen(false)
                  setEditing(null)
                }}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title={`Deactivate ${pending?.full_name ?? 'this user'}?`}
        description="They will no longer be able to sign in. Their records and history stay intact, and you can reactivate the account by editing it."
        confirmLabel="Deactivate"
        destructive
        loading={deactivate.isPending}
        onConfirm={confirmDeactivate}
      />
    </div>
  )
}
