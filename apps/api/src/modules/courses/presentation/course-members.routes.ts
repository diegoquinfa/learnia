import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import {
  apiErrorSchema,
  createOpenApiApp,
  jsonContent,
} from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import {
  assertCanManageCourseMembers,
  assertCanReadCourse,
  assertCanRemoveCourseMember,
  assertTargetMemberMutable,
  canViewMemberEmails,
} from '../domain/course.policy'
import { createCourseRepository } from '../infrastructure/course.repository'
import {
  courseIdParamSchema,
  courseMemberItemSchema,
  courseMemberParamSchema,
  deletedResponseSchema,
  listCourseMembersResponseSchema,
  updateCourseMemberBodySchema,
} from './course.schemas'

const listCourseMembersRoute = createRoute({
  method: 'get',
  path: '/courses/{courseId}/members',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseIdParamSchema,
  },
  responses: {
    200: jsonContent(listCourseMembersResponseSchema, 'Course members'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
    404: jsonContent(apiErrorSchema, 'Course not found'),
  },
})

const updateCourseMemberRoute = createRoute({
  method: 'patch',
  path: '/courses/{courseId}/members/{userId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseMemberParamSchema,
    body: jsonContent(updateCourseMemberBodySchema, 'Updated member role or invite flag'),
  },
  responses: {
    200: jsonContent(courseMemberItemSchema, 'Updated course member'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient permissions or owner row protected'),
    404: jsonContent(apiErrorSchema, 'Member not found'),
  },
})

const deleteCourseMemberRoute = createRoute({
  method: 'delete',
  path: '/courses/{courseId}/members/{userId}',
  tags: ['Courses'],
  middleware: [requireAuth] as const,
  request: {
    params: courseMemberParamSchema,
  },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Member removed'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient permissions or owner row protected'),
    404: jsonContent(apiErrorSchema, 'Member not found'),
  },
})

export const courseMembersRoutes = createOpenApiApp()
  .openapi(listCourseMembersRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanReadCourse({ actorRole: authUser.instanceRole, courseRole })

    const course = await repo.findCourseById(courseId)
    if (!course) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }

    const showEmail = canViewMemberEmails({
      actorRole: authUser.instanceRole,
      courseRole,
    })
    const members = await repo.listCourseMembers(courseId)

    return c.json(
      {
        members: members.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: showEmail ? m.email : null,
          role: m.role,
          canInvite: m.canInvite,
          viaProgram: m.viaProgram,
          joinedAt: m.joinedAt.toISOString(),
        })),
      },
      200,
    )
  })
  .openapi(updateCourseMemberRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, userId } = c.req.valid('param')
    const body = c.req.valid('json')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanManageCourseMembers({ actorRole: authUser.instanceRole, courseRole })

    const target = await repo.findCourseMember(courseId, userId)
    if (!target) {
      throw new DomainError(ERROR_CODES.MEMBER_NOT_FOUND, 404)
    }
    assertTargetMemberMutable(target.role)

    const updated = await repo.updateCourseMember(courseId, userId, body)
    if (!updated) {
      throw new DomainError(ERROR_CODES.MEMBER_NOT_FOUND, 404)
    }

    return c.json(
      {
        userId: updated.userId,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        canInvite: updated.canInvite,
        viaProgram: false,
        joinedAt: updated.joinedAt.toISOString(),
      },
      200,
    )
  })
  .openapi(deleteCourseMemberRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, userId } = c.req.valid('param')
    const repo = createCourseRepository(c.env.DB)
    const courseRole = await repo.getCourseRole(courseId, authUser.id)
    assertCanRemoveCourseMember({
      actorRole: authUser.instanceRole,
      actorUserId: authUser.id,
      courseRole,
      targetUserId: userId,
    })

    const target = await repo.findCourseMember(courseId, userId)
    if (!target) {
      throw new DomainError(ERROR_CODES.MEMBER_NOT_FOUND, 404)
    }
    assertTargetMemberMutable(target.role)

    const deleted = await repo.removeCourseMember(courseId, userId)
    if (!deleted) {
      throw new DomainError(ERROR_CODES.MEMBER_NOT_FOUND, 404)
    }

    return c.json({ deleted: true as const }, 200)
  })
