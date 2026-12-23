import { createRoute } from '@hono/zod-openapi'
import type { D1Binding } from '@learnia/db'
import { DomainError, ERROR_CODES, type InstanceRole } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { courseIdParamSchema } from '../../courses/presentation/course.schemas'
import { createAdaptRepository, loadAdaptivePlan } from '../infrastructure/adapt.repository'
import { createLearningRepository } from '../infrastructure/learning.repository'
import {
  adaptPlanQuerySchema,
  adaptivePlanResponseSchema,
  deleteSkipQuerySchema,
  skipBodySchema,
} from './adapt.schemas'

const HOUR_MS = 3_600_000

type AuthUser = { id: string; instanceRole: InstanceRole }

async function assertAdaptAccess(
  authUser: AuthUser,
  binding: D1Binding,
  courseId: string,
  lessonId?: string,
) {
  const courseRepo = createCourseRepository(binding)
  const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
  assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })
  if (lessonId) {
    const learningRepo = createLearningRepository(binding)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
  }
}

const planRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/adapt/plan',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: { params: courseIdParamSchema, query: adaptPlanQuerySchema },
  responses: {
    200: jsonContent(adaptivePlanResponseSchema, 'Adaptive plan'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const skipRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/adapt/skip',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: { params: courseIdParamSchema, body: jsonContent(skipBodySchema, 'Concept to skip') },
  responses: {
    200: jsonContent(adaptivePlanResponseSchema, 'Updated adaptive plan'),
    400: jsonContent(apiErrorSchema, 'Invalid skip'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const deleteSkipRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}/adapt/skip',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: { params: courseIdParamSchema, query: deleteSkipQuerySchema },
  responses: {
    200: jsonContent(adaptivePlanResponseSchema, 'Updated adaptive plan'),
    400: jsonContent(apiErrorSchema, 'Invalid skip'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

export const adaptRoutes = createOpenApiApp()
  .openapi(planRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId } = c.req.valid('param')
    const { lessonId } = c.req.valid('query')
    await assertAdaptAccess(authUser, c.env.DB, courseId, lessonId)
    const plan = await loadAdaptivePlan(c.env.DB, {
      userId: authUser.id,
      courseId,
      lessonId,
    })
    return c.json(plan, 200)
  })
  .openapi(skipRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId } = c.req.valid('param')
    const body = c.req.valid('json')
    await assertAdaptAccess(authUser, c.env.DB, courseId, body.lessonId)
    const now = Date.now()
    await createAdaptRepository(c.env.DB).upsertSkip({
      id: crypto.randomUUID(),
      userId: authUser.id,
      courseId,
      lessonId: body.lessonId ?? null,
      concept: body.concept,
      skippedUntil: new Date(now + body.durationHours * HOUR_MS),
      now: new Date(now),
    })
    const plan = await loadAdaptivePlan(c.env.DB, {
      userId: authUser.id,
      courseId,
      lessonId: body.lessonId,
      now,
    })
    return c.json(plan, 200)
  })
  .openapi(deleteSkipRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId } = c.req.valid('param')
    const { concept, lessonId } = c.req.valid('query')
    await assertAdaptAccess(authUser, c.env.DB, courseId, lessonId)
    await createAdaptRepository(c.env.DB).deleteSkip(authUser.id, courseId, concept)
    const plan = await loadAdaptivePlan(c.env.DB, {
      userId: authUser.id,
      courseId,
      lessonId,
    })
    return c.json(plan, 200)
  })
