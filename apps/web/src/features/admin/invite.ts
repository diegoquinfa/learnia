import { m } from '@learnia/i18n/messages'
import { z } from 'zod'

export type Invite = {
  id: string
  instanceRole: 'creator' | 'learner'
  maxUses: number
  usesCount: number
  expiresAt: string
  revokedAt: string | null
}

export type InviteStatus = 'active' | 'revoked' | 'expired' | 'used_up'

/** Same order as the API's `assertInviteUsable`. */
export function inviteStatus(invite: Invite, now = Date.now()): InviteStatus {
  if (invite.revokedAt) return 'revoked'
  if (Date.parse(invite.expiresAt) <= now) return 'expired'
  return invite.usesCount >= invite.maxUses ? 'used_up' : 'active'
}

/** Form values are strings; the API accepts 1 to 1000 uses. */
export const inviteFormSchema = z.object({
  instanceRole: z.enum(['creator', 'learner']),
  maxUses: z.string().refine(
    (value) => {
      const uses = Number(value)
      return Number.isInteger(uses) && uses >= 1 && uses <= 1000
    },
    { error: () => m.admin_error_max_uses() },
  ),
  expiresInDays: z.string(),
})

export function toInviteBody(value: z.infer<typeof inviteFormSchema>) {
  return {
    instanceRole: value.instanceRole,
    maxUses: Number(value.maxUses),
    expiresInHours: Number(value.expiresInDays) * 24,
  }
}
