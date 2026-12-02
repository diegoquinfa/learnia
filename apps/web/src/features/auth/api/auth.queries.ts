import type { ErrorCode } from '@learnia/domain'
import { queryOptions } from '@tanstack/react-query'
import { ApiError, api } from '#/shared/api/client'
import { isUnusableCode } from '../lib/invite-state'
import { authKeys } from './auth.keys'

export type InvitePreview = {
  valid: true
  type: 'instance' | 'course'
  instanceRole: 'creator' | 'learner'
  courseId: string | null
  courseTitle: string | null
  courseRole: 'editor' | 'student' | null
  expiresAt: string
}

export function isUnusableInvite(error: unknown): error is ApiError {
  return error instanceof ApiError && isUnusableCode(error.code)
}

/** An unusable invite is an answer, not a failure: the page explains each code. */
export const inviteQuery = (token: string) =>
  queryOptions({
    queryKey: authKeys.invitePreview(token),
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
    queryKey: authKeys.inviteMembership(courseId),
    queryFn: async () => {
      const { courses } = await api.get<{ courses: Array<{ id: string }> }>('/courses')
      return courses.some((course) => course.id === courseId)
    },
  })

export const acceptInvite = (
  token: string,
  account?: { name: string; email: string; password: string },
) => api.post<{ courseId: string | null }>(`/invites/${encodeURIComponent(token)}/accept`, account)

/** Null when the client does not exist or is disabled. */
export const oauthClientQuery = (clientId: string) =>
  queryOptions({
    queryKey: authKeys.oauthClient(clientId),
    queryFn: async () => {
      try {
        return await api.get<{ client_name?: string }>(
          `/auth/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
        )
      } catch (error) {
        if (error instanceof ApiError && [400, 404].includes(error.status)) return null
        throw error
      }
    },
  })
