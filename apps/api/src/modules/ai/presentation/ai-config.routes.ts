import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { decryptSecret, encryptSecret } from '../../../shared/crypto'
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
import { listProviderModels } from '../infrastructure/ai-models.client'
import {
  aiModelsResponseSchema,
  effectiveAiConfigResponseSchema,
  instanceAiConfigResponseSchema,
  listAiModelsBodySchema,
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

const listUserAiModelsRoute = createRoute({
  method: 'post',
  path: '/ai/models',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  request: {
    body: jsonContent(listAiModelsBodySchema, 'Provider to list, with the typed or stored user key'),
  },
  responses: {
    200: jsonContent(aiModelsResponseSchema, 'Models the provider offers to this key'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    502: jsonContent(apiErrorSchema, 'The provider could not be reached'),
  },
})

const listInstanceAiModelsRoute = createRoute({
  method: 'post',
  path: '/admin/ai-models',
  tags: ['AI', 'Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  request: {
    body: jsonContent(listAiModelsBodySchema, 'Provider to list, with the typed or stored instance key'),
  },
  responses: {
    200: jsonContent(aiModelsResponseSchema, 'Models the provider offers to this key'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required'),
    502: jsonContent(apiErrorSchema, 'The provider could not be reached'),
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

type KeyRequest = {
  existing: StoredAiConfig | null
  provider: string
  baseUrl: string | null
  apiKey?: string
  secret: string
}

/** A stored key is reused only for the same provider and URL, so it never reaches a new endpoint. */
function storedKeyFor({ existing, provider, baseUrl }: KeyRequest): string {
  if (existing && existing.provider === provider && existing.baseUrl === baseUrl) {
    return existing.encryptedApiKey
  }
  throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
}

async function resolveEncryptedApiKey(params: KeyRequest): Promise<string> {
  return params.apiKey
    ? encryptSecret(params.apiKey, params.secret)
    : storedKeyFor(params)
}

async function listModelsWith(params: KeyRequest) {
  const apiKey = params.apiKey ?? (await decryptSecret(storedKeyFor(params), params.secret))
  return { models: await listProviderModels({ ...params, apiKey }) }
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
  .openapi(listUserAiModelsRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }
    if (!c.env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const body = c.req.valid('json')
    const repo = createAiConfigRepository(c.env.DB)
    const result = await listModelsWith({
      existing: await repo.getUserConfig(authUser.id),
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      apiKey: body.apiKey,
      secret: c.env.ENCRYPTION_SECRET,
    })
    return c.json(result, 200)
  })
  .openapi(listInstanceAiModelsRoute, async (c) => {
    if (!c.env.DB || !c.env.ENCRYPTION_SECRET) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }
    const body = c.req.valid('json')
    const repo = createAiConfigRepository(c.env.DB)
    const result = await listModelsWith({
      existing: await repo.getInstanceConfig(),
      provider: body.provider,
      baseUrl: body.baseUrl ?? null,
      apiKey: body.apiKey,
      secret: c.env.ENCRYPTION_SECRET,
    })
    return c.json(result, 200)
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
