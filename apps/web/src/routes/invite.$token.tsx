import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { InvitePage } from '#/features/auth/invite-page'
import { inviteMembershipQuery, inviteQuery } from '#/features/auth/invite-query'
import { unusableText } from '#/features/auth/invite-state'
import { loadMe } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/invite/$token')({
  loader: async ({ context: { queryClient }, params }) => {
    const [me, invite] = await Promise.all([
      loadMe(queryClient),
      queryClient.ensureQueryData(inviteQuery(params.token)),
    ])
    const isMember =
      me && invite.valid && invite.courseId
        ? await queryClient.ensureQueryData(inviteMembershipQuery(invite.courseId))
        : false
    return { me, invite, isMember }
  },
  head: ({ loaderData }) => {
    if (!loaderData || loaderData.invite.valid) return pageTitle(m.auth_invite_title())
    return pageTitle(unusableText(loaderData.invite.code, Boolean(loaderData.me))[0])
  },
  component: Invite,
})

function Invite() {
  const { token } = Route.useParams()
  const { me, isMember } = Route.useLoaderData()
  return <InvitePage token={token} me={me} isMember={isMember} />
}
