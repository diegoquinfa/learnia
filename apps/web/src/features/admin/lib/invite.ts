import { m } from '@learnia/i18n/messages'
import { z } from 'zod'
import { inviteMaxUsesSchema, type InviteLifecycle } from '#/shared/invites'

export type Invite = InviteLifecycle & {
  id: string
  instanceRole: 'creator' | 'learner'
}

export const inviteFormSchema = z.object({
  instanceRole: z.enum(['creator', 'learner']),
  maxUses: inviteMaxUsesSchema(() => m.admin_error_max_uses()),
  expiresInDays: z.string(),
})

export function toInviteBody(value: z.infer<typeof inviteFormSchema>) {
  return {
    instanceRole: value.instanceRole,
    maxUses: Number(value.maxUses),
    expiresInHours: Number(value.expiresInDays) * 24,
  }
}
