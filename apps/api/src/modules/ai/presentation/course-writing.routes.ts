import { createRoute, z } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import type { Context } from 'hono'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanEditCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { courseIdParamSchema, lessonIdParamSchema } from '../../courses/presentation/course.schemas'
import { createCourseWritingService } from '../application/course-writing.service'

const statusSchema = z.enum(['queued', 'writing', 'ready', 'failed'])

const courseWritingSchema = z
  .object({
    /** False when this instance has no Workflow to write with. */
    available: z.boolean(),
    lessons: z.array(
      z.object({ lessonId: z.string(), status: statusSchema, hasQuiz: z.boolean() }),
    ),
  })
  .openapi('CourseWriting')

const lessonDraftSchema = z
  .object({
    draft: z
      .object({
        runId: z.string(),
        status: statusSchema,
        contentMarkdown: z.string(),
        quiz: z
          .object({
            title: z.string(),
            questions: z.array(
              z.object({
                prompt: z.string(),
                options: z.array(z.string()),
                correctIndex: z.number().int(),
                explanation: z.string(),
              }),
            ),
          })
          .nullable(),
      })
      .nullable(),
  })
  .openapi('LessonDraft')

const doneSchema = z.object({ done: z.literal(true) })

const errors = {
  401: jsonContent(apiErrorSchema, 'Authentication required'),
  403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
}

const base = { tags: ['AI'], middleware: requireAuth }
const writing = { ...base, path: '/courses/{courseId}/writing' } as const
const draft = { ...base, path: '/courses/{courseId}/lessons/{lessonId}/draft' } as const

const statusRoute = createRoute({
  ...writing,
  method: 'get',
  request: { params: courseIdParamSchema },
  responses: { 200: jsonContent(courseWritingSchema, 'Drafts of the course'), ...errors },
})

const startRoute = createRoute({
  ...writing,
  method: 'post',
  request: { params: courseIdParamSchema },
  responses: {
    202: jsonContent(courseWritingSchema, 'The empty lessons are being written'),
    400: jsonContent(apiErrorSchema, 'AI provider not configured'),
    ...errors,
    503: jsonContent(apiErrorSchema, 'This instance cannot write in the background'),
  },
})

const stopRoute = createRoute({
  ...writing,
  method: 'delete',
  request: { params: courseIdParamSchema },
  responses: { 200: jsonContent(courseWritingSchema, 'Drafts written so far'), ...errors },
})

const findRoute = createRoute({
  ...draft,
  method: 'get',
  request: { params: lessonIdParamSchema },
  responses: { 200: jsonContent(lessonDraftSchema, 'Draft of the lesson, if any'), ...errors },
})

const discardRoute = createRoute({
  ...draft,
  method: 'delete',
  request: { params: lessonIdParamSchema },
  responses: { 200: jsonContent(doneSchema, 'Draft discarded'), ...errors },
})

const acceptRoute = createRoute({
  ...draft,
  path: `${draft.path}/accept`,
  method: 'post',
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(
      z.object({
        /** The draft the author read: another one of the same lesson is not published. */
        runId: z.string().optional(),
        /** Whether it may replace the text the lesson already has. */
        replace: z.boolean().default(false),
        /** The text as the author edited it, instead of the one the AI wrote. */
        contentMarkdown: z.string().optional(),
      }),
      'How to publish the draft',
    ),
  },
  responses: {
    200: jsonContent(doneSchema, 'The draft is now the lesson'),
    ...errors,
    404: jsonContent(apiErrorSchema, 'No draft is ready for this lesson'),
    409: jsonContent(apiErrorSchema, 'The lesson already has content'),
  },
})

/** Only owners and editors of the course reach its drafts. */
async function editorOf(c: Context<AppEnv>, courseId: string) {
  const authUser = c.get('authUser')
  if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  const courseRole = await createCourseRepository(c.env.DB).getCourseRole(courseId, authUser.id)
  assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })
  return { userId: authUser.id, service: createCourseWritingService(c.env) }
}

export const courseWritingRoutes = createOpenApiApp()
  .openapi(statusRoute, async (c) => {
    const { courseId } = c.req.valid('param')
    const { service } = await editorOf(c, courseId)
    return c.json(await service.status(courseId), 200)
  })
  .openapi(startRoute, async (c) => {
    const { courseId } = c.req.valid('param')
    const { service, userId } = await editorOf(c, courseId)
    return c.json(await service.start(courseId, userId), 202)
  })
  .openapi(stopRoute, async (c) => {
    const { courseId } = c.req.valid('param')
    const { service } = await editorOf(c, courseId)
    return c.json(await service.stop(courseId), 200)
  })
  .openapi(findRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { service } = await editorOf(c, courseId)
    const found = await service.find(courseId, lessonId)
    return c.json(
      {
        draft: found && {
          runId: found.runId,
          status: found.status,
          contentMarkdown: found.contentMarkdown,
          quiz: found.quiz,
        },
      },
      200,
    )
  })
  .openapi(discardRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { service } = await editorOf(c, courseId)
    await service.discard(courseId, lessonId)
    return c.json({ done: true as const }, 200)
  })
  .openapi(acceptRoute, async (c) => {
    const { courseId, lessonId } = c.req.valid('param')
    const { service } = await editorOf(c, courseId)
    await service.accept(courseId, lessonId, c.req.valid('json'))
    return c.json({ done: true as const }, 200)
  })
