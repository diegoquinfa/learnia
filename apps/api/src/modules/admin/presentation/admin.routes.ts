import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import {
  requireAuth,
  requireInstanceRole,
} from '../../auth/presentation/auth.middleware'
import { assertCanModifyUser } from '../domain/admin.policy'
import {
  createAdminRepository,
  type AdminUserRecord,
} from '../infrastructure/admin.repository'
import {
  adminSettingsResponseSchema,
  adminUserIdParamSchema,
  adminUserSchema,
  listAdminUsersResponseSchema,
  updateAdminSettingsBodySchema,
  updateAdminUserBodySchema,
} from './admin.schemas'

function serializeAdminUser(user: AdminUserRecord) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    instanceRole: user.instanceRole,
    banned: user.banned,
    createdAt: user.createdAt.toISOString(),
  }
}

const getAdminSettingsRoute = createRoute({
  method: 'get',
  path: '/admin/settings',
  tags: ['Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  responses: {
    200: jsonContent(adminSettingsResponseSchema, 'Instance settings'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

const updateAdminSettingsRoute = createRoute({
  method: 'patch',
  path: '/admin/settings',
  tags: ['Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  request: {
    body: jsonContent(updateAdminSettingsBodySchema, 'Updated instance settings'),
  },
  responses: {
    200: jsonContent(adminSettingsResponseSchema, 'Updated instance settings'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

const listAdminUsersRoute = createRoute({
  method: 'get',
  path: '/admin/users',
  tags: ['Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  responses: {
    200: jsonContent(listAdminUsersResponseSchema, 'Instance users'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

const updateAdminUserRoute = createRoute({
  method: 'patch',
  path: '/admin/users/{userId}',
  tags: ['Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  request: {
    params: adminUserIdParamSchema,
    body: jsonContent(updateAdminUserBodySchema, 'Updated user role or ban state'),
  },
  responses: {
    200: jsonContent(adminUserSchema, 'Updated user'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required or target is super_admin'),
    404: jsonContent(apiErrorSchema, 'User not found'),
  },
})

export const adminRoutes = new OpenAPIHono<AppEnv>()
  .openapi(getAdminSettingsRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const repo = createAdminRepository(c.env.DB)
    const settings = await repo.getSettings()
    return c.json(settings, 200)
  })
  .openapi(updateAdminSettingsRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const { registrationMode } = c.req.valid('json')
    const repo = createAdminRepository(c.env.DB)
    const settings = await repo.updateSettings(registrationMode, new Date())
    return c.json(settings, 200)
  })
  .openapi(listAdminUsersRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const repo = createAdminRepository(c.env.DB)
    const users = await repo.listUsers()
    return c.json({ users: users.map(serializeAdminUser) }, 200)
  })
  .openapi(updateAdminUserRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const { userId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createAdminRepository(c.env.DB)

    const target = await repo.findUserById(userId)
    if (!target) {
      throw new DomainError(ERROR_CODES.USER_NOT_FOUND, 404)
    }
    assertCanModifyUser(target.instanceRole)

    const updated = await repo.updateUser(userId, body, new Date())
    if (!updated) {
      throw new DomainError(ERROR_CODES.USER_NOT_FOUND, 404)
    }

    return c.json(serializeAdminUser(updated), 200)
  })
