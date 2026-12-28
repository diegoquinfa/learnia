import { createRoute } from '@hono/zod-openapi'
import { DomainError, ERROR_CODES, PACKAGE_LIMITS } from '@learnia/domain'
import type { Context, TypedResponse } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { apiErrorSchema, createOpenApiApp, jsonContent } from '../../../shared/openapi'
import type { AppEnv } from '../../../shared/types'
import { requireAuth } from '../../auth/presentation/auth.middleware'
import { assertCanCreateCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { courseIdParamSchema } from '../../courses/presentation/course.schemas'
import { createProgramRepository } from '../../programs/infrastructure/program.repository'
import { programIdParamSchema } from '../../programs/presentation/program.schemas'
import { exportCourse, exportProgram } from '../application/export-package'
import { installPackage, previewPackage } from '../application/import-package'
import { packageTooLarge } from '../application/package-error'
import { createCoursePackageRepository } from '../infrastructure/course-package.repository'
import {
  exportPackageBodySchema,
  installedPackageSchema,
  installHeadersSchema,
  installQuerySchema,
  packagePreviewSchema,
} from './course-package.schemas'

const authErrors = {
  401: jsonContent(apiErrorSchema, 'Authentication required'),
  403: jsonContent(apiErrorSchema, 'Insufficient permissions'),
}
const file = (description: string) => ({
  description,
  content: { 'application/json': { schema: { type: 'object' as const } } },
})

const exportErrors = {
  ...authErrors,
  404: jsonContent(apiErrorSchema, 'Course or program not found'),
  413: jsonContent(apiErrorSchema, 'The content does not fit in a package'),
  422: jsonContent(apiErrorSchema, 'The content cannot be exported'),
}
const exportBody = jsonContent(exportPackageBodySchema, 'What to include in the file')

const exportCourseRoute = createRoute({
  method: 'post',
  path: '/courses/{courseId}/export',
  tags: ['Course packages'],
  middleware: [requireAuth] as const,
  request: { params: courseIdParamSchema, body: exportBody },
  responses: {
    200: file('`learnia.course` file. It includes the quiz answers'),
    ...exportErrors,
  },
})

const exportProgramRoute = createRoute({
  method: 'post',
  path: '/programs/{programId}/export',
  tags: ['Course packages'],
  middleware: [requireAuth] as const,
  request: { params: programIdParamSchema, body: exportBody },
  responses: {
    200: file('`learnia.program` file. It includes the quiz answers'),
    ...exportErrors,
  },
})

const fileLimit = bodyLimit({
  maxSize: PACKAGE_LIMITS.bytes,
  onError: () => {
    throw packageTooLarge()
  },
})
/** Not a Zod schema: the handler checks the permission before it parses the file. */
const importBody = { ...file('`*.learnia.json` file, course or program'), required: true }
const importErrors = {
  ...authErrors,
  413: jsonContent(apiErrorSchema, 'The file is too large'),
  415: jsonContent(apiErrorSchema, 'The body is not JSON'),
  422: jsonContent(apiErrorSchema, 'The file is not a valid package'),
}

const previewRoute = createRoute({
  method: 'post',
  path: '/course-packages/preview',
  tags: ['Course packages'],
  middleware: [requireAuth, fileLimit] as const,
  request: { body: importBody },
  responses: {
    200: jsonContent(packagePreviewSchema, 'What the file would install; nothing is written'),
    ...importErrors,
  },
})

const installRoute = createRoute({
  method: 'post',
  path: '/course-packages/install',
  tags: ['Course packages'],
  middleware: [requireAuth, fileLimit] as const,
  request: { headers: installHeadersSchema, query: installQuerySchema, body: importBody },
  responses: {
    200: jsonContent(installedPackageSchema, 'A retry: what the first request installed'),
    201: jsonContent(installedPackageSchema, 'Installed; the caller owns every course'),
    ...importErrors,
    409: jsonContent(
      apiErrorSchema,
      'The file changed after its preview, is already installed, or reuses an install ID',
    ),
  },
})

/** The caller and the file, once the caller may import it. */
async function readImport(c: Context<AppEnv>) {
  const actor = c.get('authUser')
  if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  assertCanCreateCourse(actor.instanceRole)
  if (!/^application\/json\s*(;|$)/i.test(c.req.header('Content-Type') ?? '')) {
    throw new DomainError(ERROR_CODES.COURSE_PACKAGE_UNREADABLE, 415)
  }
  return {
    userId: actor.id,
    repo: createCoursePackageRepository(c.env.DB),
    text: await c.req.text(),
  }
}

const download = (c: Context<AppEnv>, { text, filename }: { text: string; filename: string }) =>
  c.body(text, 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    // The file is already text, and the route documents it without a Zod schema.
  }) as unknown as TypedResponse<never, 200, 'json'>

export const coursePackageRoutes = createOpenApiApp()
  .openapi(exportCourseRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const repos = {
      packages: createCoursePackageRepository(c.env.DB),
      courses: createCourseRepository(c.env.DB),
    }
    const { courseId } = c.req.valid('param')
    return download(c, await exportCourse(repos, actor, courseId, c.req.valid('json')))
  })
  .openapi(exportProgramRoute, async (c) => {
    const actor = c.get('authUser')
    if (!actor || !c.env.DB) throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    const repos = {
      packages: createCoursePackageRepository(c.env.DB),
      programs: createProgramRepository(c.env.DB),
    }
    const { programId } = c.req.valid('param')
    return download(c, await exportProgram(repos, actor, programId, c.req.valid('json')))
  })
  .openapi(previewRoute, async (c) => {
    const { repo, userId, text } = await readImport(c)
    return c.json(await previewPackage(repo, userId, text), 200)
  })
  .openapi(installRoute, async (c) => {
    const { repo, userId, text } = await readImport(c)
    const headers = c.req.valid('header')
    const result = await installPackage(
      repo,
      {
        userId,
        installId: headers['learnia-install-id'],
        previewDigest: headers['learnia-preview-digest'],
        allowDuplicate: c.req.valid('query').allowDuplicate === 'true',
      },
      text,
    )
    return c.json(result, result.existing ? 200 : 201)
  })
