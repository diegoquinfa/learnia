import { createDb, eq, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

async function bootstrapSuperAdmin(env: ReturnType<typeof createTestEnv>) {
  const res = await api.request(
    '/api/auth/sign-up/email',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Owner',
        email: 'owner@learnia.dev',
        password: 'super-secure-password-123',
      }),
    },
    env,
  )
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!
  const body = (await res.json()) as { user: { id: string } }
  return { cookie, userId: body.user.id }
}

describe('invites integration (instance & course invites)', () => {
  it('creates an instance invite, registers a creator, and enforces maxUses', async () => {
    const env = createTestEnv()
    const admin = await bootstrapSuperAdmin(env)

    // 1. Super admin creates a single-use creator invite
    const createRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({
          instanceRole: 'creator',
          maxUses: 1,
          expiresInHours: 24,
        }),
      },
      env,
    )
    expect(createRes.status).toBe(201)
    const { token } = (await createRes.json()) as {
      token: string
      invite: { id: string }
    }

    // 2. Public preview returns invite metadata
    const previewRes = await api.request(`/api/invites/${token}`, {}, env)
    expect(previewRes.status).toBe(200)
    expect(await previewRes.json()).toMatchObject({
      valid: true,
      type: 'instance',
      instanceRole: 'creator',
      courseId: null,
    })

    // 3. New user accepts invite and registers as creator
    const acceptRes = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Course Creator',
          email: 'creator@learnia.dev',
          password: 'creator-password-123',
        }),
      },
      env,
    )
    expect(acceptRes.status).toBe(201)
    const creatorCookie = acceptRes.headers.get('set-cookie')!.split(';')[0]!

    // 4. Creator session reports creator role & canCreateCourses
    const meRes = await api.request(
      '/api/me',
      { headers: { Cookie: creatorCookie } },
      env,
    )
    expect(meRes.status).toBe(200)
    expect(await meRes.json()).toMatchObject({
      user: { email: 'creator@learnia.dev', instanceRole: 'creator' },
      capabilities: { canCreateCourses: true, canManageInstance: false },
    })

    // 5. Creator cannot create an instance invite (403)
    const forbiddenRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: creatorCookie,
        },
        body: JSON.stringify({ instanceRole: 'learner' }),
      },
      env,
    )
    expect(forbiddenRes.status).toBe(403)

    // 6. Single-use invite is now exhausted (410)
    const exhaustedRes = await api.request(`/api/invites/${token}`, {}, env)
    expect(exhaustedRes.status).toBe(410)
    expect(await exhaustedRes.json()).toMatchObject({
      error: { code: 'INVITE_MAX_USES_REACHED' },
    })
  })

  it('handles course invites for new learners, existing users, and revocation', async () => {
    const env = createTestEnv()
    const admin = await bootstrapSuperAdmin(env)

    // Seed a course owned by admin
    const db = createDb(env.DB)
    const now = new Date()
    await db.insert(schema.courses).values({
      id: 'course-ts-101',
      title: 'TypeScript Architecture',
      description: 'Deep dive',
      createdByUserId: admin.userId,
      createdAt: now,
      updatedAt: now,
    })
    await db.insert(schema.courseMembers).values({
      courseId: 'course-ts-101',
      userId: admin.userId,
      role: 'owner',
      canInvite: true,
      joinedAt: now,
    })

    // 1. Create a course invite with maxUses: 2
    const createRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: admin.cookie,
        },
        body: JSON.stringify({
          courseId: 'course-ts-101',
          courseRole: 'student',
          maxUses: 2,
        }),
      },
      env,
    )
    expect(createRes.status).toBe(201)
    const { invite, token } = (await createRes.json()) as {
      invite: { id: string }
      token: string
    }

    // 2. Preview includes courseTitle
    const previewRes = await api.request(`/api/invites/${token}`, {}, env)
    expect(previewRes.status).toBe(200)
    expect(await previewRes.json()).toMatchObject({
      type: 'course',
      courseId: 'course-ts-101',
      courseTitle: 'TypeScript Architecture',
      courseRole: 'student',
    })

    // 3. New user accepts course invite → registers as learner & joins course_members
    const acceptNew = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Student One',
          email: 'student1@learnia.dev',
          password: 'student-password-123',
        }),
      },
      env,
    )
    expect(acceptNew.status).toBe(201)
    const acceptNewBody = (await acceptNew.json()) as {
      joined: true
      userId: string
      courseId: string
    }
    expect(acceptNewBody.courseId).toBe('course-ts-101')

    const members = await db
      .select()
      .from(schema.courseMembers)
      .where(eq(schema.courseMembers.userId, acceptNewBody.userId))
    expect(members).toHaveLength(1)
    expect(members[0]?.role).toBe('student')

    // 4. Revoke invite → subsequent preview returns 410 INVITE_REVOKED
    const revokeRes = await api.request(
      `/api/invites/${invite.id}`,
      { method: 'DELETE', headers: { Cookie: admin.cookie } },
      env,
    )
    expect(revokeRes.status).toBe(200)

    const revokedPreview = await api.request(`/api/invites/${token}`, {}, env)
    expect(revokedPreview.status).toBe(410)
    expect(await revokedPreview.json()).toMatchObject({
      error: { code: 'INVITE_REVOKED' },
    })
  })

  it('refuses instance invite with existing session without spending a use (T1e-1) and includes maxUses param (T1e-4)', async () => {
    const env = createTestEnv()
    const admin = await bootstrapSuperAdmin(env)

    const createRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({ instanceRole: 'creator', maxUses: 1 }),
      },
      env,
    )
    const { token } = (await createRes.json()) as { token: string }

    // Signed-in user accepting an instance invite -> 409 INVITE_REQUIRES_NEW_ACCOUNT, use NOT spent
    const signedInAccept = await api.request(
      `/api/invites/${token}/accept`,
      { method: 'POST', headers: { Cookie: admin.cookie } },
      env,
    )
    expect(signedInAccept.status).toBe(409)
    expect(await signedInAccept.json()).toMatchObject({
      error: { code: 'INVITE_REQUIRES_NEW_ACCOUNT' },
    })

    // Invite is still usable by a new user (use was not spent)
    const newUserAccept = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Creator',
          email: 'creator@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    expect(newUserAccept.status).toBe(201)

    // Exhausted invite error includes maxUses param and renders "(1)" instead of "()"
    const exhaustedRes = await api.request(`/api/invites/${token}`, {}, env)
    expect(exhaustedRes.status).toBe(410)
    const exhaustedBody = (await exhaustedRes.json()) as {
      error: { code: string; params?: Record<string, unknown>; message: string }
    }
    expect(exhaustedBody.error.code).toBe('INVITE_MAX_USES_REACHED')
    expect(exhaustedBody.error.params).toEqual({ maxUses: 1 })
    expect(exhaustedBody.error.message).toContain('(1)')
    expect(exhaustedBody.error.message).not.toContain('()')
  })

  it('returns 200 idempotently for an existing course member even when exhausted, without changing role or spending a use, while rejecting revoked/expired (T1e-2)', async () => {
    const env = createTestEnv()
    const admin = await bootstrapSuperAdmin(env)
    const db = createDb(env.DB)
    const now = new Date()

    await db.insert(schema.courses).values({
      id: 'course-idem',
      title: 'Idempotent Course',
      description: '',
      createdByUserId: admin.userId,
      createdAt: now,
      updatedAt: now,
    })
    await db.insert(schema.courseMembers).values({
      courseId: 'course-idem',
      userId: admin.userId,
      role: 'owner',
      canInvite: true,
      joinedAt: now,
    })

    // Create a maxUses=1 student invite
    const invRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({
          courseId: 'course-idem',
          courseRole: 'student',
          maxUses: 1,
        }),
      },
      env,
    )
    const { invite, token } = (await invRes.json()) as {
      invite: { id: string }
      token: string
    }

    // Owner (already a member with role='owner') accepts -> 200 joined, role unchanged, use NOT spent
    const ownerRetry = await api.request(
      `/api/invites/${token}/accept`,
      { method: 'POST', headers: { Cookie: admin.cookie } },
      env,
    )
    expect(ownerRetry.status).toBe(200)
    expect(await ownerRetry.json()).toEqual({
      joined: true,
      userId: admin.userId,
      courseId: 'course-idem',
      programId: null,
    })

    const [ownerMember] = await db
      .select()
      .from(schema.courseMembers)
      .where(eq(schema.courseMembers.userId, admin.userId))
    expect(ownerMember?.role).toBe('owner')

    // A new student can still consume the single use -> invite is now exhausted (usesCount=1)
    const studentAccept = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Student',
          email: 'student@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    expect(studentAccept.status).toBe(201)
    const studentCookie = studentAccept.headers.get('set-cookie')!.split(';')[0]!

    // Student retries acceptance after invite is exhausted -> still 200 joined
    const studentRetry = await api.request(
      `/api/invites/${token}/accept`,
      { method: 'POST', headers: { Cookie: studentCookie } },
      env,
    )
    expect(studentRetry.status).toBe(200)
    expect(await studentRetry.json()).toMatchObject({
      joined: true,
      courseId: 'course-idem',
    })

    // Revoking the invite still refuses even an existing member (410 INVITE_REVOKED)
    await api.request(
      `/api/invites/${invite.id}`,
      { method: 'DELETE', headers: { Cookie: admin.cookie } },
      env,
    )
    const afterRevoke = await api.request(
      `/api/invites/${token}/accept`,
      { method: 'POST', headers: { Cookie: studentCookie } },
      env,
    )
    expect(afterRevoke.status).toBe(410)
    expect(await afterRevoke.json()).toMatchObject({
      error: { code: 'INVITE_REVOKED' },
    })

    // Expired invite also refuses even an existing member (410 INVITE_EXPIRED)
    const expInvRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({
          courseId: 'course-idem',
          courseRole: 'student',
          maxUses: 1,
        }),
      },
      env,
    )
    const expData = (await expInvRes.json()) as {
      invite: { id: string }
      token: string
    }
    await db
      .update(schema.invites)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(schema.invites.id, expData.invite.id))

    const afterExpire = await api.request(
      `/api/invites/${expData.token}/accept`,
      { method: 'POST', headers: { Cookie: studentCookie } },
      env,
    )
    expect(afterExpire.status).toBe(410)
    expect(await afterExpire.json()).toMatchObject({
      error: { code: 'INVITE_EXPIRED' },
    })
  })

  it('reserves use atomically on concurrent maxUses=1 acceptances without orphan accounts and releases use on failed sign-up (T1e-3)', async () => {
    const env = createTestEnv()
    const admin = await bootstrapSuperAdmin(env)
    const db = createDb(env.DB)

    const invRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin.cookie },
        body: JSON.stringify({ instanceRole: 'learner', maxUses: 1 }),
      },
      env,
    )
    const { token } = (await invRes.json()) as { token: string }

    // 1. Failed sign-up (taken email) releases the reserved use
    const takenEmailRes = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Dup',
          email: 'owner@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    expect(takenEmailRes.status).toBe(400)

    // 2. Two concurrent acceptances of the maxUses=1 invite: exactly one 201, one 410, and only 1 new user created
    const [resA, resB] = await Promise.all([
      api.request(
        `/api/invites/${token}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Race A',
            email: 'race-a@learnia.dev',
            password: 'password-123456',
          }),
        },
        env,
      ),
      api.request(
        `/api/invites/${token}/accept`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Race B',
            email: 'race-b@learnia.dev',
            password: 'password-123456',
          }),
        },
        env,
      ),
    ])

    const statuses = [resA.status, resB.status].toSorted()
    expect(statuses).toEqual([201, 410])

    const failedRes = resA.status === 410 ? resA : resB
    expect(await failedRes.json()).toMatchObject({
      error: { code: 'INVITE_MAX_USES_REACHED', params: { maxUses: 1 } },
    })

    // Only admin + the 1 winning racer exist (zero orphan account for the loser)
    const users = await db.select().from(schema.user)
    expect(users).toHaveLength(2)
  })
})
