import { createFileRoute } from '@tanstack/react-router'
import { InvitePage } from '#/features/auth/invite-page'
import { inviteMembershipQuery, inviteQuery } from '#/features/auth/invite-query'
import { loadMe } from '#/shared/auth/session'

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
    return { me, isMember }
  },
  component: Invite,
})

function Invite() {
  const { token } = Route.useParams()
  const { me, isMember } = Route.useLoaderData()
  return <InvitePage token={token} me={me} isMember={isMember} />
}
