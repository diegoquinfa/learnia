import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { AdminRowsPending } from '#/features/admin/admin-layout'
import { adminUsersQuery } from '#/features/admin/queries'
import { UsersPage } from '#/features/admin/users-page'

export const Route = createFileRoute('/_app/admin/users')({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminUsersQuery),
  pendingComponent: () => <AdminRowsPending title={m.common_users()} />,
  component: UsersPage,
})
