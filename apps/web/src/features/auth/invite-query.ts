import { ERROR_CODES, type ErrorCode } from '@learnia/domain'
import { queryOptions } from '@tanstack/react-query'
import { ApiError, api } from '#/shared/api/client'

export type InvitePreview = {
  valid: true
  type: 'instance' | 'course'
  instanceRole: 'creator' | 'learner'
  courseId: string | null
  courseTitle: string | null
  courseRole: 'editor' | 'student' | null
  expiresAt: string
}

const UNUSABLE: ErrorCode[] = [
  ERROR_CODES.INVITE_NOT_FOUND,
  ERROR_CODES.INVITE_EXPIRED,
  ERROR_CODES.INVITE_REVOKED,
  ERROR_CODES.INVITE_MAX_USES_REACHED,
]

export function isUnusableInvite(error: unknown): error is ApiError {
  return error instanceof ApiError && UNUSABLE.includes(error.code)
}

/** An unusable invite is an answer, not a failure: the page explains each code. */
export const inviteQuery = (token: string) =>
  queryOptions({
    queryKey: ['invite-preview', token],
    queryFn: async (): Promise<InvitePreview | { valid: false; code: ErrorCode }> => {
      try {
        return await api.get<InvitePreview>(`/invites/${encodeURIComponent(token)}`)
      } catch (error) {
        if (isUnusableInvite(error)) return { valid: false, code: error.code }
        throw error
      }
    },
  })

/** Accepting as a member would spend a use for nothing. */
export const inviteMembershipQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['invite-membership', courseId],
    queryFn: async () => {
      const { courses } = await api.get<{ courses: Array<{ id: string }> }>('/courses')
      return courses.some((course) => course.id === courseId)
    },
  })

export const acceptInvite = (
  token: string,
  account?: { name: string; email: string; password: string },
) =>
  api.post<{ courseId: string | null }>(
    `/invites/${encodeURIComponent(token)}/accept`,
    account,
  )
