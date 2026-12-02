import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { InvitesPage, InvitesPending } from '#/features/admin/invites-page'
import { globalInvitesQuery } from '#/features/admin/queries'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/admin/invites')({
  loader: ({ context }) => context.queryClient.ensureQueryData(globalInvitesQuery),
  head: () => pageTitle(m.common_invites()),
  pendingComponent: InvitesPending,
  component: InvitesPage,
})
