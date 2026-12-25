import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  acceptInvite,
  inviteMembershipQuery,
  inviteQuery,
  isUnusableInvite,
  type InvitePreview,
} from '#/features/auth/api/auth.queries'
import { AuthLayout } from '#/features/auth/components/auth-layout'
import { Details } from '#/features/auth/components/details'
import { InviteRegisterForm } from '#/features/auth/components/invite-register-form'
import { openJoined } from '#/features/auth/lib/invite-navigation'
import { unusableText } from '#/features/auth/lib/invite-state'
import { ApiError } from '#/shared/api/client'
import { authClient } from '#/shared/auth/auth-client'
import { loadMe, type Me } from '#/shared/auth/session'
import { getLocale } from '#/shared/i18n/locale'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'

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
  component: InvitePage,
})

function InvitePage() {
  const { token } = Route.useParams()
  const { me, isMember } = Route.useLoaderData()
  const { data: invite } = useSuspenseQuery(inviteQuery(token))
  if (!invite.valid) {
    return <UnusableInvite token={token} code={invite.code} signedIn={Boolean(me)} />
  }

  return (
    <AuthLayout
      title={m.auth_invite_title()}
      intro={
        invite.type === 'course'
          ? m.auth_invite_intro_course()
          : invite.type === 'program'
            ? m.auth_invite_intro_program()
            : m.auth_invite_intro_instance()
      }
    >
      <div className="flex flex-col gap-8">
        <InviteDetails invite={invite} />
        {me ? (
          <SignedIn token={token} invite={invite} me={me} isMember={isMember} />
        ) : (
          <InviteRegisterForm token={token} />
        )}
      </div>
    </AuthLayout>
  )
}

const ACCESS = {
  editor: m.auth_invite_role_editor,
  student: m.auth_invite_role_student,
  creator: m.auth_invite_role_creator,
  learner: m.auth_invite_role_learner,
  program: m.auth_invite_role_program,
}

function InviteDetails({ invite }: { invite: InvitePreview }) {
  const access =
    invite.type === 'course'
      ? (invite.courseRole ?? 'student')
      : invite.type === 'program'
        ? 'program'
        : invite.instanceRole
  // UTC so the server and the browser print the same day.
  const expires = new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(invite.expiresAt))
  return (
    <Details
      rows={[
        ...(invite.courseTitle
          ? [[m.auth_invite_course(), invite.courseTitle] as [string, string]]
          : []),
        ...(invite.programTitle
          ? [[m.programs_program(), invite.programTitle] as [string, string]]
          : []),
        [m.auth_invite_access(), ACCESS[access]()],
        [m.auth_invite_expires(), expires],
      ]}
    />
  )
}

function SignedIn({
  token,
  invite,
  me,
  isMember,
}: {
  token: string
  invite: InvitePreview
  me: Me
  isMember: boolean
}) {
  const queryClient = useQueryClient()
  const accept = useMutation({
    mutationFn: () => acceptInvite(token),
    onSuccess: openJoined,
    onError: (error) => {
      if (isUnusableInvite(error)) void queryClient.invalidateQueries(inviteQuery(token))
    },
  })
  const signOut = useMutation({
    mutationFn: () => authClient.signOut(),
    onSuccess: () => window.location.reload(),
  })
  const account = (
    <p className="text-sm break-words text-muted-foreground">
      {m.auth_signed_in_as({ email: me.user.email })}
    </p>
  )

  // Accepting would spend an invite that grants nothing to an existing account.
  if (invite.type === 'instance') {
    return (
      <div className="flex flex-col gap-6">
        {account}
        <p>{m.auth_invite_instance_signed_in()}</p>
        <Button asChild>
          <Link to="/">{m.common_back_home()}</Link>
        </Button>
        <Button
          variant="outline"
          className="h-auto min-h-11 py-2 whitespace-normal"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
        >
          {m.auth_invite_sign_out_continue()}
        </Button>
        {signOut.isError ? <InlineError error={signOut.error} /> : null}
      </div>
    )
  }

  if (isMember && invite.courseId) {
    return (
      <div className="flex flex-col gap-6">
        {account}
        <p>{m.auth_invite_already_member()}</p>
        <Button asChild>
          <Link to="/courses/$courseId" params={{ courseId: invite.courseId }}>
            {m.auth_invite_open_course()}
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {account}
      <Button
        disabled={accept.isPending || accept.isSuccess}
        aria-busy={accept.isPending}
        onClick={() => accept.mutate()}
      >
        {invite.type === 'program' ? m.auth_invite_accept_program() : m.auth_invite_accept()}
      </Button>
      {accept.isError ? <InlineError error={accept.error} /> : null}
    </div>
  )
}

function UnusableInvite({
  token,
  code,
  signedIn,
}: {
  token: string
  code: ErrorCode
  signedIn: boolean
}) {
  const [title, body] = unusableText(code, signedIn)
  return (
    <AuthLayout title={title} intro={body}>
      <div className="flex flex-col items-start gap-6">
        {signedIn && code === ERROR_CODES.INVITE_MAX_USES_REACHED ? (
          <ReopenCourse token={token} />
        ) : null}
        <Button asChild variant="outline">
          {signedIn ? (
            <Link to="/">{m.common_back_home()}</Link>
          ) : (
            <Link to="/login">{m.auth_invite_sign_in_plain()}</Link>
          )}
        </Button>
      </div>
    </AuthLayout>
  )
}

/** The API answers a member's repeated accept with the course, even when the invite is used up. */
function ReopenCourse({ token }: { token: string }) {
  const reopen = useMutation({
    mutationFn: () => acceptInvite(token),
    onSuccess: openJoined,
  })
  const notJoined =
    isUnusableInvite(reopen.error) ||
    (reopen.error instanceof ApiError &&
      reopen.error.code === ERROR_CODES.INVITE_REQUIRES_NEW_ACCOUNT)
  return (
    <>
      <Button
        disabled={reopen.isPending || reopen.isSuccess}
        aria-busy={reopen.isPending}
        onClick={() => reopen.mutate()}
      >
        {m.auth_invite_reopen()}
      </Button>
      {notJoined ? <InlineError>{m.auth_invite_not_joined()}</InlineError> : null}
      {reopen.isError && !notJoined ? <InlineError error={reopen.error} /> : null}
    </>
  )
}
