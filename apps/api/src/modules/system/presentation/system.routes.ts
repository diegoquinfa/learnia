import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'

const healthResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('learnia-api'),
  })
  .openapi('HealthResponse')

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['System'],
  responses: {
    200: jsonContent(healthResponseSchema, 'API health check'),
  },
})

export const systemRoutes = new OpenAPIHono<AppEnv>().openapi(
  healthRoute,
  (c) => {
    return c.json({ status: 'ok' as const, service: 'learnia-api' as const }, 200)
  },
)
