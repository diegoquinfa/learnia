import { z } from '@hono/zod-openapi'
import {
  instanceRoleSchema,
  registrationModeSchema,
  userCapabilitiesSchema,
} from '@learnia/domain'

export const bootstrapStatusResponseSchema = z
  .object({
    requiresSetup: z.boolean(),
    registrationMode: registrationModeSchema,
  })
  .openapi('BootstrapStatusResponse')

export const authUserResponseSchema = z
  .object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    image: z.string().nullable(),
    instanceRole: instanceRoleSchema,
  })
  .openapi('AuthUser')

export const meResponseSchema = z
  .object({
    user: authUserResponseSchema,
    capabilities: userCapabilitiesSchema,
  })
  .openapi('MeResponse')
