import type { QueryClient } from '@tanstack/react-query'
import { z } from 'zod'

export type InviteLifecycle = {
  revokedAt: string | null
  expiresAt: string
  usesCount: number
  maxUses: number
}

export type InviteStatus = 'revoked' | 'expired' | 'used_up' | 'active'

/** Same precedence as the API's `assertInviteUsable`. */
export function inviteStatus(invite: InviteLifecycle, now = Date.now()): InviteStatus {
  if (invite.revokedAt !== null) return 'revoked'
  if (Date.parse(invite.expiresAt) <= now) return 'expired'
  if (invite.usesCount >= invite.maxUses) return 'used_up'
  return 'active'
}

export const inviteMaxUsesRange = { min: 1, max: 1000 } as const

export function inviteMaxUsesSchema(error: () => string) {
  const { min, max } = inviteMaxUsesRange
  return z.string().refine(
    (value) => {
      if (!/^\d+$/.test(value)) return false

      const uses = Number(value)
      return uses >= min && uses <= max
    },
    { error },
  )
}

export const inviteKeys = {
  instance: ['invites', 'instance'] as const,
  course: (courseId: string) => ['invites', 'course', courseId] as const,
}

export function invalidateInstanceInvites(client: QueryClient) {
  return client.invalidateQueries({ queryKey: inviteKeys.instance })
}

export function invalidateCourseInvites(client: QueryClient, courseId: string) {
  return client.invalidateQueries({ queryKey: inviteKeys.course(courseId) })
}
