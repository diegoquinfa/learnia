import { m } from '@learnia/i18n/messages'
import { z } from 'zod'
import { inviteMaxUsesRange, inviteMaxUsesSchema } from '#/shared/invites'
import { titleSchema } from '../schemas'

export const courseSchema = z.object({
  title: titleSchema,
  description: z
    .string()
    .max(2000, { error: () => m.studio_error_too_long({ max: 2000 }) }),
})

export const inviteFormSchema = z.object({
  role: z.enum(['student', 'editor']),
  canInvite: z.boolean(),
  maxUses: inviteMaxUsesSchema(() => m.studio_error_number_range(inviteMaxUsesRange)),
  expiresInHours: z.string(),
})
