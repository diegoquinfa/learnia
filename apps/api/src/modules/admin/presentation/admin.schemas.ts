import { z } from '@hono/zod-openapi'
import { instanceRoleSchema, registrationModeSchema } from '@learnia/domain'

export const adminSettingsResponseSchema = z
  .object({
    registrationMode: registrationModeSchema,
  })
  .openapi('AdminSettingsResponse')

export const updateAdminSettingsBodySchema = z
  .object({
    registrationMode: registrationModeSchema,
  })
  .openapi('UpdateAdminSettingsInput')

export const adminUserIdParamSchema = z.object({
  userId: z.string().min(1),
})

export const adminUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    instanceRole: instanceRoleSchema,
    banned: z.boolean(),
    createdAt: z.string(),
  })
  .openapi('AdminUser')

export const listAdminUsersResponseSchema = z
  .object({
    users: z.array(adminUserSchema),
  })
  .openapi('ListAdminUsersResponse')

export const updateAdminUserBodySchema = z
  .object({
    instanceRole: z.enum(['creator', 'learner']).optional(),
    banned: z.boolean().optional(),
  })
  .openapi('UpdateAdminUserInput')
