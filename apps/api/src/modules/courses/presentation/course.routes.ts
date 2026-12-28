import { createRoute } from '@hono/zod-openapi'
import { canEditCourse, canInviteToCourse, DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { findAttribution } from '../../course-packages/infrastructure/package-metadata'
import {
  assertCanCreateCourse,
  assertCanDeleteCourse,
  assertCanEditCourse,
  assertCanReadCourse,
} from '../domain/course.policy'
import { createCourseRepository } from '../infrastructure/course.repository'
import {
  courseIdParamSchema,
  courseOutlineResponseSchema,
  courseSummarySchema,
  createCourseBodySchema,
  deletedResponseSchema,
  listCoursesQuerySchema,
  listCoursesResponseSchema,
  updateCourseBodySchema,
} from './course.schemas'

const createCourseRoute = createRoute({
  method: 'post',
  path: '/courses',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    body: jsonContent(createCourseBodySchema, 'Course details'),
  },
  responses: {
    201: jsonContent(courseSummarySchema, 'Created course'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Only creators and admins can create courses'),
  },
})

const listCoursesRoute = createRoute({
  method: 'get',
  path: '/courses',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    query: listCoursesQuerySchema,
  },
  responses: {
    200: jsonContent(listCoursesResponseSchema, 'Courses for authenticated user'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Super admin required for scope=all'),
  },
})

const getCourseRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
  },
  responses: {
    200: jsonContent(courseOutlineResponseSchema, 'Ordered course outline'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Course not found'),
  },
})

const updateCourseRoute = createRoute({
  method: 'patch',
  path: '/courses/{courseId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
    body: jsonContent(updateCourseBodySchema, 'Fields to update'),
  },
  responses: {
    200: jsonContent(courseSummarySchema, 'Updated course'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient course permissions'),
    404: jsonContent(apiErrorSchema, 'Course not found'),
  },
})

const deleteCourseRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
  },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Course deleted'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Only course owner or admin can delete'),
    404: jsonContent(apiErrorSchema, 'Course not found'),
  },
})

export const courseRoutes = createOpenApiApp()
  .openapi(createCourseRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }
    assertCanCreateCourse(authUser.instanceRole)

    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const course = await repo.createCourse({
      title: body.title,
      description: body.description,
      coverColor: body.coverColor,
      userId: authUser.id,
      now: new Date(),
    })
    if (body.brief) await repo.setBrief(course.id, body.brief, new Date())

    return c.json(
      {
        ...course,
        createdAt: course.createdAt.toISOString(),
        updatedAt: course.updatedAt.toISOString(),
      },
      201,
    )
  })
  .openapi(listCoursesRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { scope } = c.req.valid('query')
    const repo = createCourseRepository(c.env.DB)
    let courses: Awaited<ReturnType<typeof repo.listAllCoursesForAdmin>>
    if (scope === 'all') {
      if (authUser.instanceRole !== 'super_admin') {
        throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
      }
      courses = await repo.listAllCoursesForAdmin(authUser.id)
    } else {
      courses = await repo.listCoursesForUser(authUser.id)
    }
    return c.json(
      {
        courses: courses.map((course) => ({
          ...course,
          createdAt: course.createdAt.toISOString(),
          updatedAt: course.updatedAt.toISOString(),
        })),
      },
      200,
    )
  })
  .openapi(getCourseRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const membership = await repo.getCourseMembership(courseId, authUser.id)
    const courseRole = membership?.role ?? null
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const outline = await repo.getCourseOutline(courseId)
    if (!outline) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    const canEdit =
      authUser.instanceRole === 'super_admin' || (courseRole !== null && canEditCourse(courseRole))

    const canInvite =
      authUser.instanceRole === 'super_admin' ||
      (membership !== null &&
        canInviteToCourse({
          courseRole: membership.role,
          canInviteFlag: membership.canInvite,
        }))

    return c.json(
      {
        course: {
          ...outline.course,
          createdAt: outline.course.createdAt.toISOString(),
          updatedAt: outline.course.updatedAt.toISOString(),
        },
        myRole: courseRole,
        canInvite,
        viaProgram: membership?.viaProgram ?? false,
        attribution: await findAttribution(c.env.DB, 'course', courseId),
        ...(canEdit ? { brief: await repo.getBrief(courseId) } : {}),
        modules: outline.modules.map((mod) => ({
          id: mod.id,
          courseId: mod.courseId,
          title: mod.title,
          position: mod.position,
          lessons: mod.lessons.map((lesson) => ({
            id: lesson.id,
            moduleId: lesson.moduleId,
            title: lesson.title,
            position: lesson.position,
            ...(canEdit ? { objective: lesson.objective, hasContent: lesson.hasContent } : {}),
            quiz: lesson.quiz,
          })),
        })),
      },
      200,
    )
  })
  .openapi(updateCourseRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const { brief, ...patch } = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanEditCourse({ actorRole: authUser.instanceRole, courseRole })

    const updated = await repo.updateCourse(courseId, patch, new Date())
    if (!updated) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    if (brief !== undefined) await repo.setBrief(courseId, brief, new Date())

    return c.json(
      {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
      200,
    )
  })
  .openapi(deleteCourseRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanDeleteCourse({ actorRole: authUser.instanceRole, courseRole })

    const deleted = await repo.deleteCourse(courseId)
    if (!deleted) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }

    return c.json({ deleted: true as const }, 200)
  })
