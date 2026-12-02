import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { D1Binding } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'

function createMemoryD1(): D1Binding {
  const sqlite = new DatabaseSync(':memory:')
  const migrationsDir = path.resolve(
    import.meta.dirname,
    '../../../../../../packages/db/migrations',
  )
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .toSorted()

  for (const file of sqlFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    for (const statement of sql.split('--> statement-breakpoint')) {
      const trimmed = statement.trim()
      if (trimmed) sqlite.exec(trimmed)
    }
  }

  const makeStatement = (query: string, params: unknown[] = []) => {
    const normalized = params.map((value) =>
      value === undefined ? null : value,
    ) as SQLInputValue[]

    return {
      bind(...nextParams: unknown[]) {
        return makeStatement(query, nextParams)
      },
      async all() {
        const stmt = sqlite.prepare(query)
        return { results: stmt.all(...normalized), success: true, meta: {} }
      },
      async first<T = Record<string, unknown>>(colName?: string) {
        const stmt = sqlite.prepare(query)
        const row = stmt.get(...normalized) as Record<string, unknown> | undefined
        if (!row) return null
        return (colName ? row[colName] : row) as T
      },
      async run() {
        const stmt = sqlite.prepare(query)
        const info = stmt.run(...normalized)
        return { results: [], success: true, meta: info }
      },
      async raw() {
        const stmt = sqlite.prepare(query)
        const rows = stmt.all(...normalized) as Record<string, unknown>[]
        return rows.map((row) => Object.values(row))
      },
    }
  }

  return {
    prepare: (query: string) => makeStatement(query),
    batch: async (statements: Array<{ all: () => Promise<unknown> }>) =>
      Promise.all(statements.map((s) => s.all())),
    exec: async (query: string) => {
      sqlite.exec(query)
      return { count: 1, duration: 0 }
    },
  } as unknown as D1Binding
}

function createBaseEnv() {
  return {
    DB: createMemoryD1(),
    BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
    BETTER_AUTH_URL: 'http://localhost:3000',
  }
}

describe('auth integration (Hono + Better Auth + D1)', () => {
  it('bootstraps first user as super_admin, blocks second public sign-up, and serves /api/me', async () => {
    const env = createBaseEnv()

    // 1. Before any user exists, bootstrap-status reports requiresSetup: true
    const statusBefore = await api.request('/api/auth/bootstrap-status', {}, env)
    expect(statusBefore.status).toBe(200)
    expect(await statusBefore.json()).toEqual({
      requiresSetup: true,
      registrationMode: 'invite_only',
    })

    // 2. Unauthenticated /api/me returns localized 401 in Spanish when requested
    const unauthRes = await api.request(
      '/api/me',
      { headers: { 'Accept-Language': 'es-CO,es;q=0.9' } },
      env,
    )
    expect(unauthRes.status).toBe(401)
    expect(await unauthRes.json()).toEqual({
      error: {
        code: 'AUTH_UNAUTHORIZED',
        message: 'Se requiere iniciar sesión.',
      },
    })

    // 3. First sign-up succeeds and creates super_admin
    const firstSignUp = await api.request(
      '/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Instance Owner',
          email: 'owner@learnia.dev',
          password: 'super-secure-password-123',
        }),
      },
      env,
    )
    expect(firstSignUp.status).toBe(200)
    const setCookie = firstSignUp.headers.get('set-cookie')
    expect(setCookie).toBeTruthy()
    const cookieHeader = setCookie!.split(';')[0]!

    // 4. /api/me with the session cookie returns super_admin + capabilities
    const meRes = await api.request(
      '/api/me',
      { headers: { Cookie: cookieHeader } },
      env,
    )
    expect(meRes.status).toBe(200)
    const meBody = (await meRes.json()) as {
      user: { email: string; instanceRole: string }
      capabilities: {
        canCreateCourses: boolean
        canManageInstance: boolean
        hasInAppAi: boolean
      }
    }
    expect(meBody.user.email).toBe('owner@learnia.dev')
    expect(meBody.user.instanceRole).toBe('super_admin')
    expect(meBody.capabilities).toEqual({
      canCreateCourses: true,
      canManageInstance: true,
      hasInAppAi: false,
    })

    // 5. Second public sign-up is rejected while registration_mode is invite_only
    const secondSignUp = await api.request(
      '/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Intruder',
          email: 'intruder@learnia.dev',
          password: 'another-password-123',
        }),
      },
      env,
    )
    expect(secondSignUp.status).toBe(403)
    const secondBody = (await secondSignUp.json()) as { code?: string }
    expect(secondBody.code).toBe('AUTH_REGISTRATION_CLOSED')

    // 6. bootstrap-status now reports requiresSetup: false
    const statusAfter = await api.request('/api/auth/bootstrap-status', {}, env)
    expect(statusAfter.status).toBe(200)
    expect(await statusAfter.json()).toEqual({
      requiresSetup: false,
      registrationMode: 'invite_only',
    })
  })

  it('publishes named OpenAPI component schemas and Better Auth OpenAPI spec', async () => {
    const env = createBaseEnv()
    const res = await api.request('/api/openapi.json', {}, env)
    expect(res.status).toBe(200)
    const doc = (await res.json()) as {
      components?: { schemas?: Record<string, unknown> }
    }
    expect(Object.keys(doc.components?.schemas ?? {})).toEqual(
      expect.arrayContaining([
        'ApiError',
        'AuthUser',
        'BootstrapStatusResponse',
        'HealthResponse',
        'MeResponse',
      ]),
    )

    const authSpecRes = await api.request(
      '/api/auth/open-api/generate-schema',
      {},
      env,
    )
    expect(authSpecRes.status).toBe(200)
    const authDoc = (await authSpecRes.json()) as {
      paths?: Record<string, unknown>
    }
    expect(Object.keys(authDoc.paths ?? {})).toContain('/sign-in/email')
  })
})
