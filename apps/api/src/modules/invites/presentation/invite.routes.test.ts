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
})
