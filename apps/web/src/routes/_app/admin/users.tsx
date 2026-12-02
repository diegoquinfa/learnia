import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import {
  adminUsersQuery,
  type AdminUser,
  type AssignableRole,
} from '#/features/admin/api/admin.queries'
import { AdminLayout, AdminRowsPending } from '#/features/admin/components/admin-layout'
import { formatDate, roleLabel, roleOptions } from '#/features/admin/lib/labels'
import { api } from '#/shared/api/client'
import { pageTitle } from '#/shared/lib/page-title'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { EmptyState, InlineError, Skeleton } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Input } from '#/shared/ui/input'
import { Select } from '#/shared/ui/select'

export const Route = createFileRoute('/_app/admin/users')({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminUsersQuery),
  head: () => pageTitle(m.common_users()),
  pendingComponent: UsersPending,
  component: UsersPage,
})

const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { text: sortFn_text },
})

const helper = createColumnHelper<typeof features, AdminUser>()

const columns = helper.columns([
  helper.accessor((user) => `${user.name} ${user.email}`, {
    id: 'user',
    sortFn: 'text',
    header: () => m.admin_users_user(),
    cell: ({ row: { original: user } }) => (
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-base break-words">{user.name}</span>
        <span className="text-sm break-all text-muted-foreground">{user.email}</span>
      </div>
    ),
  }),
  helper.accessor('instanceRole', {
    sortFn: 'text',
    enableGlobalFilter: false,
    header: () => m.admin_role(),
    cell: ({ row }) => <RoleCell user={row.original} />,
  }),
  helper.accessor((user) => (user.banned ? 'banned' : 'active'), {
    id: 'status',
    sortFn: 'text',
    enableGlobalFilter: false,
    header: () => m.admin_status(),
    cell: ({ row: { original: user } }) => (
      <span
        className={cn('label-mono', user.banned ? 'text-ink' : 'text-muted-foreground')}
      >
        {user.banned ? m.admin_status_banned() : m.admin_status_active()}
      </span>
    ),
  }),
  helper.accessor('createdAt', {
    sortFn: 'text',
    enableGlobalFilter: false,
    header: () => m.admin_users_joined(),
    cell: ({ getValue }) => (
      <span className="label-mono text-muted-foreground tabular-nums">
        {formatDate(getValue())}
      </span>
    ),
  }),
  helper.display({
    id: 'actions',
    header: () => <span className="sr-only">{m.admin_actions()}</span>,
    cell: ({ row }) => <BanCell user={row.original} />,
  }),
])

function UsersPage() {
  const { data } = useSuspenseQuery(adminUsersQuery)
  const table = useTable({
    features,
    columns,
    data: data.users,
    getRowId: (user) => user.id,
    globalFilterFn: 'includesString',
  })
  const rows = table.getRowModel().rows

  return (
    <AdminLayout title={m.common_users()}>
      <div className="flex flex-col gap-8 py-8 md:py-12">
        <div className="max-w-md">
          <Field label={m.admin_users_search()}>
            {(control) => (
              <Input
                {...control}
                type="search"
                autoComplete="off"
                value={table.state.globalFilter ?? ''}
                onChange={(event) => table.setGlobalFilter(event.target.value)}
              />
            )}
          </Field>
        </div>
        <p role="status" className="label-mono text-muted-foreground tabular-nums">
          {m.admin_users_count({ shown: rows.length, total: data.users.length })}
        </p>
        {rows.length === 0 ? (
          <EmptyState title={m.admin_users_empty()} />
        ) : (
          // Below md each row is a small grid; explicit roles keep the table semantics.
          <table role="table" className="w-full border-y border-line max-md:block">
            <thead role="rowgroup" className="max-md:hidden">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} role="row">
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted()
                    return (
                      <th
                        key={header.id}
                        role="columnheader"
                        scope="col"
                        aria-sort={
                          sorted
                            ? sorted === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : undefined
                        }
                        className="label-mono pr-6 text-left font-normal text-muted-foreground last:pr-0"
                      >
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="label-mono flex min-h-11 items-center gap-2 transition-colors hover:text-ink"
                          >
                            <table.FlexRender header={header} />
                            {sorted === 'asc' ? (
                              <ArrowUpIcon aria-hidden className="size-3 text-signal" />
                            ) : null}
                            {sorted === 'desc' ? (
                              <ArrowDownIcon aria-hidden className="size-3 text-signal" />
                            ) : null}
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody role="rowgroup" className="max-md:block">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  role="row"
                  className="border-t border-line max-md:grid max-md:grid-cols-2 max-md:items-center max-md:gap-4 max-md:py-5 max-md:first:border-t-0"
                >
                  {row.getAllCells().map((cell) => (
                    <td
                      key={cell.id}
                      role="cell"
                      className="max-md:first:col-span-2 max-md:empty:hidden md:py-4 md:pr-6 md:last:pr-0 md:last:text-right"
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminLayout>
  )
}

function UsersPending() {
  return (
    <AdminRowsPending title={m.common_users()} rowClass="max-md:h-52 max-md:first:h-42">
      <div className="max-w-md">
        <Field label={m.admin_users_search()}>
          {(control) => <Input {...control} disabled />}
        </Field>
      </div>
      <Skeleton className="h-4 w-24 md:mb-11" />
    </AdminRowsPending>
  )
}

function useUpdateUser(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    // Offline must fail now, not queue the change and run it on reconnect.
    networkMode: 'always',
    mutationFn: (patch: { instanceRole?: AssignableRole; banned?: boolean }) =>
      api.patch<AdminUser>(`/admin/users/${encodeURIComponent(userId)}`, patch),
    onSuccess: (updated) =>
      queryClient.setQueryData(adminUsersQuery.queryKey, (current) =>
        current
          ? {
              users: current.users.map((user) =>
                user.id === updated.id ? updated : user,
              ),
            }
          : current,
      ),
  })
}

function RoleCell({ user }: { user: AdminUser }) {
  const update = useUpdateUser(user.id)
  if (user.instanceRole === 'super_admin') {
    return <span className="text-base text-soft">{roleLabel(user.instanceRole)}</span>
  }
  return (
    <div className="flex flex-col gap-2">
      <Select
        aria-label={m.admin_role_of({ name: user.name })}
        className="h-11 md:w-40"
        options={roleOptions()}
        value={
          (update.isPending ? update.variables.instanceRole : undefined) ??
          user.instanceRole
        }
        onValueChange={(instanceRole) => {
          if (!update.isPending) update.mutate({ instanceRole })
        }}
      />
      {update.error ? <InlineError error={update.error} /> : null}
    </div>
  )
}

function BanCell({ user }: { user: AdminUser }) {
  const update = useUpdateUser(user.id)
  if (user.instanceRole === 'super_admin') return null
  const { name } = user
  return user.banned ? (
    <ConfirmDialog
      trigger={
        <Button variant="outline" aria-label={m.admin_unban_user({ name })}>
          {m.admin_unban()}
        </Button>
      }
      copy={{
        title: m.admin_unban_user({ name }),
        description: m.admin_unban_body(),
        confirm: m.admin_unban(),
      }}
      onConfirm={() => update.mutateAsync({ banned: false })}
    />
  ) : (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" aria-label={m.admin_ban_user({ name })}>
          {m.admin_ban()}
        </Button>
      }
      copy={{
        title: m.admin_ban_user({ name }),
        description: m.admin_ban_body(),
        confirm: m.admin_ban(),
      }}
      onConfirm={() => update.mutateAsync({ banned: true })}
    />
  )
}
