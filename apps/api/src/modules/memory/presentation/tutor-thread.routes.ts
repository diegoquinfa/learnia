import { createRoute, z } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES, tutorActivityModeSchema } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { lessonIdParamSchema } from '../../courses/presentation/course.schemas'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import {
  createTutorThreadRepository,
  type TutorThreadMessageRow,
  type TutorThreadRow,
} from '../infrastructure/tutor-thread.repository'

const threadMessageSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  style: z.string().nullable(),
  activityMode: tutorActivityModeSchema.nullable(),
  position: z.number().int(),
  createdAt: z.string(),
})

const threadSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  lessonId: z.string(),
  title: z.string(),
  status: z.enum(['active', 'archived']),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(threadMessageSchema),
})

const threadResponseSchema = z
  .object({ thread: threadSchema.nullable() })
  .openapi('TutorThreadResponse')

const resetThreadResponseSchema = z
  .object({ archived: z.literal(true), thread: threadSchema.nullable() })
  .openapi('ResetTutorThreadResponse')

const appendThreadBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant', 'system']),
          content: z.string().trim().min(1).max(32_000),
          style: z.string().max(100).optional(),
          activityMode: tutorActivityModeSchema.optional(),
          metadata: z.record(z.string(), z.unknown()).optional(),
        }),
      )
      .min(1)
      .max(100)
      .optional(),
    role: z.enum(['user', 'assistant', 'system']).optional(),
    content: z.string().trim().min(1).max(32_000).optional(),
  })
  .openapi('AppendTutorThreadMessagesInput')

const base = '/courses/{courseId}/lessons/{lessonId}/tutor/thread'

const getThreadRoute = createRoute({
  method: 'get',
  path: base,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema },
  responses: {
    200: jsonContent(threadResponseSchema, 'Active tutor thread or null'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})
const appendThreadRoute = createRoute({
  method: 'post',
  path: `${base}/messages`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(appendThreadBodySchema, 'Messages to append'),
  },
  responses: {
    201: jsonContent(threadResponseSchema, 'Thread with appended messages'),
    400: jsonContent(apiErrorSchema, 'Invalid messages'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})
const resetThreadRoute = createRoute({
  method: 'post',
  path: `${base}/reset`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema },
  responses: {
    200: jsonContent(resetThreadResponseSchema, 'Archived active thread'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

function serializeMessage(m: TutorThreadMessageRow) {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    style: m.style,
    activityMode: m.activityMode,
    position: m.position,
    createdAt: m.createdAt.toISOString(),
  }
}

function serializeThread(thread: TutorThreadRow, messages: TutorThreadMessageRow[]) {
  return {
    id: thread.id,
    courseId: thread.courseId,
    lessonId: thread.lessonId,
    title: thread.title,
    status: thread.status,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
    messages: messages.map(serializeMessage),
  }
}

export const tutorThreadRoutes = createOpenApiApp()
  .openapi(getThreadRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    assertCanReadCourse({
      actorRole: authUser.instanceRole,
      courseRole: await courseRepo.getCourseRole(courseId, authUser.id),
    })
    if (!(await createLearningRepository(c.env.DB).lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const repo = createTutorThreadRepository(c.env.DB)
    const thread = await repo.getActiveThread(authUser.id, courseId, lessonId)
    if (!thread) return c.json({ thread: null }, 200)
    return c.json({ thread: serializeThread(thread, await repo.listMessages(thread.id)) }, 200)
  })
  .openapi(appendThreadRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    assertCanReadCourse({
      actorRole: authUser.instanceRole,
      courseRole: await courseRepo.getCourseRole(courseId, authUser.id),
    })
    if (!(await createLearningRepository(c.env.DB).lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const body = c.req.valid('json')
    const incoming =
      body.messages ??
      (body.content ? [{ role: body.role ?? 'user', content: body.content }] : undefined)
    if (!incoming || incoming.length === 0) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }
    const now = new Date()
    const repo = createTutorThreadRepository(c.env.DB)
    const thread =
      (await repo.getActiveThread(authUser.id, courseId, lessonId)) ??
      (await repo.createThread({
        userId: authUser.id,
        courseId,
        lessonId,
        title: body.title ?? 'New conversation',
        now,
      }))
    await repo.appendMessages(
      thread,
      authUser.id,
      incoming.map((m) => ({
        role: m.role,
        content: m.content,
        style: 'style' in m ? m.style : null,
        activityMode: 'activityMode' in m ? m.activityMode : null,
        metadataJson: 'metadata' in m && m.metadata ? JSON.stringify(m.metadata) : null,
      })),
      now,
    )
    return c.json(
      { thread: serializeThread(thread, await repo.listMessages(thread.id)) },
      201,
    )
  })
  .openapi(resetThreadRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    assertCanReadCourse({
      actorRole: authUser.instanceRole,
      courseRole: await courseRepo.getCourseRole(courseId, authUser.id),
    })
    if (!(await createLearningRepository(c.env.DB).lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    const repo = createTutorThreadRepository(c.env.DB)
    const active = await repo.getActiveThread(authUser.id, courseId, lessonId)
    const archived = active ? await repo.archiveThread(active.id, new Date()) : null
    return c.json(
      {
        archived: true as const,
        thread: archived ? serializeThread(archived, await repo.listMessages(archived.id)) : null,
      },
      200,
    )
  })
