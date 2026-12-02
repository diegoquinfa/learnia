import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { canEditCourse, DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import {
  assertCanEditCourse,
  assertCanReadCourse,
} from '../domain/course.policy'
import { createCourseRepository } from '../infrastructure/course.repository'
import {
  courseIdParamSchema,
  createLessonBodySchema,
  createModuleBodySchema,
  deletedResponseSchema,
  lessonDetailResponseSchema,
  lessonIdParamSchema,
  moduleIdParamSchema,
  moduleResponseSchema,
  quizDetailSchema,
  updateLessonBodySchema,
  updateModuleBodySchema,
  upsertQuizBodySchema,
} from './course.schemas'

const createModuleRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/modules',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
    body: jsonContent(createModuleBodySchema, 'Module details'),
  },
  responses: {
    201: jsonContent(moduleResponseSchema, 'Created module'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Course not found'),
  },
})

const updateModuleRoute = createRoute({
  method: 'patch',
  path: '/courses/{courseId}/modules/{moduleId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: moduleIdParamSchema,
    body: jsonContent(updateModuleBodySchema, 'Module updates'),
  },
  responses: {
    200: jsonContent(moduleResponseSchema, 'Updated module'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Module not found'),
  },
})

const deleteModuleRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}/modules/{moduleId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: moduleIdParamSchema,
  },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Module deleted'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Module not found'),
  },
})

const createLessonRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/modules/{moduleId}/lessons',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: moduleIdParamSchema,
    body: jsonContent(createLessonBodySchema, 'Lesson details'),
  },
  responses: {
    201: jsonContent(lessonDetailResponseSchema, 'Created lesson'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Module not found'),
  },
})

const getLessonRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/lessons/{lessonId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
  },
  responses: {
    200: jsonContent(lessonDetailResponseSchema, 'Lesson content and quiz'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const updateLessonRoute = createRoute({
  method: 'patch',
  path: '/courses/{courseId}/lessons/{lessonId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(updateLessonBodySchema, 'Lesson updates'),
  },
  responses: {
    200: jsonContent(lessonDetailResponseSchema, 'Updated lesson'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const deleteLessonRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}/lessons/{lessonId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
  },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Lesson deleted'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

const upsertQuizRoute = createRoute({
  method: 'put',
  path: '/courses/{courseId}/lessons/{lessonId}/quiz',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: lessonIdParamSchema,
    body: jsonContent(upsertQuizBodySchema, 'Quiz and ordered questions'),
  },
  responses: {
    200: jsonContent(quizDetailSchema, 'Saved lesson quiz'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Lesson not found'),
  },
})

export const courseContentRoutes = new OpenAPIHono<AppEnv>()
  .openapi(createModuleRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    if (!(await repo.findCourseById(courseId))) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }

    const mod = await repo.createModule({
      courseId,
      title: body.title,
      position: body.position,
      now: new Date(),
    })
    return c.json({ ...mod, createdAt: mod.createdAt.toISOString() }, 201)
  })
  .openapi(updateModuleRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, moduleId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const updated = await repo.updateModule(courseId, moduleId, body)
    if (!updated) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    return c.json(
      { ...updated, createdAt: updated.createdAt.toISOString() },
      200,
    )
  })
  .openapi(deleteModuleRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, moduleId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const deleted = await repo.deleteModule(courseId, moduleId)
    if (!deleted) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    return c.json({ deleted: true as const }, 200)
  })
  .openapi(createLessonRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, moduleId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    if (!(await repo.moduleBelongsToCourse(courseId, moduleId))) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }

    const lesson = await repo.createLesson({
      moduleId,
      title: body.title,
      contentMarkdown: body.contentMarkdown,
      position: body.position,
      now: new Date(),
    })
    return c.json(
      {
        ...lesson,
        createdAt: lesson.createdAt.toISOString(),
        updatedAt: lesson.updatedAt.toISOString(),
        quiz: null,
      },
      201,
    )
  })
  .openapi(getLessonRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const detail = await repo.getLessonDetail(courseId, lessonId)
    if (!detail) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const canSeeAnswers =
      authUser.instanceRole === 'super_admin' ||
      (courseRole !== null && canEditCourse(courseRole))

    return c.json(
      {
        ...detail.lesson,
        createdAt: detail.lesson.createdAt.toISOString(),
        updatedAt: detail.lesson.updatedAt.toISOString(),
        quiz: detail.quiz
          ? {
              id: detail.quiz.id,
              lessonId: detail.quiz.lessonId,
              title: detail.quiz.title,
              questions: detail.quiz.questions.map((q) => ({
                id: q.id,
                prompt: q.prompt,
                options: q.options,
                position: q.position,
                ...(canSeeAnswers
                  ? { correctIndex: q.correctIndex, explanation: q.explanation }
                  : {}),
              })),
            }
          : null,
      },
      200,
    )
  })
  .openapi(updateLessonRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const updated = await repo.updateLesson(courseId, lessonId, body, new Date())
    if (!updated) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }

    const detail = await repo.getLessonDetail(courseId, lessonId)
    return c.json(
      {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        quiz: detail?.quiz ?? null,
      },
      200,
    )
  })
  .openapi(deleteLessonRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const deleted = await repo.deleteLesson(courseId, lessonId)
    if (!deleted) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    return c.json({ deleted: true as const }, 200)
  })
  .openapi(upsertQuizRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, lessonId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const quiz = await repo.upsertLessonQuiz({
      courseId,
      lessonId,
      title: body.title,
      questions: body.questions,
      now: new Date(),
    })
    if (!quiz) {
      throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
    }
    return c.json(quiz, 200)
  })
