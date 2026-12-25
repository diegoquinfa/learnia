import type { CourseRole } from '@learnia/domain'
import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { inviteKeys, type InviteLifecycle, type InviteTarget } from '#/shared/invites'
import { studioKeys } from './studio.keys'

export type Member = {
  userId: string
  name: string
  email: string | null
  role: CourseRole
  canInvite: boolean
  /** Joined the program, not the course: managed from the program. */
  viaProgram: boolean
  joinedAt: string
}

export type Invite = InviteLifecycle & {
  id: string
  courseRole: 'editor' | 'student' | null
  canInvite: boolean
}

export const membersQuery = (courseId: string) =>
  queryOptions({
    queryKey: studioKeys.members(courseId),
    queryFn: () =>
      api.get<{ members: Member[] }>(`/courses/${encodeURIComponent(courseId)}/members`),
  })

export const invitesQuery = (target: InviteTarget) =>
  queryOptions({
    queryKey: inviteKeys.target(target),
    queryFn: () =>
      api.get<{ invites: Invite[] }>(
        'courseId' in target
          ? `/invites?courseId=${encodeURIComponent(target.courseId)}`
          : `/invites?programId=${encodeURIComponent(target.programId)}`,
      ),
  })
