import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { adminUsersQuery } from '#/features/admin/queries'
import { UsersPage, UsersPending } from '#/features/admin/users-page'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/admin/users')({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminUsersQuery),
  head: () => pageTitle(m.common_users()),
  pendingComponent: UsersPending,
  component: UsersPage,
})
