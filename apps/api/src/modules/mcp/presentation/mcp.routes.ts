import { requireMcpAuth } from '@better-auth/mcp'
import { OpenAPIHono } from '@hono/zod-openapi'
import type { D1Binding } from '@learnia/db'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { createMCPServer } from '@tanstack/ai-mcp/server'
import type { AppEnv } from '../../../shared/types'
import { normalizeInstanceRole } from '../../auth/domain/auth.policy'
import { createAuthRepository } from '../../auth/infrastructure/auth.repository'
import { createAuth } from '../../auth/infrastructure/better-auth.factory'
import { createLearniaTools, type McpActor } from '../application/learnia-tools'

const DEFAULT_BASE_URL = 'http://localhost:3000'

export function createLearniaMcpServer(binding: D1Binding, actor: McpActor) {
  return createMCPServer({
    name: 'learnia',
    version: '0.1.0',
    tools: createLearniaTools({ binding, actor }),
    sessions: 'stateless',
  })
}

export const mcpRoutes = new OpenAPIHono<AppEnv>()

mcpRoutes.all('/mcp', async (c) => {
  if (!c.env.DB) {
    throw new DomainError(ERROR_CODES.INTERNAL_ERROR, 500)
  }

  const dbBinding = c.env.DB
  const baseURL = (c.env.BETTER_AUTH_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  const auth = createAuth(c.env)

  const protectedHandler = requireMcpAuth(
    auth,
    async (request, claims) => {
      const userId = claims.sub
      if (!userId) {
        return new Response(JSON.stringify({ error: 'invalid_token' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      const authRepo = createAuthRepository(dbBinding)
      const rawRole = await authRepo.findActiveUserRoleById(userId)
      if (!rawRole) {
        return new Response(JSON.stringify({ error: 'invalid_token' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      const server = createLearniaMcpServer(dbBinding, {
        id: userId,
        instanceRole: normalizeInstanceRole(rawRole),
      })

      return server.handle(request)
    },
    {
      resource: `${baseURL}/api/mcp`,
    },
  )

  return protectedHandler(c.req.raw)
})
