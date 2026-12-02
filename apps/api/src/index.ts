import { OpenAPIHono } from '@hono/zod-openapi'
import { Scalar } from '@scalar/hono-api-reference'
import { systemRoutes } from './modules/system/presentation/system.routes'
import { handleApiError } from './shared/errors'
import type { ApiBindings, AppEnv } from './shared/types'

export const api = new OpenAPIHono<AppEnv>()
  .basePath('/api')
  .route('/', systemRoutes)

api.onError(handleApiError)

api.doc('/openapi.json', {
  openapi: '3.1.0',
  info: {
    title: 'Learnia API',
    version: '0.1.0',
    description: 'Open-source self-hosted AI learning platform API',
  },
})

api.get(
  '/docs',
  Scalar({
    url: '/api/openapi.json',
    pageTitle: 'Learnia API Reference',
  }),
)

export type AppType = typeof api
export type { ApiBindings, AppEnv }

export default api
