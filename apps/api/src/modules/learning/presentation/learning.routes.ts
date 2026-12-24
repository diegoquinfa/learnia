import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import {
  apiErrorSchema,
  createOpenApiApp,
  jsonContent,
} from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import {
  courseIdParamSchema,
  lessonIdParamSchema,
} from '../../courses/presentation/course.schemas'
import {
  buildStoredAttemptResults,
  computeCourseProgress,
  gradeQuizSubmission,
  latestAttempts,
  quizzesToReview,
  recentActivity,
  sortLearningOverviewCourses,
  type StoredGradedQuestionResult,
} from '../domain/learning.policy'
import { createLearningRepository } from '../infrastructure/learning.repository'
import {
  courseProgressResponseSchema,
  learningOverviewResponseSchema,
  lessonNoteResponseSchema,
  lessonProgressResponseSchema,
  listQuizAttemptsResponseSchema,
  quizAttemptSubmissionResponseSchema,
  setLessonProgressBodySchema,
  submitQuizAttemptBodySchema,
  upsertLessonNoteBodySchema,
} from './learning.schemas'

const getLearningOverviewRoute = createRoute({
  method: 'get',
  path: '/learning/overview',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  responses: {
    200: jsonContent(
      learningOverviewResponseSchema,
      'Caller enrolled courses with progress, next item, and recent activity',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})

const getCourseProgressRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/progress',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
  },
  responses: {
    200: jsonContent(courseProgressResponseSchema, 'User course progress summary'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
  },
})

const setLessonProgressRoute = createRoute({
  method: 'put',
  path: '/courses/{courseId}/lessons/{lessonId}/progress',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(setLessonProgressBodySchema, 'Lesson completion status'),
  },
  responses: {
    200: jsonContent(lessonProgressResponseSchema, 'Updated lesson progress'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const submitQuizAttemptRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/lessons/{lessonId}/quiz/attempts',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(submitQuizAttemptBodySchema, 'Selected option indices'),
  },
  responses: {
    201: jsonContent(
      quizAttemptSubmissionResponseSchema,
      'Graded quiz attempt with feedback',
    ),
    400: jsonContent(apiErrorSchema, 'Invalid answer count'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson or quiz not found'),
  },
})

const listQuizAttemptsRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/lessons/{lessonId}/quiz/attempts',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
  },
  responses: {
    200: jsonContent(
      listQuizAttemptsResponseSchema,
      'User quiz attempt history',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson or quiz not found'),
  },
})

const getLessonNoteRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/lessons/{lessonId}/note',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
  },
  responses: {
    200: jsonContent(lessonNoteResponseSchema, 'User personal lesson note'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const upsertLessonNoteRoute = createRoute({
  method: 'put',
  path: '/courses/{courseId}/lessons/{lessonId}/note',
  tags: ['Learning'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(upsertLessonNoteBodySchema, 'Personal markdown note'),
  },
  responses: {
    200: jsonContent(lessonNoteResponseSchema, 'Saved personal lesson note'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

export const learningRoutes = createOpenApiApp()
  .openapi(getLearningOverviewRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const learningRepo = createLearningRepository(c.env.DB)
    const overview = await learningRepo.getLearningOverviewData(authUser.id)
    const sorted = sortLearningOverviewCourses(
      overview.courses.map((item) => {
        const progress = computeCourseProgress({
          orderedLessons: item.orderedLessons,
          completedLessonIds: item.completedLessonIds,
          attemptedQuizLessonIds: item.attemptedQuizLessonIds,
        })
        return {
          id: item.course.id,
          title: item.course.title,
          description: item.course.description,
          coverColor: item.course.coverColor,
          programId: item.course.programId,
          programTitle: item.programTitle,
          programDescription: item.programDescription,
          position: item.course.position,
          myRole: item.myRole,
          completedCount: progress.completedCount,
          totalLessons: progress.totalLessons,
          lessonsDone: item.orderedLessons.map(({ id }) => item.completedLessonIds.has(id)),
          next: progress.next,
          lastActivityAt: item.lastActivityAt,
          updatedAt: item.course.updatedAt,
        }
      }),
    )

    return c.json(
      {
        courses: sorted.map(({ updatedAt: _updatedAt, lastActivityAt, ...rest }) => ({
          ...rest,
          lastActivityAt: lastActivityAt ? lastActivityAt.toISOString() : null,
        })),
        activity: recentActivity(overview.completions, overview.attempts, new Date()).map(
          ({ kind, at }) => ({ kind, at: at.toISOString() }),
        ),
        review: quizzesToReview(overview.attempts),
      },
      200,
    )
  })
  .openapi(getCourseProgressRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    const data = await learningRepo.getCourseProgressData(courseId, authUser.id)
    const quizScores = latestAttempts(data.attempts).map(({ lessonId, score, maxScore }) => ({
      lessonId,
      score,
      maxScore,
    }))
    return c.json({ courseId, ...computeCourseProgress(data), quizScores }, 200)
  })
  .openapi(setLessonProgressRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const { completed } = c.req.valid('json')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const progress = await learningRepo.setLessonProgress({
      userId: authUser.id,
      lessonId,
      completed,
      now: new Date(),
    })

    return c.json(
      {
        lessonId: progress.lessonId,
        completed: progress.completed,
        completedAt: progress.completedAt
          ? progress.completedAt.toISOString()
          : null,
        updatedAt: progress.updatedAt.toISOString(),
      },
      200,
    )
  })
  .openapi(submitQuizAttemptRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const { answers } = c.req.valid('json')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const quizData = await learningRepo.getQuizWithQuestions(lessonId)
    if (!quizData) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const graded = gradeQuizSubmission({
      questions: quizData.questions,
      answers,
    })

    const attempt = await learningRepo.recordQuizAttempt({
      userId: authUser.id,
      quizId: quizData.quiz.id,
      score: graded.score,
      maxScore: graded.maxScore,
      answers,
      results: buildStoredAttemptResults(quizData.questions, graded.results),
      now: new Date(),
    })

    return c.json(
      {
        attemptId: attempt.id,
        quizId: quizData.quiz.id,
        score: graded.score,
        maxScore: graded.maxScore,
        percentage: graded.percentage,
        results: graded.results,
        createdAt: attempt.createdAt.toISOString(),
      },
      201,
    )
  })
  .openapi(listQuizAttemptsRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const quizData = await learningRepo.getQuizWithQuestions(lessonId)
    if (!quizData) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const attempts = await learningRepo.listQuizAttempts(
      quizData.quiz.id,
      authUser.id,
    )

    return c.json(
      {
        attempts: attempts.map((a) => ({
          id: a.id,
          quizId: a.quizId,
          score: a.score,
          maxScore: a.maxScore,
          answers: JSON.parse(a.answersJson) as number[],
          results: a.resultsJson
            ? (JSON.parse(a.resultsJson) as StoredGradedQuestionResult[])
            : null,
          createdAt: a.createdAt.toISOString(),
        })),
      },
      200,
    )
  })
  .openapi(getLessonNoteRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const note = await learningRepo.getLessonNote(lessonId, authUser.id)
    return c.json(
      {
        lessonId,
        contentMarkdown: note?.contentMarkdown ?? '',
        updatedAt: note ? note.updatedAt.toISOString() : null,
      },
      200,
    )
  })
  .openapi(upsertLessonNoteRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const { contentMarkdown } = c.req.valid('json')
    const courseRepo = createCourseRepository(c.env.DB)
    const courseRole = await courseRepo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const learningRepo = createLearningRepository(c.env.DB)
    if (!(await learningRepo.lessonBelongsToCourse(courseId, lessonId))) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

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
      },
      200,
    )
  })
