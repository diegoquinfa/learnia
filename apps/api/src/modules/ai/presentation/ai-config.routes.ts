import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { encryptSecret } from '../../../shared/crypto'
import {
  apiErrorSchema,
  createOpenApiApp,
  jsonContent,
} from '../../../shared/openapi'
import {
  requireAuth,
  requireInstanceRole,
} from '../../auth/presentation/auth.middleware'
import {
  createAiConfigRepository,
  type StoredAiConfig,
} from '../infrastructure/ai-config.repository'
import {
  effectiveAiConfigResponseSchema,
  instanceAiConfigResponseSchema,
  upsertAiConfigBodySchema,
} from './ai-config.schemas'

const getUserAiConfigRoute = createRoute({
  method: 'get',
  path: '/ai/config',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  responses: {
    200: jsonContent(
      effectiveAiConfigResponseSchema,
      'Effective AI configuration without exposing secrets',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

const upsertUserAiConfigRoute = createRoute({
  method: 'put',
  path: '/ai/config',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  request: {
    body: jsonContent(upsertAiConfigBodySchema, 'User BYOK AI provider config'),
  },
  responses: {
    200: jsonContent(
      effectiveAiConfigResponseSchema,
      'Saved user AI configuration',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

const deleteUserAiConfigRoute = createRoute({
  method: 'delete',
  path: '/ai/config',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  responses: {
    200: jsonContent(
      effectiveAiConfigResponseSchema,
      'Effective AI configuration after removing user BYOK',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

const getInstanceAiConfigRoute = createRoute({
  method: 'get',
  path: '/admin/ai-config',
  tags: ['AI', 'Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  responses: {
    200: jsonContent(
      instanceAiConfigResponseSchema,
      'Instance-level AI configuration without exposing secrets',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

const upsertInstanceAiConfigRoute = createRoute({
  method: 'put',
  path: '/admin/ai-config',
  tags: ['AI', 'Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  request: {
    body: jsonContent(upsertAiConfigBodySchema, 'Instance AI provider config'),
  },
  responses: {
    200: jsonContent(
      instanceAiConfigResponseSchema,
      'Saved instance AI configuration',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

const deleteInstanceAiConfigRoute = createRoute({
  method: 'delete',
  path: '/admin/ai-config',
  tags: ['AI', 'Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  responses: {
    200: jsonContent(
      instanceAiConfigResponseSchema,
      'Cleared instance AI configuration',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
  },
})

async function buildEffectiveResponse(
  repo: ReturnType<typeof createAiConfigRepository>,
  userId: string,
) {
  const [userConfig, instanceConfig] = await Promise.all([
    repo.getUserConfig(userId),
    repo.getInstanceConfig(),
  ])

  if (userConfig) {
    return {
      configured: true,
      source: 'user' as const,
      provider: userConfig.provider,
      baseUrl: userConfig.baseUrl,
      model: userConfig.model,
      hasUserConfig: true,
      hasInstanceConfig: Boolean(instanceConfig),
    }
  }

  if (instanceConfig) {
    return {
      configured: true,
      source: 'instance' as const,
      provider: instanceConfig.provider,
      baseUrl: instanceConfig.baseUrl,
      model: instanceConfig.model,
      hasUserConfig: false,
      hasInstanceConfig: true,
    }
  }

  return {
    configured: false,
    source: 'none' as const,
    provider: null,
    baseUrl: null,
    model: null,
    hasUserConfig: false,
    hasInstanceConfig: false,
  }
}

/** A stored key is reused only for the same provider and URL, so it never reaches a new endpoint. */
async function resolveEncryptedApiKey(params: {
  existing: StoredAiConfig | null
  provider: string
  baseUrl: string | null
  apiKey?: string
  secret: string
}): Promise<string> {
  if (params.apiKey) {
    return encryptSecret(params.apiKey, params.secret)
  }
  if (
    params.existing &&
    params.existing.provider === params.provider &&
    params.existing.baseUrl === params.baseUrl
  ) {
    return params.existing.encryptedApiKey
  }
  throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
}

export const aiConfigRoutes = createOpenApiApp()
  .openapi(getUserAiConfigRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }
    const repo = createAiConfigRepository(c.env.DB)
    return c.json(await buildEffectiveResponse(repo, authUser.id), 200)
  })
  .openapi(upsertUserAiConfigRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }
    if (!c.env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }

    const body = c.req.valid('json')
    const repo = createAiConfigRepository(c.env.DB)
    const existing = await repo.getUserConfig(authUser.id)
    const encryptedApiKey = await resolveEncryptedApiKey({
      existing,
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      apiKey: body.apiKey,
      secret: c.env.ENCRYPTION_SECRET,
    })
    await repo.upsertUserConfig({
      userId: authUser.id,
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      model: body.model,
      encryptedApiKey,
      now: new Date(),
    })

    return c.json(await buildEffectiveResponse(repo, authUser.id), 200)
  })
  .openapi(deleteUserAiConfigRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }
    const repo = createAiConfigRepository(c.env.DB)
    await repo.deleteUserConfig(authUser.id)
    return c.json(await buildEffectiveResponse(repo, authUser.id), 200)
  })
  .openapi(getInstanceAiConfigRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const repo = createAiConfigRepository(c.env.DB)
    const config = await repo.getInstanceConfig()
    return c.json(
      {
        configured: Boolean(config),
        provider: config?.provider ?? null,
        baseUrl: config?.baseUrl ?? null,
        model: config?.model ?? null,
        updatedAt: config ? config.updatedAt.toISOString() : null,
      },
      200,
    )
  })
  .openapi(upsertInstanceAiConfigRoute, async (c) => {
    if (!c.env.DB || !c.env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const body = c.req.valid('json')
    const now = new Date()
    const repo = createAiConfigRepository(c.env.DB)
    const existing = await repo.getInstanceConfig()
    const encryptedApiKey = await resolveEncryptedApiKey({
      existing,
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      apiKey: body.apiKey,
      secret: c.env.ENCRYPTION_SECRET,
    })
    await repo.upsertInstanceConfig({
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      model: body.model,
      encryptedApiKey,
      now,
    })

    return c.json(
      {
        configured: true,
        provider: body.provider,
        baseUrl: body.baseUrl ?? null,
        model: body.model,
        updatedAt: now.toISOString(),
      },
      200,
    )
  })
  .openapi(deleteInstanceAiConfigRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const repo = createAiConfigRepository(c.env.DB)
    await repo.clearInstanceConfig(new Date())
    return c.json(
      {
        configured: false,
        provider: null,
        baseUrl: null,
        model: null,
        updatedAt: null,
      },
      200,
    )
  })
