import { createRoute } from '@hono/zod-openapi'
import type { D1Binding } from '@learnia/db'
import {
  deriveReviewState,
  DomainError,
  ERROR_CODES,
  practiceEvidenceSchema,
  type InstanceRole,
  type PracticeEvidence,
} from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { lessonIdParamSchema } from '../../courses/presentation/course.schemas'
import { createLearningRepository } from '../infrastructure/learning.repository'
import {
  createPracticeRepository,
  type FlashcardRow,
  type PracticeEvidenceRow,
} from '../infrastructure/practice.repository'
import {
  appendLessonNoteBodySchema,
  appendLessonNoteResponseSchema,
  createFlashcardBodySchema,
  createFlashcardResponseSchema,
  deleteFlashcardResponseSchema,
  flashcardIdParamSchema,
  recordPracticeEvidenceBodySchema,
  recordPracticeEvidenceResponseSchema,
  practiceSummaryResponseSchema,
} from './practice.schemas'

const UNSCORED_TYPES = new Set(['open_response', 'code_exercise', 'flashcard'])

type AuthUser = { id: string; instanceRole: InstanceRole }

async function assertPracticeAccess(
  authUser: AuthUser,
  binding: D1Binding,
  courseId: string,
  lessonId: string,
) {
  const courseRepo = createCourseRepository(binding)
  const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
  assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })
  const learningRepo = createLearningRepository(binding)
  if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
    throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
  }
}

function toDomainEvidence(row: PracticeEvidenceRow): PracticeEvidence {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    lessonId: row.lessonId,
    concept: row.concept,
    sourceEventId: row.sourceEventId,
    activityMode: row.activityMode,
    exerciseType: row.exerciseType,
    outcome: row.outcome,
    hintUsed: row.hintUsed,
    scored: row.scored,
    createdAt: row.createdAt.getTime(),
  }
}

function evidenceResponse(row: PracticeEvidenceRow) {
  return { ...toDomainEvidence(row), createdAt: row.createdAt.toISOString() }
}

function reviewStatesResponse(rows: PracticeEvidenceRow[]) {
  return deriveReviewState(rows.map(toDomainEvidence)).map((s) => ({
    ...s,
    updatedAt: new Date(s.updatedAt).toISOString(),
  }))
}

function flashcardResponse(row: FlashcardRow) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

const recordEvidenceRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/lessons/{lessonId}/practice/evidence',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(recordPracticeEvidenceBodySchema, 'Practice evidence'),
  },
  responses: {
    200: jsonContent(recordPracticeEvidenceResponseSchema, 'Persisted practice evidence'),
    400: jsonContent(apiErrorSchema, 'Invalid practice evidence'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const getPracticeSummaryRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/lessons/{lessonId}/practice/summary',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: { params: lessonIdParamSchema },
  responses: {
    200: jsonContent(practiceSummaryResponseSchema, 'Practice summary for the lesson'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const createFlashcardRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/lessons/{lessonId}/flashcards',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(createFlashcardBodySchema, 'Flashcard to create'),
  },
  responses: {
    200: jsonContent(createFlashcardResponseSchema, 'Created (or deduplicated) flashcard'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const deleteFlashcardRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}/lessons/{lessonId}/flashcards/{cardId}',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: { params: flashcardIdParamSchema },
  responses: {
    200: jsonContent(deleteFlashcardResponseSchema, 'Deleted flashcard'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson or flashcard not found'),
  },
})

const appendNoteRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/lessons/{lessonId}/notes/append',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(appendLessonNoteBodySchema, 'Content to append to the lesson note'),
  },
  responses: {
    200: jsonContent(appendLessonNoteResponseSchema, 'Updated lesson note'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

export const practiceRoutes = createOpenApiApp()
  .openapi(recordEvidenceRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const body = c.req.valid('json')
    await assertPracticeAccess(authUser, c.env.DB, courseId, lessonId)

    let outcome = body.outcome
    let scored: boolean
    if (UNSCORED_TYPES.has(body.exerciseType)) {
      if (body.outcome !== 'unverified' || body.scored === true) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
      }
      outcome = 'unverified'
      scored = false
    } else {
      scored = body.outcome !== 'unverified'
      if (body.scored !== undefined && body.scored !== scored) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
      }
    }

    const candidate: PracticeEvidence = {
      id: crypto.randomUUID(),
      userId: authUser.id,
      courseId,
      lessonId,
      concept: body.concept,
      sourceEventId: body.sourceEventId,
      activityMode: body.activityMode,
      exerciseType: body.exerciseType,
      outcome,
      hintUsed: body.hintUsed,
      scored,
      createdAt: Date.now(),
    }
    if (!practiceEvidenceSchema.safeParse(candidate).success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }

    const repo = createPracticeRepository(c.env.DB)
    const { row, deduplicated } = await repo.insertEvidence({
      ...candidate,
      createdAt: new Date(candidate.createdAt),
    })
    if (deduplicated && (row.courseId !== courseId || row.lessonId !== lessonId)) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 409)
    }
    const all = await repo.listEvidenceForLesson(authUser.id, courseId, lessonId)
    return c.json(
      { evidence: evidenceResponse(row), deduplicated, reviewStates: reviewStatesResponse(all) },
      200,
    )
  })
  .openapi(getPracticeSummaryRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    await assertPracticeAccess(authUser, c.env.DB, courseId, lessonId)
    const repo = createPracticeRepository(c.env.DB)
    const [evidence, flashcards] = await Promise.all([
      repo.listEvidenceForLesson(authUser.id, courseId, lessonId),
      repo.listFlashcardsForLesson(authUser.id, courseId, lessonId),
    ])
    return c.json(
      {
        courseId,
        lessonId,
        evidence: evidence.map(evidenceResponse),
        reviewStates: reviewStatesResponse(evidence),
        flashcards: flashcards.map(flashcardResponse),
      },
      200,
    )
  })
  .openapi(createFlashcardRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const body = c.req.valid('json')
    await assertPracticeAccess(authUser, c.env.DB, courseId, lessonId)
    const now = new Date()
    const repo = createPracticeRepository(c.env.DB)
    const { row, deduplicated } = await repo.insertFlashcard({
      id: crypto.randomUUID(),
      userId: authUser.id,
      courseId,
      lessonId,
      sourceEventId: body.sourceEventId,
      front: body.front,
      back: body.back,
      concept: body.concept,
      createdAt: now,
      updatedAt: now,
    })
    if (deduplicated && (row.courseId !== courseId || row.lessonId !== lessonId)) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 409)
    }
    return c.json({ flashcard: flashcardResponse(row), deduplicated }, 200)
  })
  .openapi(deleteFlashcardRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId, cardId } = c.req.valid('param')
    await assertPracticeAccess(authUser, c.env.DB, courseId, lessonId)
    const repo = createPracticeRepository(c.env.DB)
    const deleted = await repo.deleteFlashcard({
      cardId,
      userId: authUser.id,
      courseId,
      lessonId,
    })
    if (!deleted) throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    return c.json({ cardId, deleted: true as const }, 200)
  })
  .openapi(appendNoteRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId, lessonId } = c.req.valid('param')
    const body = c.req.valid('json')
    await assertPracticeAccess(authUser, c.env.DB, courseId, lessonId)

    const learningRepo = createLearningRepository(c.env.DB)
    const existing = await learningRepo.getLessonNote(lessonId, authUser.id)
    const existingContent = existing?.contentMarkdown ?? ''
    // Block-boundary retry guard: only match a standalone appended block, never an inner substring.
    const hasExactBlock =
      existingContent === body.contentMarkdown ||
      existingContent.startsWith(`${body.contentMarkdown}\n\n`) ||
      existingContent.endsWith(`\n\n${body.contentMarkdown}`) ||
      existingContent.includes(`\n\n${body.contentMarkdown}\n\n`)
    if (body.sourceEventId && existingContent && hasExactBlock) {
      return c.json(
        {
          lessonId,
          contentMarkdown: existingContent,
          updatedAt: existing!.updatedAt.toISOString(),
          deduplicated: true,
        },
        200,
      )
    }
    const contentMarkdown = existingContent
      ? `${existingContent}\n\n${body.contentMarkdown}`
      : body.contentMarkdown
    const saved = await learningRepo.upsertLessonNote({
      lessonId,
      userId: authUser.id,
      contentMarkdown,
      now: new Date(),
    })
    return c.json(
      {
        lessonId: saved.lessonId,
        contentMarkdown: saved.contentMarkdown,
        updatedAt: saved.updatedAt.toISOString(),
        deduplicated: false,
      },
      200,
    )
  })
