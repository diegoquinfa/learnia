import { DomainError, ERROR_CODES, type InstanceRole } from '@learnia/domain'
import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../../../shared/types'
import { normalizeInstanceRole } from '../domain/auth.policy'
import { createAuth } from '../infrastructure/better-auth.factory'

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const auth = createAuth(c.env)
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  })

  if (!session?.user) {
    throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
  }

  c.set('authUser', {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    image: session.user.image ?? null,
    instanceRole: normalizeInstanceRole(session.user.role),
  })

  await next()
})

export function requireInstanceRole(...allowedRoles: InstanceRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const authUser = c.get('authUser')
    if (!authUser) {
      throw new DomainError(ERROR_CODES.AUTH_UNAUTHORIZED, 401)
    }

    if (!allowedRoles.includes(authUser.instanceRole)) {
      throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
    }

    await next()
  })
}
