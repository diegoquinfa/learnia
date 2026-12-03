import { m } from '@learnia/i18n/messages'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError, Skeleton } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import { useRefresh } from '../api/courses.queries'
import { membersQuery, type Member } from '../api/members.queries'
import { courseRoleName } from '../lib/labels'

export function RowsSkeleton() {
  return (
    <div aria-busy>
      <span className="sr-only">{m.common_loading()}</span>
      <div className={rowsClass}>
        {[0, 1].map((row) => (
          <div key={row} className="flex items-center justify-between gap-6 py-5">
            <Skeleton className="h-12 w-1/2" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function MembersList({
  courseId,
  myId,
  canManage,
}: {
  courseId: string
  myId: string
  canManage: boolean
}) {
  const { data, error, refetch } = useQuery(membersQuery(courseId))
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  if (!data) return <RowsSkeleton />
  return (
    <ul className={rowsClass}>
      {data.members.map((member) => (
        <MemberRow
          key={member.userId}
          courseId={courseId}
          member={member}
          isMe={member.userId === myId}
          canManage={canManage}
        />
      ))}
    </ul>
  )
}

function MemberRow({
  courseId,
  member,
  isMe,
  canManage,
}: {
  courseId: string
  member: Member
  isMe: boolean
  canManage: boolean
}) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const path = `/courses/${courseId}/members/${member.userId}` as const
  const update = useMutation({
    mutationFn: (body: { role?: 'editor' | 'student'; canInvite?: boolean }) =>
      api.patch(path, body),
    onSettled: refresh,
  })
  const isOwner = member.role === 'owner'
  const canEditRow = canManage && !isOwner && !member.viaProgram

  return (
    <li className="flex flex-col gap-4 py-5 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-base break-words">
          {member.name}
          {isMe ? (
            <span className="text-muted-foreground"> ({m.studio_member_you()})</span>
          ) : null}
        </span>
        {member.email ? (
          <span className="font-mono text-[11px] break-all text-muted-foreground">
            {member.email}
          </span>
        ) : null}
      </div>
      {canEditRow ? (
        <>
          {member.role === 'student' ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-soft">
              <input
                type="checkbox"
                className="size-4 accent-ink"
                checked={member.canInvite}
                // Not disabled while saving: that would drop the keyboard focus.
                onChange={(event) => {
                  if (!update.isPending) update.mutate({ canInvite: event.target.checked })
                }}
              />
              {m.studio_can_invite()}
              <span className="sr-only">{`: ${member.name}`}</span>
            </label>
          ) : null}
          <Select
            className="sm:w-40"
            aria-label={m.studio_member_role({ name: member.name })}
            value={member.role as 'editor' | 'student'}
            options={[
              { value: 'student', label: courseRoleName('student') },
              { value: 'editor', label: courseRoleName('editor') },
            ]}
            onValueChange={(role) => {
              if (!update.isPending && role !== member.role) update.mutate({ role })
            }}
          />
        </>
      ) : (
        <span className="label-mono text-muted-foreground">
          {courseRoleName(member.role)}
          {member.viaProgram ? (
            <>
              <span aria-hidden className="text-faint">
                {' / '}
              </span>
              {m.programs_via_program()}
            </>
          ) : null}
          {member.role === 'student' && member.canInvite ? (
            <>
              <span aria-hidden className="text-faint">
                {' / '}
              </span>
              {m.studio_can_invite()}
            </>
          ) : null}
        </span>
      )}
      {!isOwner && !member.viaProgram && (canManage || isMe) ? (
        <ConfirmDialog
          destructive
          trigger={
            <Button variant="destructive" className="self-start sm:self-auto">
              {isMe ? m.studio_member_leave() : m.studio_member_remove()}
              {isMe ? null : <span className="sr-only">{`: ${member.name}`}</span>}
            </Button>
          }
          copy={{
            title: isMe
              ? m.studio_member_leave()
              : m.studio_member_remove_title({ name: member.name }),
            description: isMe ? m.studio_member_leave_body() : m.studio_member_remove_body(),
            confirm: isMe ? m.studio_member_leave() : m.studio_member_remove(),
          }}
          onConfirm={async () => {
            await api.delete(path)
            // Studio may be closed to this user now.
            if (isMe) await navigate({ to: '/', ignoreBlocker: true })
            await refresh()
          }}
        />
      ) : null}
      {update.error ? (
        <div className="w-full">
          <InlineError error={update.error} />
        </div>
      ) : null}
    </li>
  )
}
