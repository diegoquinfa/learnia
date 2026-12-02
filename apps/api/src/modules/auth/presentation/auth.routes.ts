import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { getMeUseCase } from '../application/get-me.use-case'
import { createAuthRepository } from '../infrastructure/auth.repository'
import { createAuth } from '../infrastructure/better-auth.factory'
import { requireAuth } from './auth.middleware'
import {
  bootstrapStatusResponseSchema,
  meResponseSchema,
} from './auth.schemas'

const bootstrapStatusRoute = createRoute({
  method: 'get',
  path: '/auth/bootstrap-status',
  tags: ['Auth'],
  responses: {
    200: jsonContent(
      bootstrapStatusResponseSchema,
      'Instance bootstrap and registration status',
    ),
  },
})

const meRoute = createRoute({
  method: 'get',
  path: '/me',
  tags: ['Auth'],
  middleware: [requireAuth] as const,
  responses: {
    200: jsonContent(
      meResponseSchema,
      'Authenticated user profile and computed workspace capabilities',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

export const authRoutes = new OpenAPIHono<AppEnv>()
  .openapi(bootstrapStatusRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const repo = createAuthRepository(c.env.DB)
    const status = await repo.getBootstrapStatus()
    return c.json(status, 200)
  })
  .openapi(meRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const repo = createAuthRepository(c.env.DB)
    const [aiConfig, hasEditableCourse] = await Promise.all([
      repo.getAiConfigStatus(authUser.id),
      repo.hasEditableCourse(authUser.id),
    ])
    const result = getMeUseCase({
      user: authUser,
      ...aiConfig,
      hasEditableCourse,
    })

    return c.json(result, 200)
  })

authRoutes.all('/auth/*', (c) => {
  const auth = createAuth(c.env)
  return auth.handler(c.req.raw)
})
