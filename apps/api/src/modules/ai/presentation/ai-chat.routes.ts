import { createRoute, z } from '@hono/zod-openapi'
import {
  DomainError,
  ERROR_CODES,
  TUTOR_FOCUS_HEADER,
  tutorActivityModeSchema,
  tutorFocusSchema,
} from '@learnia/domain'
import { chat, maxIterations, toServerSentEventsResponse, type ModelMessage } from '@tanstack/ai'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import {
  assertCanCreateCourse,
  assertCanEditCourse,
  assertCanReadCourse,
} from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { loadAdaptivePlan } from '../../learning/infrastructure/adapt.repository'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import { createLearniaTools } from '../../mcp/presentation/learnia-tools'
import { createMemoryService } from '../../memory/application/memory.service'
import { createTutorThreadRepository } from '../../memory/infrastructure/tutor-thread.repository'
import { buildTutorContext } from '../application/build-tutor-context'
import { createRememberTool } from '../application/remember-tool'
import { resolveAiProviderConfig } from '../application/resolve-ai-provider'
import {
  buildAiSystemPrompts,
  missingOnboardingTopics,
  selectInAppChatTools,
} from '../domain/ai-prompt.policy'
import { attachLessonReference } from '../domain/tutor-context.policy'
import { parseSummary, windowTurns } from '../domain/tutor-window.policy'
import { createAiTextAdapter } from '../infrastructure/ai-adapter.factory'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'
import { isOpenCodeGo, openCodeGoSessionId } from '../infrastructure/opencode-go'
import { extractUsageFromChunk } from '../domain/ai-usage.policy'

const aiChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(32_000),
})

export const aiChatBodySchema = z
  .object({
    messages: z.array(aiChatMessageSchema).min(1).max(100),
    mode: z.enum(['tutor', 'author']).default('tutor'),
    tutorStyle: z.enum(['socratic', 'qa']).default('socratic'),
    activityMode: tutorActivityModeSchema.default('chat'),
    courseId: z.string().min(1).optional(),
    lessonId: z.string().min(1).optional(),
    threadId: z.string().min(1).optional(),
    // Lesson tutor only: a passage in the shared lesson projection, verified server-side.
    focus: tutorFocusSchema.optional(),
  })
  .openapi('AiChatInput')

const aiChatRoute = createRoute({
  method: 'post',
  path: '/ai/chat',
  tags: ['AI'],
  middleware: [requireAuth] as const,
  request: {
    body: jsonContent(aiChatBodySchema, 'Chat history and optional learning/authoring context'),
  },
  responses: {
    200: {
      description: 'Server-Sent Events stream from TanStack AI chat()',
      content: {
        'text/event-stream': {
          schema: z.string(),
        },
      },
    },
    400: jsonContent(apiErrorSchema, 'AI provider not configured or invalid context'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course or authoring access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found in course'),
  },
})

export const aiChatRoutes = createOpenApiApp().openapi(aiChatRoute, async (c) => {
  const authUser = c.get('authUser')
  if (!authUser || !c.env.DB) {
    throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  }

  const body = c.req.valid('json')
  if (body.focus && (body.mode !== 'tutor' || !body.courseId || !body.lessonId)) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }

  if (body.mode === 'author') {
    if (body.courseId) {
      const courseRepo = createCourseRepository(c.env.DB)
      const courseRole = await courseRepo.getCourseRole(body.courseId, authUser.id)
      assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })
    } else {
      assertCanCreateCourse(authUser.instanceRole)
    }
  } else if (body.courseId) {
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(body.courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })
  }

  if (body.lessonId) {
    if (!body.courseId) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }
    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(body.courseId, body.lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
  }

  const resolved = await resolveAiProviderConfig(c.env, authUser.id)
  if (!resolved) {
    throw new DomainError(ERROR_CODES.AI_NOT_CONFIGURED, 400)
  }

  // Access and membership are checked above; author mode keeps its tool-only context.
  const tutorContext =
    body.mode === 'tutor' && body.courseId && body.lessonId
      ? await buildTutorContext(
          createCourseRepository(c.env.DB),
          body.courseId,
          body.lessonId,
          body.focus,
        )
      : null
  // A summarized conversation sends its summary plus the latest window, not the whole history.
  // Only the learner's own thread in this lesson; a lookup failure keeps the full history.
  const summary =
    body.mode === 'tutor' && body.threadId && body.courseId && body.lessonId
      ? parseSummary(
          (
            await createTutorThreadRepository(c.env.DB)
              .getOwnedThread(
                { userId: authUser.id, courseId: body.courseId, lessonId: body.lessonId },
                body.threadId,
              )
              .catch(() => null)
          )?.summary,
        )
      : null
  const recent = windowTurns(body.messages, summary)
  // Evidence rides in the latest learner turn as reference data, never in system prompts.
  const lessonTurns = tutorContext
    ? attachLessonReference(recent, tutorContext.evidence.text)
    : null

  // Best-effort bounded recall in tutor mode only; a recall failure never blocks tutoring.
  // Skipped entirely when memory/recall is paused (recall returns empty in that case).
  let learnerMemory: Awaited<ReturnType<ReturnType<typeof createMemoryService>['recall']>> | null =
    null
  if (body.mode === 'tutor' && c.env.DB) {
    try {
      const lastUser = body.messages.findLast((m) => m.role === 'user')
      learnerMemory = await createMemoryService(c.env.DB).recall({
        userId: authUser.id,
        courseId: body.courseId,
        lessonId: body.lessonId,
        question: lastUser?.content ?? '',
        heading: tutorContext?.lesson.title,
      })
    } catch {
      learnerMemory = null
    }
  }

  // Best-effort adaptive plan in tutor review mode; a failure never blocks tutoring.
  let adaptiveRecommendation: Awaited<ReturnType<typeof loadAdaptivePlan>>['nextRecommendation'] =
    null
  if (body.mode === 'tutor' && body.activityMode === 'review' && body.courseId && c.env.DB) {
    try {
      const plan = await loadAdaptivePlan(c.env.DB, {
        userId: authUser.id,
        courseId: body.courseId,
        lessonId: body.lessonId,
        lessonTitle: tutorContext?.lesson.title,
      })
      adaptiveRecommendation = plan.nextRecommendation
    } catch {
      adaptiveRecommendation = null
    }
  }

  const threadId = body.threadId ?? crypto.randomUUID()
  const goSessionId = isOpenCodeGo(resolved.provider, resolved.baseUrl)
    ? await openCodeGoSessionId(authUser.id, threadId, [body.mode, body.courseId, body.lessonId])
    : undefined
  const adapter = createAiTextAdapter(resolved, goSessionId)
  const allTools = createLearniaTools({
    binding: c.env.DB,
    actor: { id: authUser.id, instanceRole: authUser.instanceRole },
  })
  const tools = [
    ...selectInAppChatTools(allTools, body.mode),
    // The tutor's only write, scoped to the learner's own memory.
    ...(body.mode === 'tutor'
      ? [
          createRememberTool({
            binding: c.env.DB,
            actor: authUser,
            threadId,
            turnKey: JSON.stringify([body.messages.length, body.messages.at(-1)?.content]),
          }),
        ]
      : []),
  ]

  const abortController = new AbortController()
  c.req.raw.signal.addEventListener('abort', () => abortController.abort(), {
    once: true,
  })

  const userTurnCount = body.messages.filter((m) => m.role === 'user').length
  const onboardingTopics =
    body.mode === 'tutor' && body.activityMode === 'chat' && !summary && userTurnCount <= 2
      ? missingOnboardingTopics(learnerMemory)
      : null

  const stream = chat({
    adapter,
    messages: (lessonTurns ?? recent) as ModelMessage[],
    threadId,
    systemPrompts: buildAiSystemPrompts({
      mode: body.mode,
      tutorStyle: body.mode === 'tutor' ? body.tutorStyle : undefined,
      activityMode: body.mode === 'tutor' ? body.activityMode : undefined,
      courseId: body.courseId,
      lessonId: body.lessonId,
      lessonReference: lessonTurns !== null,
      accountName: body.mode === 'tutor' ? authUser.name : undefined,
      learnerMemory,
      missingOnboardingTopics: onboardingTopics,
      adaptiveRecommendation,
      conversationSummary: summary?.text,
    }),
    tools: [...tools],
    agentLoopStrategy: maxIterations(8),
    abortController,
  })

  const trackedStream = (async function* () {
    let promptTokens = 0
    let completionTokens = 0
    let totalTokens = 0
    let sawChunk = false
    let finished = false
    let failed = false
    try {
      for await (const chunk of stream) {
        sawChunk = true
        if (chunk.type === 'RUN_FINISHED') finished = true
        if (chunk.type === 'RUN_ERROR') failed = true
        const usage = extractUsageFromChunk(chunk)
        if (usage) {
          promptTokens += usage.promptTokens
          completionTokens += usage.completionTokens
          totalTokens += usage.totalTokens
        }
        yield chunk
      }
    } finally {
      if (sawChunk && c.env.DB) {
        const task = new AiUsageRepository(c.env.DB)
          .recordUsage({
            userId: authUser.id,
            keySource: resolved.source,
            provider: resolved.provider,
            model: resolved.model,
            feature: body.mode,
            courseId: body.courseId,
            lessonId: body.lessonId,
            // A failed or cancelled first turn gets retried, so only a completed one counts.
            conversationCount: userTurnCount === 1 && finished && !failed ? 1 : 0,
            usage: { promptTokens, completionTokens, totalTokens },
          })
          .catch(() => {})
        try {
          c.executionCtx.waitUntil(task)
        } catch {
          await task
        }
      }
    }
  })()

  // The verified locator belongs to this turn's response, never to client-supplied text.
  const locator = lessonTurns ? tutorContext?.locator : null
  return toServerSentEventsResponse(trackedStream, {
    abortController,
    headers: locator ? { [TUTOR_FOCUS_HEADER]: JSON.stringify(locator) } : undefined,
  })
})
