import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

function extractCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie')
  if (!setCookie) throw new Error('Expected set-cookie header')
  return setCookie.split(';')[0]!
}

async function signUp(
  env: ReturnType<typeof createTestEnv>,
  input: { name: string; email: string; password?: string },
) {
  const res = await api.request(
    '/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        email: input.email,
        password: input.password ?? 'password-123456',
      }),
    },
    env,
  )
  expect(res.status).toBe(200)
  const body = (await res.json()) as { user: { id: string } }
  return { userId: body.user.id, cookie: extractCookie(res) }
}

async function createInvitedUser(
  env: ReturnType<typeof createTestEnv>,
  adminCookie: string,
  input: {
    name: string
    email: string
    instanceRole: 'creator' | 'learner'
  },
) {
  const inviteRes = await api.request(
    '/api/invites',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        instanceRole: input.instanceRole,
        maxUses: 1,
        expiresInHours: 24,
      }),
    },
    env,
  )
  expect(inviteRes.status).toBe(201)
  const { token } = (await inviteRes.json()) as { token: string }

  const acceptRes = await api.request(
    `/api/invites/${token}/accept`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        email: input.email,
        password: 'password-123456',
      }),
    },
    env,
  )
  expect(acceptRes.status).toBe(201)

  const signInRes = await api.request(
    '/api/auth/sign-in/email',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: input.email,
        password: 'password-123456',
      }),
    },
    env,
  )
  expect(signInRes.status).toBe(200)
  const body = (await signInRes.json()) as { user: { id: string } }
  return { userId: body.user.id, cookie: extractCookie(signInRes) }
}

describe('admin routes integration (B1 settings)', () => {
  it('enforces super_admin RBAC on GET/PATCH /api/admin/settings and persists registrationMode', async () => {
    const env = createTestEnv()

    const unauthRes = await api.request('/api/admin/settings', {}, env)
    expect(unauthRes.status).toBe(401)

    const admin = await signUp(env, {
      name: 'Admin',
      email: 'admin@learnia.dev',
    })
    const creator = await createInvitedUser(env, admin.cookie, {
      name: 'Creator',
      email: 'creator@learnia.dev',
      instanceRole: 'creator',
    })
    const learner = await createInvitedUser(env, admin.cookie, {
      name: 'Learner',
      email: 'learner@learnia.dev',
      instanceRole: 'learner',
    })

    // Non-admins are forbidden
    for (const actor of [creator, learner]) {
      const getForbidden = await api.request(
        '/api/admin/settings',
        { headers: { Cookie: actor.cookie } },
        env,
      )
      expect(getForbidden.status).toBe(403)

      const patchForbidden = await api.request(
        '/api/admin/settings',
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: actor.cookie,
          },
          body: JSON.stringify({ registrationMode: 'open' }),
        },
        env,
      )
      expect(patchForbidden.status).toBe(403)
    }

    // Admin reads default invite_only
    const getDefault = await api.request(
      '/api/admin/settings',
      { headers: { Cookie: admin.cookie } },
      env,
    )
    expect(getDefault.status).toBe(200)
    expect(await getDefault.json()).toEqual({
      registrationMode: 'invite_only',
    })

    // Admin switches to open
    const patchOpen = await api.request(
      '/api/admin/settings',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({ registrationMode: 'open' }),
      },
      env,
    )
    expect(patchOpen.status).toBe(200)
    expect(await patchOpen.json()).toEqual({ registrationMode: 'open' })

    // Persisted in GET /api/admin/settings and /api/auth/bootstrap-status
    const getUpdated = await api.request(
      '/api/admin/settings',
      { headers: { Cookie: admin.cookie } },
      env,
    )
    expect(getUpdated.status).toBe(200)
    expect(await getUpdated.json()).toEqual({ registrationMode: 'open' })

    const bootstrapRes = await api.request('/api/auth/bootstrap-status', {}, env)
    expect(bootstrapRes.status).toBe(200)
    expect(await bootstrapRes.json()).toEqual({
      requiresSetup: false,
      registrationMode: 'open',
    })
  })
})

describe('admin routes integration (B2 users)', () => {
  it('lists users, updates role and ban (revoking sessions), blocks super_admin targets, and returns 404 USER_NOT_FOUND', async () => {
    const env = createTestEnv()

    const unauthRes = await api.request('/api/admin/users', {}, env)
    expect(unauthRes.status).toBe(401)

    const admin = await signUp(env, {
      name: 'Admin',
      email: 'admin@learnia.dev',
    })
    const creator = await createInvitedUser(env, admin.cookie, {
      name: 'Creator',
      email: 'creator@learnia.dev',
      instanceRole: 'creator',
    })
    const learner = await createInvitedUser(env, admin.cookie, {
      name: 'Learner',
      email: 'learner@learnia.dev',
      instanceRole: 'learner',
    })

    // Non-admins are forbidden
    for (const actor of [creator, learner]) {
      const listForbidden = await api.request(
        '/api/admin/users',
        { headers: { Cookie: actor.cookie } },
        env,
      )
      expect(listForbidden.status).toBe(403)

      const patchForbidden = await api.request(
        `/api/admin/users/${learner.userId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: actor.cookie,
          },
          body: JSON.stringify({ instanceRole: 'creator' }),
        },
        env,
      )
      expect(patchForbidden.status).toBe(403)
    }

    // Super admin lists users
    const listRes = await api.request(
      '/api/admin/users',
      { headers: { Cookie: admin.cookie } },
      env,
    )
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      users: Array<{
        id: string
        name: string
        email: string
        instanceRole: string
        banned: boolean
        createdAt: string
      }>
    }
    expect(listBody.users).toHaveLength(3)
    expect(listBody.users.map((u) => u.email).toSorted()).toEqual([
      'admin@learnia.dev',
      'creator@learnia.dev',
      'learner@learnia.dev',
    ])

    // Refuses super_admin target (including self) with 403
    const selfPatch = await api.request(
      `/api/admin/users/${admin.userId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({ banned: true }),
      },
      env,
    )
    expect(selfPatch.status).toBe(403)

    // Unknown user returns 404 USER_NOT_FOUND
    const unknownPatch = await api.request(
      '/api/admin/users/does-not-exist',
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({ instanceRole: 'creator' }),
      },
      env,
    )
    expect(unknownPatch.status).toBe(404)
    expect(((await unknownPatch.json()) as { error: { code: string } }).error.code).toBe(
      'USER_NOT_FOUND',
    )

    // Promote learner to creator
    const promoteRes = await api.request(
      `/api/admin/users/${learner.userId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({ instanceRole: 'creator' }),
      },
      env,
    )
    expect(promoteRes.status).toBe(200)
    const promoted = (await promoteRes.json()) as {
      id: string
      instanceRole: string
      banned: boolean
    }
    expect(promoted.id).toBe(learner.userId)
    expect(promoted.instanceRole).toBe('creator')
    expect(promoted.banned).toBe(false)

    // Verify learner's session still works before ban
    const meBeforeBan = await api.request(
      '/api/me',
      { headers: { Cookie: learner.cookie } },
      env,
    )
    expect(meBeforeBan.status).toBe(200)

    // Banning revokes user's sessions
    const banRes = await api.request(
      `/api/admin/users/${learner.userId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({ banned: true }),
      },
      env,
    )
    expect(banRes.status).toBe(200)
    expect(((await banRes.json()) as { banned: boolean }).banned).toBe(true)

    const meAfterBan = await api.request(
      '/api/me',
      { headers: { Cookie: learner.cookie } },
      env,
    )
    expect(meAfterBan.status).toBe(401)
  })
})
