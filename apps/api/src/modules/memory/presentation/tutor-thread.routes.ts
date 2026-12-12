import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { DomainError, ERROR_CODES, tutorActivityModeSchema } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { lessonIdParamSchema } from '../../courses/presentation/course.schemas'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import {
  createTutorThreadRepository,
  type MessagePage,
  type ThreadScope,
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
  /** Older messages exist before the first one returned. */
  hasMore: z.boolean(),
})

const threadResponseSchema = z
  .object({ thread: threadSchema.nullable() })
  .openapi('TutorThreadResponse')

const resetThreadResponseSchema = z
  .object({ archived: z.literal(true), thread: threadSchema.nullable() })
  .openapi('ResetTutorThreadResponse')

const deleteHistoryResponseSchema = z
  .object({ deleted: z.number().int() })
  .openapi('DeleteTutorHistoryResponse')

// Client-chosen conversation identity; older clients omit it.
const threadIdSchema = z.uuid()

const threadPageQuerySchema = z.object({
  threadId: threadIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.coerce.number().int().min(0).optional(),
})

const retireQuerySchema = z.object({ threadId: threadIdSchema.optional() })

const appendThreadBodySchema = z
  .object({
    threadId: threadIdSchema.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant', 'system']),
          content: z.string().trim().min(1).max(32_000),
          style: z.string().max(100).optional(),
          activityMode: tutorActivityModeSchema.optional(),
          metadata: z.record(z.string(), z.unknown()).optional(),
          turnId: z.string().min(1).max(200).optional(),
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
  request: { params: lessonIdParamSchema, query: threadPageQuerySchema },
  responses: {
    200: jsonContent(threadResponseSchema, 'Active tutor thread with its latest messages, or null'),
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
    409: jsonContent(apiErrorSchema, 'Conversation was reset, deleted or belongs elsewhere'),
  },
})
const resetThreadRoute = createRoute({
  method: 'post',
  path: `${base}/reset`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema, query: retireQuerySchema },
  responses: {
    200: jsonContent(resetThreadResponseSchema, 'Archived active thread'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})
const deleteHistoryRoute = createRoute({
  method: 'delete',
  path: `${base}/history`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema, query: retireQuerySchema },
  responses: {
    200: jsonContent(deleteHistoryResponseSchema, 'Deleted conversations; memories untouched'),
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

function serializeThread(thread: TutorThreadRow, page: MessagePage) {
  return {
    id: thread.id,
    courseId: thread.courseId,
    lessonId: thread.lessonId,
    title: thread.title,
    status: thread.status,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
    messages: page.messages.map(serializeMessage),
    hasMore: page.hasMore,
  }
}

const PAGE_SIZE = 50
// `thread_stale`: reset, deleted or not yours, never reopened. `thread_conflict`: another
// conversation became the active one first; `activeThreadId` names it so the client may join it.
const refuse = (params: { reason: string; activeThreadId?: string }) =>
  new DomainError(ERROR_CODES.VALIDATION_ERROR, 409, params)

/** The caller's own threads in a lesson they can read. */
async function lessonScope(
  c: Context<AppEnv>,
  courseId: string,
  lessonId: string,
): Promise<ThreadScope> {
  const authUser = c.get('authUser')
  if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  assertCanReadCourse({
    actorRole: authUser.instanceRole,
    courseRole: await createCourseRepository(c.env.DB).getCourseRole(courseId, authUser.id),
  })
  if (!(await createLearningRepository(c.env.DB).lessonBelongsToCourse(courseId, lessonId))) {
    throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
  }
  return { userId: authUser.id, courseId, lessonId }
}

export const tutorThreadRoutes = createOpenApiApp()
  .openapi(getThreadRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { threadId, limit, before } = c.req.valid('query')
    const scope = await lessonScope(c, courseId, lessonId)
    const repo = createTutorThreadRepository(c.env.DB!)
    const thread = threadId
      ? await repo.getOwnedThread(scope, threadId)
      : await repo.getActiveThread(scope)
    if (!thread) return c.json({ thread: null }, 200)
    const page = await repo.listPage(thread.id, limit, before)
    return c.json({ thread: serializeThread(thread, page) }, 200)
  })
  .openapi(appendThreadRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const scope = await lessonScope(c, courseId, lessonId)
    const body = c.req.valid('json')
    const incoming =
      body.messages ??
      (body.content ? [{ role: body.role ?? 'user', content: body.content }] : undefined)
    if (!incoming || incoming.length === 0) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }
    const now = new Date()
    const repo = createTutorThreadRepository(c.env.DB!)
    const title = body.title ?? 'New conversation'
    const opened = await repo.openThread(scope, title, now, body.threadId)
    if (!opened.thread) {
      const { refused: reason, activeThreadId } = { activeThreadId: undefined, ...opened }
      throw refuse(activeThreadId ? { reason, activeThreadId } : { reason })
    }
    const { thread } = opened
    const outcome = await repo.appendMessages(
      thread,
      incoming.map((m) => ({
        role: m.role,
        content: m.content,
        style: 'style' in m ? m.style : null,
        activityMode: 'activityMode' in m ? m.activityMode : null,
        metadataJson: 'metadata' in m && m.metadata ? JSON.stringify(m.metadata) : null,
        turnId: 'turnId' in m ? m.turnId : null,
      })),
      now,
    )
    if (outcome !== 'stored') throw refuse({ reason: outcome })
    const page = await repo.listPage(thread.id, PAGE_SIZE)
    return c.json({ thread: serializeThread(thread, page) }, 201)
  })
  .openapi(resetThreadRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { threadId } = c.req.valid('query')
    const scope = await lessonScope(c, courseId, lessonId)
    const repo = createTutorThreadRepository(c.env.DB!)
    const archived = await repo.archiveActive(scope, new Date(), threadId)
    return c.json(
      {
        archived: true as const,
        thread: archived
          ? serializeThread(archived, await repo.listPage(archived.id, PAGE_SIZE))
          : null,
      },
      200,
    )
  })
  .openapi(deleteHistoryRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { threadId } = c.req.valid('query')
    const scope = await lessonScope(c, courseId, lessonId)
    const repo = createTutorThreadRepository(c.env.DB!)
    const deleted = await repo.deleteHistory(scope, new Date(), threadId)
    return c.json({ deleted }, 200)
  })
