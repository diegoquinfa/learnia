import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { AdminRowsPending } from '#/features/admin/admin-layout'
import { InvitesPage } from '#/features/admin/invites-page'
import { globalInvitesQuery } from '#/features/admin/queries'

export const Route = createFileRoute('/_app/admin/invites')({
  loader: ({ context }) => context.queryClient.ensureQueryData(globalInvitesQuery),
  pendingComponent: () => <AdminRowsPending title={m.common_invites()} />,
  component: InvitesPage,
})
