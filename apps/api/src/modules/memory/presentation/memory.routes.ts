import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES, type MemoryRecord } from '@learnia/domain'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import type { AuthUser } from '../../auth/domain/auth.policy'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { createMemoryService } from '../application/memory.service'
import {
  clearedCourseMemoriesResponseSchema,
  createMemoryBodySchema,
  deletedMemoryResponseSchema,
  editMemoryBodySchema,
  listMemoriesQuerySchema,
  listMemoriesResponseSchema,
  memoryCourseIdParamSchema,
  memoryIdParamSchema,
  memoryRecordResponseSchema,
  memorySettingsResponseSchema,
  undoMemoryBodySchema,
  undoMemoryResponseSchema,
  updateMemorySettingsBodySchema,
} from './memory.schemas'

function serialize(r: MemoryRecord) {
  return {
    id: r.id,
    userId: r.userId,
    scope: r.scope,
    courseId: r.courseId,
    lessonId: r.lessonId,
    kind: r.kind,
    topicKey: r.topicKey,
    content: r.content,
    captureMode: r.captureMode,
    status: r.status,
    sourceEventId: r.sourceEventId,
    revision: r.revision,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }
}

function actor(authUser: AuthUser | null): AuthUser {
  if (!authUser) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  return authUser
}

const settingsRoute = createRoute({
  method: 'get',
  path: '/memory/settings',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  responses: {
    200: jsonContent(memorySettingsResponseSchema, 'Memory settings'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})
const patchSettingsRoute = createRoute({
  method: 'patch',
  path: '/memory/settings',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: { body: jsonContent(updateMemorySettingsBodySchema, 'Memory settings patch') },
  responses: {
    200: jsonContent(memorySettingsResponseSchema, 'Updated memory settings'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
  },
})
const listRoute = createRoute({
  method: 'get',
  path: '/memory',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: { query: listMemoriesQuerySchema },
  responses: {
    200: jsonContent(listMemoriesResponseSchema, 'Owned active memories'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access denied'),
  },
})
const createRouteDef = createRoute({
  method: 'post',
  path: '/memory',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: { body: jsonContent(createMemoryBodySchema, 'Memory candidate') },
  responses: {
    200: jsonContent(memoryRecordResponseSchema, 'Unchanged existing memory (deduplicated)'),
    201: jsonContent(memoryRecordResponseSchema, 'Saved memory'),
    400: jsonContent(apiErrorSchema, 'Rejected or invalid memory'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(
      apiErrorSchema,
      'Memory or automatic capture disabled, or course access denied',
    ),
    404: jsonContent(apiErrorSchema, 'Lesson not found in the course'),
    409: jsonContent(apiErrorSchema, 'Revision conflict or competing active preference'),
  },
})
const editRoute = createRoute({
  method: 'patch',
  path: '/memory/{id}',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: {
    params: memoryIdParamSchema,
    body: jsonContent(editMemoryBodySchema, 'Memory edit'),
  },
  responses: {
    200: jsonContent(memoryRecordResponseSchema, 'Updated memory'),
    400: jsonContent(apiErrorSchema, 'Rejected or invalid memory'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    404: jsonContent(apiErrorSchema, 'Memory not found'),
    409: jsonContent(apiErrorSchema, 'Revision conflict'),
  },
})
const undoRoute = createRoute({
  method: 'post',
  path: '/memory/{id}/undo',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: {
    params: memoryIdParamSchema,
    body: jsonContent(undoMemoryBodySchema, 'Expected revision'),
  },
  responses: {
    200: jsonContent(undoMemoryResponseSchema, 'Undone memory change'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    404: jsonContent(apiErrorSchema, 'Memory not found'),
    409: jsonContent(apiErrorSchema, 'Revision conflict'),
  },
})
const deleteRoute = createRoute({
  method: 'delete',
  path: '/memory/{id}',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: { params: memoryIdParamSchema },
  responses: {
    200: jsonContent(deletedMemoryResponseSchema, 'Forgotten memory'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    404: jsonContent(apiErrorSchema, 'Memory not found'),
  },
})
const clearCourseRoute = createRoute({
  method: 'delete',
  path: '/memory/courses/{courseId}',
  tags: ['Memory'],
  middleware: [requireAuth] as const,
  request: { params: memoryCourseIdParamSchema },
  responses: {
    200: jsonContent(clearedCourseMemoriesResponseSchema, 'Cleared course memories'),
    401: jsonContent(apiErrorSchema, 'Authentication required'),
    403: jsonContent(apiErrorSchema, 'Course access required'),
  },
})

export const memoryRoutes = createOpenApiApp()
  .openapi(settingsRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const s = await createMemoryService(c.env.DB).getSettings(authUser)
    return c.json(
      {
        memoryEnabled: s.memoryEnabled,
        automaticCaptureEnabled: s.automaticCaptureEnabled,
        recallEnabled: s.recallEnabled,
      },
      200,
    )
  })
  .openapi(patchSettingsRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const s = await createMemoryService(c.env.DB).updateSettings(authUser, c.req.valid('json'))
    return c.json(
      {
        memoryEnabled: s.memoryEnabled,
        automaticCaptureEnabled: s.automaticCaptureEnabled,
        recallEnabled: s.recallEnabled,
      },
      200,
    )
  })
  .openapi(listRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const q = c.req.valid('query')
    const items = await createMemoryService(c.env.DB).list(authUser, q)
    return c.json({ memories: items.map(serialize) }, 200)
  })
  .openapi(createRouteDef, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const body = c.req.valid('json')
    const { record, created } = await createMemoryService(c.env.DB).remember(authUser, {
      scope: body.scope,
      courseId: body.courseId ?? null,
      lessonId: body.lessonId ?? null,
      kind: body.kind,
      topicKey: body.topicKey,
      content: body.content,
      captureMode: body.captureMode,
      sourceEventId: body.sourceEventId ?? null,
      expectedRevision: body.expectedRevision,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
    })
    return c.json(serialize(record), created ? 201 : 200)
  })
  .openapi(editRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { id } = c.req.valid('param')
    const record = await createMemoryService(c.env.DB).edit(authUser, id, c.req.valid('json'))
    return c.json(serialize(record), 200)
  })
  .openapi(undoRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { id } = c.req.valid('param')
    const result = await createMemoryService(c.env.DB).undo(
      authUser,
      id,
      c.req.valid('json').expectedRevision,
    )
    return c.json(
      { undone: true as const, record: result.record ? serialize(result.record) : null },
      200,
    )
  })
  .openapi(deleteRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { id } = c.req.valid('param')
    await createMemoryService(c.env.DB).forget(authUser, id)
    return c.json({ deleted: true as const }, 200)
  })
  .openapi(clearCourseRoute, async (c) => {
    const authUser = actor(c.get('authUser'))
    if (!c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const { courseId } = c.req.valid('param')
    const cleared = await createMemoryService(c.env.DB).clearCourse(authUser, courseId)
    return c.json({ deleted: true as const, cleared }, 200)
  })
