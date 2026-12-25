import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import {
  apiErrorSchema,
  createOpenApiApp,
  jsonContent,
} from '../../../shared/openapi'
import { createAuth } from '../../auth/infrastructure/better-auth.factory'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanManageProgram, canManageProgram } from '../../programs/domain/program.policy'
import { createProgramRepository } from '../../programs/infrastructure/program.repository'
import {
  assertCanManageCourseInvites,
  assertCanRevokeInvite,
  assertInviteNotRevokedOrExpired,
  assertInviteUsable,
  generateInviteToken,
  hashInviteToken,
  resolveCreateInvitePolicy,
  type InviteRecord,
} from '../domain/invite.policy'
import { createInviteRepository } from '../infrastructure/invite.repository'
import {
  acceptInviteBodySchema,
  acceptInviteResponseSchema,
  createInviteBodySchema,
  createInviteResponseSchema,
  inviteIdParamSchema,
  invitePreviewResponseSchema,
  inviteSummarySchema,
  inviteTokenParamSchema,
  listInvitesQuerySchema,
  listInvitesResponseSchema,
} from './invite.schemas'

function serializeInvite(invite: InviteRecord) {
  return {
    id: invite.id,
    courseId: invite.courseId,
    programId: invite.programId,
    instanceRole: invite.instanceRole,
    courseRole: invite.courseRole,
    canInvite: invite.canInvite,
    createdByUserId: invite.createdByUserId,
    maxUses: invite.maxUses,
    usesCount: invite.usesCount,
    expiresAt: invite.expiresAt.toISOString(),
    revokedAt: invite.revokedAt ? invite.revokedAt.toISOString() : null,
    createdAt: invite.createdAt.toISOString(),
  }
}

const createInviteRoute = createRoute({
  method: 'post',
  path: '/invites',
  tags: ['Invites'],
  middleware: [requireAuth] as const,
  request: {
    body: jsonContent(createInviteBodySchema, 'Invite creation parameters'),
  },
  responses: {
    201: jsonContent(
      createInviteResponseSchema,
      'Created invite and one-time raw token',
    ),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient permissions'),
    404: jsonContent(apiErrorSchema, 'Target course or program not found'),
  },
})

const listInvitesRoute = createRoute({
  method: 'get',
  path: '/invites',
  tags: ['Invites'],
  middleware: [requireAuth] as const,
  request: {
    query: listInvitesQuerySchema,
  },
  responses: {
    200: jsonContent(listInvitesResponseSchema, 'List of invites'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient permissions'),
  },
})

const revokeInviteRoute = createRoute({
  method: 'delete',
  path: '/invites/{id}',
  tags: ['Invites'],
  middleware: [requireAuth] as const,
  request: {
    params: inviteIdParamSchema,
  },
  responses: {
    200: jsonContent(inviteSummarySchema, 'Revoked invite summary'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Insufficient permissions'),
    404: jsonContent(apiErrorSchema, 'Invite not found'),
  },
})

const previewInviteRoute = createRoute({
  method: 'get',
  path: '/invites/{token}',
  tags: ['Invites'],
  request: {
    params: inviteTokenParamSchema,
  },
  responses: {
    200: jsonContent(invitePreviewResponseSchema, 'Public invite preview'),
    404: jsonContent(apiErrorSchema, 'Invite not found'),
    410: jsonContent(apiErrorSchema, 'Invite expired, revoked, or exhausted'),
  },
})

const acceptInviteRoute = createRoute({
  method: 'post',
  path: '/invites/{token}/accept',
  tags: ['Invites'],
  request: {
    params: inviteTokenParamSchema,
    body: {
      required: false,
      ...jsonContent(
        acceptInviteBodySchema,
        'Optional registration details when accepting as a new user',
      ),
    },
  },
  responses: {
    200: jsonContent(
      acceptInviteResponseSchema,
      'Existing authenticated user accepted invite',
    ),
    201: jsonContent(
      acceptInviteResponseSchema,
      'New user registered and accepted invite',
    ),
    400: jsonContent(apiErrorSchema, 'Validation error'),
    404: jsonContent(apiErrorSchema, 'Invite not found'),
    409: jsonContent(apiErrorSchema, 'Instance invite requires a new account'),
    410: jsonContent(apiErrorSchema, 'Invite expired, revoked, or exhausted'),
  },
})

export const inviteRoutes = createOpenApiApp()
  .openapi(createInviteRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const body = c.req.valid('json')
    const courseId = body.courseId ?? null
    const programId = body.programId ?? null
    const repo = createInviteRepository(c.env.DB)

    if (courseId !== null && !(await repo.courseExists(courseId))) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }

    const membership =
      courseId !== null
        ? await repo.getCourseMembership(courseId, authUser.id)
        : null

    let resolved: ReturnType<typeof resolveCreateInvitePolicy>
    if (programId !== null) {
      const program = await createProgramRepository(c.env.DB).findById(programId)
      assertCanManageProgram(authUser, program)
      resolved = { instanceRole: 'learner', courseRole: 'student', canInvite: false }
    } else {
      resolved = resolveCreateInvitePolicy({
        actorRole: authUser.instanceRole,
        courseId,
        membership,
        requestedInstanceRole: body.instanceRole,
        requestedCourseRole: body.courseRole,
        requestedCanInvite: body.canInvite,
      })
    }

    const now = new Date()
    const token = generateInviteToken()
    const tokenHash = await hashInviteToken(token)

    const invite = await repo.create({
      id: crypto.randomUUID(),
      tokenHash,
      courseId,
      programId,
      instanceRole: resolved.instanceRole,
      courseRole: resolved.courseRole,
      canInvite: resolved.canInvite,
      createdByUserId: authUser.id,
      maxUses: body.maxUses,
      usesCount: 0,
      expiresAt: new Date(now.getTime() + body.expiresInHours * 3600 * 1000),
      revokedAt: null,
      createdAt: now,
    })

    return c.json({ invite: serializeInvite(invite), token }, 201)
  })
  .openapi(listInvitesRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { courseId, programId } = c.req.valid('query')
    const repo = createInviteRepository(c.env.DB)

    if (courseId) {
      const membership = await repo.getCourseMembership(courseId, authUser.id)
      assertCanManageCourseInvites({
        actorRole: authUser.instanceRole,
        membership,
      })
    } else if (programId) {
      const program = await createProgramRepository(c.env.DB).findById(programId)
      assertCanManageProgram(authUser, program)
    } else if (authUser.instanceRole !== 'super_admin') {
      throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
    }

    const invites = await repo.list({ courseId, programId })
    return c.json({ invites: invites.map(serializeInvite) }, 200)
  })
  .openapi(revokeInviteRoute, async (c) => {
    const authUser = c.get('authUser')
    if (!authUser || !c.env.DB) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    const { id } = c.req.valid('param')
    const repo = createInviteRepository(c.env.DB)
    const invite = await repo.findById(id)

    if (!invite) {
      throw new DomainError(ERROR_CODES.INVITE_NOT_FOUND, 404)
    }

    const membership =
      invite.courseId !== null
        ? await repo.getCourseMembership(invite.courseId, authUser.id)
        : null

    const program =
      invite.programId !== null
        ? await createProgramRepository(c.env.DB).findById(invite.programId)
        : null

    assertCanRevokeInvite({
      actorId: authUser.id,
      actorRole: authUser.instanceRole,
      invite,
      membership,
      managesProgram: program !== null && canManageProgram(authUser, program),
    })

    const revoked = await repo.revoke(id, new Date())
    if (!revoked) {
      throw new DomainError(ERROR_CODES.INVITE_NOT_FOUND, 404)
    }

    return c.json(serializeInvite(revoked), 200)
  })
  .openapi(previewInviteRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }

    const { token } = c.req.valid('param')
    const repo = createInviteRepository(c.env.DB)
    const tokenHash = await hashInviteToken(token)
    const invite = await repo.findByTokenHash(tokenHash)

    assertInviteUsable(invite, new Date())

    return c.json(
      {
        valid: true as const,
        type: invite.courseId
          ? ('course' as const)
          : invite.programId
            ? ('program' as const)
            : ('instance' as const),
        instanceRole: invite.instanceRole,
        courseId: invite.courseId,
        courseTitle: invite.courseTitle,
        programId: invite.programId,
        programTitle: invite.programTitle,
        courseRole: invite.courseRole,
        expiresAt: invite.expiresAt.toISOString(),
      },
      200,
    )
  })
  .openapi(acceptInviteRoute, async (c) => {
    if (!c.env.DB) {
      throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
    }

    const { token } = c.req.valid('param')
    const repo = createInviteRepository(c.env.DB)
    const programRepo = createProgramRepository(c.env.DB)
    const tokenHash = await hashInviteToken(token)
    const invite = await repo.findByTokenHash(tokenHash)
    const now = new Date()

    assertInviteNotRevokedOrExpired(invite, now)

    const isMember = async (userId: string) => {
      if (invite.courseId) {
        return Boolean(await repo.getCourseMembership(invite.courseId, userId))
      }
      if (!invite.programId) return false
      // Its creator already manages the program and must not spend a use.
      const program = await programRepo.findById(invite.programId)
      return (
        program?.createdByUserId === userId ||
        programRepo.isMember(invite.programId, userId)
      )
    }

    const enroll = async (userId: string) => {
      if (invite.courseId) {
        await repo.enrollMember({
          courseId: invite.courseId,
          userId,
          role: invite.courseRole ?? 'student',
          canInvite: invite.canInvite,
          now,
        })
      } else if (invite.programId) {
        await programRepo.addMember(invite.programId, userId, now)
      }
    }

    const sessionAuth = createAuth(c.env)
    const session = await sessionAuth.api.getSession({
      headers: c.req.raw.headers,
    })

    if (session?.user) {
      if (!invite.courseId && !invite.programId) {
        throw new DomainError(ERROR_CODES.INVITE_REQUIRES_NEW_ACCOUNT, 409)
      }

      if (await isMember(session.user.id)) {
        return c.json(
          {
            joined: true as const,
            userId: session.user.id,
            courseId: invite.courseId,
            programId: invite.programId,
          },
          200,
        )
      }

      const reserved = await repo.reserveUse(invite.id, now)
      if (!reserved) {
        throw new DomainError(ERROR_CODES.INVITE_MAX_USES_REACHED, 410, {
          maxUses: invite.maxUses,
        })
      }

      try {
        await enroll(session.user.id)
      } catch (error) {
        await repo.releaseUse(invite.id)
        throw error
      }

      return c.json(
        {
          joined: true as const,
          userId: session.user.id,
          courseId: invite.courseId,
          programId: invite.programId,
        },
        200,
      )
    }

    const body = c.req.valid('json')
    if (!body?.name || !body.email || !body.password) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }

    const reserved = await repo.reserveUse(invite.id, now)
    if (!reserved) {
      throw new DomainError(ERROR_CODES.INVITE_MAX_USES_REACHED, 410, {
        maxUses: invite.maxUses,
      })
    }

    let userId: string | undefined
    let setCookie: string | null = null
    try {
      const invitedRole =
        invite.courseId || invite.programId ? 'learner' : invite.instanceRole
      const inviteAuth = createAuth(c.env, { invitedRole })
      const signUpRes = await inviteAuth.api.signUpEmail({
        body: {
          name: body.name,
          email: body.email,
          password: body.password,
        },
        asResponse: true,
      })

      if (!signUpRes.ok) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
      }

      const created = (await signUpRes.json()) as { user?: { id?: string } }
      userId = created.user?.id
      if (!userId) {
        throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
      }

      await enroll(userId)

      setCookie = signUpRes.headers.get('set-cookie')
    } catch (error) {
      await repo.releaseUse(invite.id)
      throw error
    }

    if (setCookie) {
      c.header('Set-Cookie', setCookie)
    }

    return c.json(
      {
        joined: true as const,
        userId,
        courseId: invite.courseId,
        programId: invite.programId,
      },
      201,
    )
  })
