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
  input: { name: string; email: string },
) {
  const res = await api.request(
    '/api/auth/sign-up/email',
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
  expect(res.status).toBe(200)
  const body = (await res.json()) as { user: { id: string } }
  return { userId: body.user.id, cookie: extractCookie(res) }
}

async function createInvitedUser(
  env: ReturnType<typeof createTestEnv>,
  inviterCookie: string,
  input: {
    name: string
    email: string
    instanceRole?: 'creator' | 'learner'
    courseId?: string
    courseRole?: 'editor' | 'student'
    canInvite?: boolean
  },
) {
  const inviteRes = await api.request(
    '/api/invites',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: inviterCookie,
      },
      body: JSON.stringify({
        courseId: input.courseId,
        instanceRole: input.instanceRole ?? 'learner',
        courseRole: input.courseRole,
        canInvite: input.canInvite,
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

describe('course members integration (B3)', () => {
  it('enforces member list email redaction for students, owner/super_admin management, self-leave, owner protection, and 404 MEMBER_NOT_FOUND', async () => {
    const env = createTestEnv()
    const admin = await signUp(env, {
      name: 'Admin',
      email: 'admin@learnia.dev',
    })
    const owner = await createInvitedUser(env, admin.cookie, {
      name: 'Owner',
      email: 'owner@learnia.dev',
      instanceRole: 'creator',
    })
    const outsider = await createInvitedUser(env, admin.cookie, {
      name: 'Outsider',
      email: 'outsider@learnia.dev',
      instanceRole: 'learner',
    })

    const createCourseRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ title: 'Course Members 101' }),
      },
      env,
    )
    expect(createCourseRes.status).toBe(201)
    const { id: courseId } = (await createCourseRes.json()) as { id: string }

    const editor = await createInvitedUser(env, owner.cookie, {
      name: 'Editor',
      email: 'editor@learnia.dev',
      courseId,
      courseRole: 'editor',
    })
    const student = await createInvitedUser(env, owner.cookie, {
      name: 'Student',
      email: 'student@learnia.dev',
      courseId,
      courseRole: 'student',
    })

    // Unauthenticated -> 401; Outsider -> 403
    expect(
      (await api.request(`/api/courses/${courseId}/members`, {}, env)).status,
    ).toBe(401)
    expect(
      (
        await api.request(
          `/api/courses/${courseId}/members`,
          { headers: { Cookie: outsider.cookie } },
          env,
        )
      ).status,
    ).toBe(403)

    // Student sees members with email: null
    const studentListRes = await api.request(
      `/api/courses/${courseId}/members`,
      { headers: { Cookie: student.cookie } },
      env,
    )
    expect(studentListRes.status).toBe(200)
    const studentList = (await studentListRes.json()) as {
      members: Array<{
        userId: string
        name: string
        email: string | null
        role: string
        canInvite: boolean
        joinedAt: string
      }>
    }
    expect(studentList.members).toHaveLength(3)
    expect(studentList.members.every((m) => m.email === null)).toBe(true)

    // Owner, editor, and super_admin see emails
    for (const viewer of [owner, editor, admin]) {
      const res = await api.request(
        `/api/courses/${courseId}/members`,
        { headers: { Cookie: viewer.cookie } },
        env,
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        members: Array<{ email: string | null }>
      }
      expect(body.members.every((m) => typeof m.email === 'string')).toBe(true)
    }

    // Editor and student cannot PATCH members
    for (const actor of [editor, student]) {
      const res = await api.request(
        `/api/courses/${courseId}/members/${student.userId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: actor.cookie,
          },
          body: JSON.stringify({ canInvite: true }),
        },
        env,
      )
      expect(res.status).toBe(403)
    }

    // Owner row can never be changed or removed (even by owner or super_admin)
    for (const actor of [owner, admin]) {
      const patchOwner = await api.request(
        `/api/courses/${courseId}/members/${owner.userId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: actor.cookie,
          },
          body: JSON.stringify({ role: 'editor' }),
        },
        env,
      )
      expect(patchOwner.status).toBe(403)

      const deleteOwner = await api.request(
        `/api/courses/${courseId}/members/${owner.userId}`,
        {
          method: 'DELETE',
          headers: { Cookie: actor.cookie },
        },
        env,
      )
      expect(deleteOwner.status).toBe(403)
    }

    // Unknown member returns 404 MEMBER_NOT_FOUND
    const unknownPatch = await api.request(
      `/api/courses/${courseId}/members/no-such-user`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ role: 'editor' }),
      },
      env,
    )
    expect(unknownPatch.status).toBe(404)
    expect(
      ((await unknownPatch.json()) as { error: { code: string } }).error.code,
    ).toBe('MEMBER_NOT_FOUND')

    // Owner updates student role and canInvite
    const patchStudent = await api.request(
      `/api/courses/${courseId}/members/${student.userId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: owner.cookie,
        },
        body: JSON.stringify({ role: 'editor', canInvite: true }),
      },
      env,
    )
    expect(patchStudent.status).toBe(200)
    const updatedStudent = (await patchStudent.json()) as {
      userId: string
      role: string
      canInvite: boolean
    }
    expect(updatedStudent.userId).toBe(student.userId)
    expect(updatedStudent.role).toBe('editor')
    expect(updatedStudent.canInvite).toBe(true)

    // Non-owner cannot remove another member
    const editorDeleteOther = await api.request(
      `/api/courses/${courseId}/members/${student.userId}`,
      {
        method: 'DELETE',
        headers: { Cookie: editor.cookie },
      },
      env,
    )
    expect(editorDeleteOther.status).toBe(403)

    // Non-owner can DELETE self to leave
    const selfLeave = await api.request(
      `/api/courses/${courseId}/members/${editor.userId}`,
      {
        method: 'DELETE',
        headers: { Cookie: editor.cookie },
      },
      env,
    )
    expect(selfLeave.status).toBe(200)
    expect(await selfLeave.json()).toEqual({ deleted: true })

    // Super admin can remove remaining non-owner member
    const adminRemove = await api.request(
      `/api/courses/${courseId}/members/${student.userId}`,
      {
        method: 'DELETE',
        headers: { Cookie: admin.cookie },
      },
      env,
    )
    expect(adminRemove.status).toBe(200)
    expect(await adminRemove.json()).toEqual({ deleted: true })
  })
})
