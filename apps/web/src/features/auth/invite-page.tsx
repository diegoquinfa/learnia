import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { authClient } from '#/shared/auth/auth-client'
import type { Me } from '#/shared/auth/session'
import { getLocale } from '#/shared/i18n/locale'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { AuthLayout } from './auth-layout'
import { Details } from './details'
import {
  acceptInvite,
  inviteQuery,
  isUnusableInvite,
  type InvitePreview,
} from './invite-query'
import { InviteRegisterForm } from './invite-register-form'

/** A full load, so the new session and membership reach every query. */
export function openJoined(courseId: string | null) {
  window.location.assign(courseId ? `/courses/${encodeURIComponent(courseId)}` : '/')
}

export function InvitePage({
  token,
  me,
  isMember,
}: {
  token: string
  me: Me | null
  isMember: boolean
}) {
  const { data: invite } = useSuspenseQuery(inviteQuery(token))
  if (!invite.valid) return <UnusableInvite code={invite.code} signedIn={Boolean(me)} />

  return (
    <AuthLayout
      title={m.auth_invite_title()}
      intro={
        invite.type === 'course'
          ? m.auth_invite_intro_course()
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
}

function InviteDetails({ invite }: { invite: InvitePreview }) {
  const access =
    invite.type === 'course' ? (invite.courseRole ?? 'student') : invite.instanceRole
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
    onSuccess: ({ courseId }) => openJoined(courseId),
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
  if (!invite.courseId) {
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

  if (isMember) {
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
        {m.auth_invite_accept()}
      </Button>
      {accept.isError ? <InlineError error={accept.error} /> : null}
    </div>
  )
}

function unusableText(code: ErrorCode, signedIn: boolean): [title: string, body: string] {
  switch (code) {
    case ERROR_CODES.INVITE_EXPIRED:
      return [m.auth_invite_expired_title(), m.auth_invite_ask_new()]
    case ERROR_CODES.INVITE_REVOKED:
      return [m.auth_invite_revoked_title(), m.auth_invite_ask_new()]
    case ERROR_CODES.INVITE_MAX_USES_REACHED:
      return [
        m.auth_invite_used_title(),
        signedIn ? m.auth_invite_used_signed_in() : m.auth_invite_ask_new(),
      ]
    default:
      return [m.auth_invite_not_found_title(), m.auth_invite_not_found_body()]
  }
}

function UnusableInvite({ code, signedIn }: { code: ErrorCode; signedIn: boolean }) {
  const [title, body] = unusableText(code, signedIn)
  return (
    <AuthLayout title={title} intro={body}>
      <Button asChild variant="outline">
        {signedIn ? (
          <Link to="/">{m.common_back_home()}</Link>
        ) : (
          <Link to="/login">{m.auth_invite_sign_in_plain()}</Link>
        )}
      </Button>
    </AuthLayout>
  )
}
