import { createRoute, z } from '@hono/zod-openapi'
import { AI_USAGE_FEATURES, AI_USAGE_KEY_SOURCES } from '@learnia/db/schema'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth, requireInstanceRole } from '../../auth/presentation/auth.middleware'
import { AI_USAGE_GRANULARITIES, resolveAnalyticsWindow } from '../domain/ai-usage.policy'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'

// A calendar date or an ISO timestamp; anything else is a 400, never a silent default.
const usageBoundSchema = z.union([z.iso.date(), z.iso.datetime({ offset: true })])

const baseUsageQuerySchema = z.object({
  granularity: z.enum(AI_USAGE_GRANULARITIES).default('day'),
  from: usageBoundSchema.optional(),
  to: usageBoundSchema.optional(),
  keySource: z.enum(AI_USAGE_KEY_SOURCES).optional(),
  provider: z.string().min(1).max(64).optional(),
  courseId: z.string().min(1).max(128).optional(),
})

const adminUsageQuerySchema = baseUsageQuerySchema.extend({
  userId: z.string().min(1).max(128).optional(),
})

const usageSummarySchema = z.object({
  requests: z.number().int(),
  conversations: z.number().int(),
  promptTokens: z.number().int(),
  completionTokens: z.number().int(),
  totalTokens: z.number().int(),
  estimatedCostMicroUsd: z.number().int(),
  pricedRequests: z.number().int(),
  unpricedRequests: z.number().int(),
})

const usageReportSchema = z
  .object({
    granularity: z.enum(AI_USAGE_GRANULARITIES),
    from: z.string(),
    to: z.string(),
    summary: usageSummarySchema,
    timeline: z.array(
      z.object({
        bucket: z.string(),
        requests: z.number().int(),
        conversations: z.number().int(),
        promptTokens: z.number().int(),
        completionTokens: z.number().int(),
        totalTokens: z.number().int(),
        estimatedCostMicroUsd: z.number().int(),
      }),
    ),
    byProviderModel: z.array(
      z.object({
        keySource: z.enum(AI_USAGE_KEY_SOURCES),
        provider: z.string(),
        model: z.string(),
        requests: z.number().int(),
        conversations: z.number().int(),
        promptTokens: z.number().int(),
        completionTokens: z.number().int(),
        totalTokens: z.number().int(),
        estimatedCostMicroUsd: z.number().int(),
      }),
    ),
    byFeature: z.array(
      z.object({
        feature: z.enum(AI_USAGE_FEATURES),
        requests: z.number().int(),
        totalTokens: z.number().int(),
        estimatedCostMicroUsd: z.number().int(),
      }),
    ),
    byCourse: z.array(
      z.object({
        courseId: z.string(),
        courseTitle: z.string().nullable(),
        requests: z.number().int(),
        conversations: z.number().int(),
        totalTokens: z.number().int(),
        estimatedCostMicroUsd: z.number().int(),
      }),
    ),
    byLesson: z.array(
      z.object({
        courseId: z.string(),
        courseTitle: z.string().nullable(),
        lessonId: z.string(),
        lessonTitle: z.string().nullable(),
        requests: z.number().int(),
        conversations: z.number().int(),
        totalTokens: z.number().int(),
        estimatedCostMicroUsd: z.number().int(),
      }),
    ),
    byUser: z
      .array(
        z.object({
          userId: z.string(),
          userName: z.string().nullable(),
          userEmail: z.string().nullable(),
          requests: z.number().int(),
          conversations: z.number().int(),
          totalTokens: z.number().int(),
          estimatedCostMicroUsd: z.number().int(),
        }),
      )
      .optional(),
  })
  .openapi('AiUsageReport')

const getUserAiUsageRoute = createRoute({
  method: 'get',
  path: '/ai/usage',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  request: { query: baseUsageQuerySchema },
  responses: {
    200: jsonContent(usageReportSchema, 'Authenticated user AI usage analytics'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

const getAdminAiUsageRoute = createRoute({
  method: 'get',
  path: '/admin/ai-usage',
  tags: ['AI', 'Admin'],
  middleware: [requireAuth, requireInstanceRole('super_admin')] as const,
  request: { query: adminUsageQuerySchema },
  responses: {
    200: jsonContent(usageReportSchema, 'Instance-wide AI usage analytics'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin role required'),
  },
})

export const aiUsageRoutes = createOpenApiApp()

aiUsageRoutes.openapi(getUserAiUsageRoute, async (c) => {
  const authUser = c.get('authUser')
  if (!authUser) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  if (!c.env.DB) throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  const query = c.req.valid('query')
  const { from, to } = resolveAnalyticsWindow(query.granularity, query.from, query.to)
  const report = await new AiUsageRepository(c.env.DB).getReport({
    granularity: query.granularity,
    from,
    to,
    userId: authUser.id,
    keySource: query.keySource,
    provider: query.provider,
    courseId: query.courseId,
    includeUsers: false,
  })
  return c.json(report, 200)
})

aiUsageRoutes.openapi(getAdminAiUsageRoute, async (c) => {
  if (!c.env.DB) throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  const query = c.req.valid('query')
  const { from, to } = resolveAnalyticsWindow(query.granularity, query.from, query.to)
  const report = await new AiUsageRepository(c.env.DB).getReport({
    granularity: query.granularity,
    from,
    to,
    userId: query.userId,
    keySource: query.keySource,
    provider: query.provider,
    courseId: query.courseId,
    includeUsers: true,
  })
  return c.json(report, 200)
})
