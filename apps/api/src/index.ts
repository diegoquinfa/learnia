import { Scalar } from '@scalar/hono-api-reference'
import { adminRoutes } from './modules/admin/presentation/admin.routes'
import { aiChatRoutes } from './modules/ai/presentation/ai-chat.routes'
import { aiConfigRoutes } from './modules/ai/presentation/ai-config.routes'
import { aiUsageRoutes } from './modules/ai/presentation/ai-usage.routes'
import { courseWritingRoutes } from './modules/ai/presentation/course-writing.routes'
import { authRoutes } from './modules/auth/presentation/auth.routes'
import { coursePackageRoutes } from './modules/course-packages/presentation/course-package.routes'
import { courseContentRoutes } from './modules/courses/presentation/course-content.routes'
import { courseMembersRoutes } from './modules/courses/presentation/course-members.routes'
import { courseRoutes } from './modules/courses/presentation/course.routes'
import { inviteRoutes } from './modules/invites/presentation/invite.routes'
import { adaptRoutes } from './modules/learning/presentation/adapt.routes'
import { learningRoutes } from './modules/learning/presentation/learning.routes'
import { memoryRoutes } from './modules/memory/presentation/memory.routes'
import { tutorThreadRoutes } from './modules/memory/presentation/tutor-thread.routes'
import { practiceRoutes } from './modules/learning/presentation/practice.routes'
import { mcpRoutes } from './modules/mcp/presentation/mcp.routes'
import { handleWellKnownRequest } from './modules/mcp/presentation/well-known.handler'
import { programRoutes } from './modules/programs/presentation/program.routes'
import { systemRoutes } from './modules/system/presentation/system.routes'
import { handleApiError } from './shared/errors'
import { createOpenApiApp } from './shared/openapi'
import type { ApiBindings, AppEnv, CourseWriterParams } from './shared/types'

export const api = createOpenApiApp()
  .basePath('/api')
  .route('/', systemRoutes)
  .route('/', authRoutes)
  .route('/', adminRoutes)
  .route('/', inviteRoutes)
  .route('/', courseRoutes)
  .route('/', courseMembersRoutes)
  .route('/', courseContentRoutes)
  .route('/', programRoutes)
  .route('/', coursePackageRoutes)
  .route('/', learningRoutes)
  .route('/', practiceRoutes)
  .route('/', adaptRoutes)
  .route('/', aiConfigRoutes)
  .route('/', aiChatRoutes)
  .route('/', aiUsageRoutes)
  .route('/', courseWritingRoutes)
  .route('/', memoryRoutes)
  .route('/', tutorThreadRoutes)
  .route('/', mcpRoutes)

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
    pageTitle: 'Learnia API Reference',
    sources: [
      { title: 'Learnia API', url: '/api/openapi.json' },
      { title: 'Better Auth', url: '/api/auth/open-api/generate-schema' },
    ],
  }),
)

export type AppType = typeof api
export type { ApiBindings, AppEnv, CourseWriterParams }
export { handleWellKnownRequest }

export default api
