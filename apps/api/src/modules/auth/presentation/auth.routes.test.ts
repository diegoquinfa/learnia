import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv as createBaseEnv } from '../../../test-utils/memory-d1'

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
      canAccessStudio: true,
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

  it('computes canAccessStudio on /api/me for super_admin, creator, learner student, and learner editor (B6)', async () => {
    const env = createBaseEnv()

    const adminSignUp = await api.request(
      '/api/auth/sign-up/email',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Admin',
          email: 'admin@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!

    const courseRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: 'Studio Access Course' }),
      },
      env,
    )
    const { id: courseId } = (await courseRes.json()) as { id: string }

    async function inviteAndAccept(
      email: string,
      payload: Record<string, unknown>,
    ) {
      const inv = await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify(payload),
        },
        env,
      )
      const { token } = (await inv.json()) as { token: string }
      const acc = await api.request(
        `/api/invites/${token}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: email,
            email,
            password: 'password-123456',
          }),
        },
        env,
      )
      return acc.headers.get('set-cookie')!.split(';')[0]!
    }

    const creatorCookie = await inviteAndAccept('creator@learnia.dev', {
      instanceRole: 'creator',
    })
    const plainLearnerCookie = await inviteAndAccept('plain@learnia.dev', {
      instanceRole: 'learner',
    })
    const studentCookie = await inviteAndAccept('student@learnia.dev', {
      courseId,
      courseRole: 'student',
    })
    const editorCookie = await inviteAndAccept('editor@learnia.dev', {
      courseId,
      courseRole: 'editor',
    })

    const cases = [
      { label: 'super_admin', cookie: adminCookie, expected: true },
      { label: 'creator', cookie: creatorCookie, expected: true },
      { label: 'plain learner', cookie: plainLearnerCookie, expected: false },
      { label: 'student learner', cookie: studentCookie, expected: false },
      { label: 'editor learner', cookie: editorCookie, expected: true },
    ]

    for (const c of cases) {
      const res = await api.request(
        '/api/me',
        { headers: { Cookie: c.cookie } },
        env,
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        capabilities: { canAccessStudio: boolean }
      }
      expect(body.capabilities.canAccessStudio, c.label).toBe(c.expected)
    }
  })
})
