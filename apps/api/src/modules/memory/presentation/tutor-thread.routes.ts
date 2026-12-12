import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { DomainError, ERROR_CODES, tutorActivityModeSchema } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { refreshThreadSummary } from '../../ai/application/summarize-thread'
import {
  continuationSeed,
  parseSummary,
  serializeSummary,
} from '../../ai/domain/tutor-window.policy'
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

const threadHistoryResponseSchema = z
  .object({
    threads: z.array(
      z.object({
        id: z.string(),
        /** The conversation's opening question, or null when it has none. */
        preview: z.string().nullable(),
        messageCount: z.number().int(),
        createdAt: z.string(),
        updatedAt: z.string(),
      }),
    ),
  })
  .openapi('TutorThreadHistoryResponse')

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

const resumeThreadBodySchema = z
  .object({
    /** The earlier (archived) conversation to continue. */
    fromThreadId: threadIdSchema,
    /** The new conversation's client-chosen id. */
    threadId: threadIdSchema,
  })
  .openapi('ResumeTutorThreadInput')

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
const listHistoryRoute = createRoute({
  method: 'get',
  path: `${base}/history`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema },
  responses: {
    200: jsonContent(threadHistoryResponseSchema, 'Earlier conversations, latest archived first'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})
const resumeThreadRoute = createRoute({
  method: 'post',
  path: `${base}/resume`,
  tags: ['Tutor thread'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    query: retireQuerySchema,
    body: jsonContent(resumeThreadBodySchema, 'Earlier conversation and the new one'),
  },
  responses: {
    200: jsonContent(
      threadResponseSchema,
      'New active conversation seeded with the earlier summary',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
    409: jsonContent(
      apiErrorSchema,
      'Earlier conversation not yours or not archived, or id in use',
    ),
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
const HISTORY_SIZE = 50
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
    // Best-effort, after the response where the runtime allows: a failed summary only means the
    // next tutor turn sends the full history, as before.
    const summarized = refreshThreadSummary(c.env, scope.userId, repo, thread).catch(() => {})
    try {
      c.executionCtx.waitUntil(summarized)
    } catch {
      await summarized
    }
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
  .openapi(listHistoryRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const scope = await lessonScope(c, courseId, lessonId)
    const threads = await createTutorThreadRepository(c.env.DB!).listArchived(scope, HISTORY_SIZE)
    return c.json(
      {
        threads: threads.map((thread) => ({
          ...thread,
          createdAt: thread.createdAt.toISOString(),
          updatedAt: thread.updatedAt.toISOString(),
        })),
      },
      200,
    )
  })
  .openapi(resumeThreadRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { threadId: retiredId } = c.req.valid('query')
    const { fromThreadId, threadId } = c.req.valid('json')
    const scope = await lessonScope(c, courseId, lessonId)
    const repo = createTutorThreadRepository(c.env.DB!)
    // Everything is checked before the current conversation is set aside.
    const earlier = await repo.getOwnedThread(scope, fromThreadId)
    if (earlier?.status !== 'archived' || (await repo.threadExists(threadId))) {
      throw refuse({ reason: 'thread_stale' })
    }
    const summary = parseSummary(earlier.summary)
    const uncovered = await repo.listRange(
      earlier.id,
      summary?.through ?? 0,
      await repo.nextPosition(earlier.id),
    )
    const seed = continuationSeed(summary, uncovered)
    const now = new Date()
    await repo.archiveActive(scope, now, retiredId)
    const opened = await repo.openThread(scope, earlier.title, now, threadId)
    if (!opened.thread) throw refuse({ reason: opened.refused })
    // No model call: the earlier summary and its uncovered exchanges are the new summary.
    if (seed) {
      await repo.setSummary(opened.thread.id, serializeSummary({ text: seed, through: 0 }), null)
    }
    return c.json({ thread: serializeThread(opened.thread, { messages: [], hasMore: false }) }, 200)
  })
  .openapi(deleteHistoryRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { threadId } = c.req.valid('query')
    const scope = await lessonScope(c, courseId, lessonId)
    const repo = createTutorThreadRepository(c.env.DB!)
    const deleted = await repo.deleteHistory(scope, new Date(), threadId)
    return c.json({ deleted }, 200)
  })
