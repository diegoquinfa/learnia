import { createRoute, z } from '@hono/zod-openapi'
import { createOpenApiApp, jsonContent } from '../../../shared/openapi'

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

export const systemRoutes = createOpenApiApp().openapi(
  healthRoute,
  (c) => {
    return c.json({ status: 'ok' as const, service: 'learnia-api' as const }, 200)
  },
)
