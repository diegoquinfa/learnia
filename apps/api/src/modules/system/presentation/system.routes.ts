import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { AppEnv } from '../../../shared/types'

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['System'],
  responses: {
    200: {
      description: 'API health check',
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('ok'),
            service: z.literal('learnia-api'),
          }),
        },
      },
    },
  },
})

export const systemRoutes = new OpenAPIHono<AppEnv>().openapi(healthRoute, (c) => {
  return c.json({ status: 'ok' as const, service: 'learnia-api' as const }, 200)
})
