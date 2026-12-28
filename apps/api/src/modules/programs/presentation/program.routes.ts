import { createRoute } from '@hono/zod-openapi'
import type { D1Binding } from '@learnia/db'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { findAttribution } from '../../course-packages/infrastructure/package-metadata'
import { assertCanCreateCourse, canExportCourse } from '../../courses/domain/course.policy'
import { deletedResponseSchema } from '../../courses/presentation/course.schemas'
import { setProgramCourses } from '../application/set-program-courses'
import {
  assertCanManageProgram,
  assertCanRemoveProgramMember,
  canManageProgram,
  type ProgramActor,
} from '../domain/program.policy'
import {
  createProgramRepository,
  type ProgramRepository,
} from '../infrastructure/program.repository'
import {
  createProgramBodySchema,
  listProgramMembersResponseSchema,
  listProgramsQuerySchema,
  listProgramsResponseSchema,
  programDetailSchema,
  programIdParamSchema,
  programMemberParamSchema,
  programSummarySchema,
  setProgramCoursesBodySchema,
  updateProgramBodySchema,
} from './program.schemas'

type ProgramRow = NonNullable<Awaited<ReturnType<ProgramRepository['findById']>>>

function serializeProgram(program: ProgramRow, actor: ProgramActor) {
  return {
    id: program.id,
    title: program.title,
    description: program.description,
    canManage: canManageProgram(actor, program),
    createdAt: program.createdAt.toISOString(),
    updatedAt: program.updatedAt.toISOString(),
  }
}

async function loadProgramDetail(
  db: D1Binding,
  repo: ProgramRepository,
  actor: ProgramActor,
  programId: string,
) {
  const program = await repo.findById(programId)
  if (!program) {
    throw new DomainError(ERROR_CODES.PROGRAM_NOT_FOUND, 404)
  }
  const courses = canManageProgram(actor, program)
    ? await repo.listCourses(programId)
    : await repo.listAccessibleCourses(programId, actor.id)
  if (
    courses.length === 0 &&
    !canManageProgram(actor, program) &&
    !(await repo.isMember(programId, actor.id))
  ) {
    throw new DomainError(ERROR_CODES.PROGRAM_FORBIDDEN, 403)
  }
  const roles = canManageProgram(actor, program)
    ? await repo.findCoursesWithDirectRole(
        courses.map((course) => course.id),
        actor.id,
      )
    : null
  const canExport =
    roles?.every(({ role }) =>
      canExportCourse({ actorRole: actor.instanceRole, directCourseRole: role }),
    ) ?? false
  return {
    ...serializeProgram(program, actor),
    canExport,
    drafts: canExport ? await repo.countReadyDrafts(programId) : 0,
    attribution: await findAttribution(db, 'program', programId),
    courses,
  }
}

const authErrors = {
  401: jsonContent(apiErrorSchema, 'Authentication required'),
  403: jsonContent(apiErrorSchema, 'Insufficient permissions'),
}
const errors = {
  ...authErrors,
  404: jsonContent(apiErrorSchema, 'Program, course, or member not found'),
}

const createProgramRoute = createRoute({
  method: 'post',
  path: '/programs',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { body: jsonContent(createProgramBodySchema, 'Program details') },
  responses: {
    201: jsonContent(programSummarySchema, 'Created program'),
    ...authErrors,
  },
})

const listProgramsRoute = createRoute({
  method: 'get',
  path: '/programs',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { query: listProgramsQuerySchema },
  responses: {
    200: jsonContent(listProgramsResponseSchema, 'Programs visible to the caller'),
    ...authErrors,
  },
})

const getProgramRoute = createRoute({
  method: 'get',
  path: '/programs/{programId}',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { params: programIdParamSchema },
  responses: {
    200: jsonContent(programDetailSchema, 'Program with the ordered courses the caller can see'),
    ...errors,
  },
})

const updateProgramRoute = createRoute({
  method: 'patch',
  path: '/programs/{programId}',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: {
    params: programIdParamSchema,
    body: jsonContent(updateProgramBodySchema, 'Fields to update'),
  },
  responses: { 200: jsonContent(programSummarySchema, 'Updated program'), ...errors },
})

const deleteProgramRoute = createRoute({
  method: 'delete',
  path: '/programs/{programId}',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { params: programIdParamSchema },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Program deleted; its courses become standalone'),
    ...errors,
  },
})

const setProgramCoursesRoute = createRoute({
  method: 'put',
  path: '/programs/{programId}/courses',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: {
    params: programIdParamSchema,
    body: jsonContent(
      setProgramCoursesBodySchema,
      'Complete ordered course list; omitted courses become standalone',
    ),
  },
  responses: { 200: jsonContent(programDetailSchema, 'Updated program'), ...errors },
})

const listProgramMembersRoute = createRoute({
  method: 'get',
  path: '/programs/{programId}/members',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { params: programIdParamSchema },
  responses: { 200: jsonContent(listProgramMembersResponseSchema, 'Program members'), ...errors },
})

const deleteProgramMemberRoute = createRoute({
  method: 'delete',
  path: '/programs/{programId}/members/{userId}',
  tags: ['Programs'],
  middleware: [requireAuth] as const,
  request: { params: programMemberParamSchema },
  responses: {
    200: jsonContent(deletedResponseSchema, 'Member removed; direct course memberships remain'),
    ...errors,
  },
})

export const programRoutes = createOpenApiApp()
  .openapi(createProgramRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    assertCanCreateCourse(actor.instanceRole)

    const program = await createProgramRepository(c.env.DB).create({
      ...c.req.valid('json'),
      userId: actor.id,
      now: new Date(),
    })
    return c.json(serializeProgram(program, actor), 201)
  })
  .openapi(listProgramsRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const all = c.req.valid('query').scope === 'all'
    if (all && actor.instanceRole !== 'super_admin') {
      throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
    }
    const repo = createProgramRepository(c.env.DB)
    const programs = all ? await repo.listAll() : await repo.listForUser(actor.id)
    return c.json({ programs: programs.map((p) => serializeProgram(p, actor)) }, 200)
  })
  .openapi(getProgramRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    return c.json(await loadProgramDetail(c.env.DB, repo, actor, programId), 200)
  })
  .openapi(updateProgramRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    assertCanManageProgram(actor, await repo.findById(programId))
    const updated = await repo.update(programId, c.req.valid('json'), new Date())
    if (!updated) throw new DomainError(ERROR_CODES.PROGRAM_NOT_FOUND, 404)
    return c.json(serializeProgram(updated, actor), 200)
  })
  .openapi(deleteProgramRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    assertCanManageProgram(actor, await repo.findById(programId))
    await repo.delete(programId)
    return c.json({ deleted: true as const }, 200)
  })
  .openapi(setProgramCoursesRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    await setProgramCourses(repo, actor, programId, c.req.valid('json').courseIds)
    return c.json(await loadProgramDetail(c.env.DB, repo, actor, programId), 200)
  })
  .openapi(listProgramMembersRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    assertCanManageProgram(actor, await repo.findById(programId))
    const members = await repo.listMembers(programId)
    return c.json(
      { members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })) },
      200,
    )
  })
  .openapi(deleteProgramMemberRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)

    const { programId, userId } = c.req.valid('param')
    const repo = createProgramRepository(c.env.DB)
    const program = await repo.findById(programId)
    if (!program) throw new DomainError(ERROR_CODES.PROGRAM_NOT_FOUND, 404)
    assertCanRemoveProgramMember(actor, program, userId)
    if (!(await repo.removeMember(programId, userId))) {
      throw new DomainError(ERROR_CODES.USER_NOT_FOUND, 404)
    }
    return c.json({ deleted: true as const }, 200)
  })
