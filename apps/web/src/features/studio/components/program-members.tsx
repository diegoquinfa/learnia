import { m } from '@learnia/i18n/messages'
import { useQuery } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import { useRefresh } from '../api/courses.queries'
import { programMembersQuery, programPath } from '../api/programs.queries'
import { RowsSkeleton } from './members-section'

export function ProgramMembers({ programId }: { programId: string }) {
  const { data, error, refetch } = useQuery(programMembersQuery(programId))
  const refresh = useRefresh()
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  if (!data) return <RowsSkeleton />
  if (data.members.length === 0) return <EmptyState title={m.programs_members_empty()} />
  return (
    <ul className={rowsClass}>
      {data.members.map((member) => (
        <li
          key={member.userId}
          className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-base break-words">{member.name}</span>
            <span className="font-mono text-[11px] break-all text-muted-foreground">
              {member.email}
            </span>
          </div>
          <ConfirmDialog
            destructive
            trigger={
              <Button variant="destructive" className="self-start sm:self-auto">
                {m.studio_member_remove()}
                <span className="sr-only">{`: ${member.name}`}</span>
              </Button>
            }
            copy={{
              title: m.studio_member_remove_title({ name: member.name }),
              description: m.programs_member_remove_body(),
              confirm: m.studio_member_remove(),
            }}
            onConfirm={async () => {
              await api.delete(
                `${programPath(programId)}/members/${encodeURIComponent(member.userId)}`,
              )
              await refresh()
            }}
          />
        </li>
      ))}
    </ul>
  )
}
