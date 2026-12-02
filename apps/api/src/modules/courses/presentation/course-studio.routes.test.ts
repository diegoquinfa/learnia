import { createDb, eq, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

async function bootstrapAdmin(env: ReturnType<typeof createTestEnv>) {
  const res = await api.request(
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
  expect(res.status).toBe(200)
  return res.headers.get('set-cookie')!.split(';')[0]!
}

async function inviteAndAccept(
  env: ReturnType<typeof createTestEnv>,
  inviterCookie: string,
  email: string,
  payload: Record<string, unknown>,
) {
  const inv = (await (
    await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: inviterCookie },
        body: JSON.stringify(payload),
      },
      env,
    )
  ).json()) as { token: string }
  const acc = await api.request(
    `/api/invites/${inv.token}/accept`,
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
  expect(acc.status).toBe(201)
  return acc.headers.get('set-cookie')!.split(';')[0]!
}

describe('course studio endpoints (B11, B12, B14)', () => {
  it('deletes a lesson quiz with editor RBAC, cascades past attempts, and returns 404 when absent (B11)', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Quiz Delete Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    const mod = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'M1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'L1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const quiz = (await (
      await api.request(
        `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            title: 'Check',
            questions: [{ prompt: 'Q?', options: ['A', 'B'], correctIndex: 0 }],
          }),
        },
        env,
      )
    ).json()) as { id: string }

    const studentCookie = await inviteAndAccept(
      env,
      adminCookie,
      'student@learnia.dev',
      { courseId: course.id, courseRole: 'student' },
    )
    const editorCookie = await inviteAndAccept(
      env,
      adminCookie,
      'editor@learnia.dev',
      { courseId: course.id, courseRole: 'editor' },
    )

    // Student submits an attempt
    await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz/attempts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ answers: [0] }),
      },
      env,
    )

    // Student cannot delete quiz -> 403
    expect(
      (
        await api.request(
          `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
          { method: 'DELETE', headers: { Cookie: studentCookie } },
          env,
        )
      ).status,
    ).toBe(403)

    // Editor deletes quiz -> 200 { deleted: true } and attempts cascade
    const delRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      { method: 'DELETE', headers: { Cookie: editorCookie } },
      env,
    )
    expect(delRes.status).toBe(200)
    expect(await delRes.json()).toEqual({ deleted: true })

    const db = createDb(env.DB)
    const remainingAttempts = await db
      .select()
      .from(schema.quizAttempts)
      .where(eq(schema.quizAttempts.quizId, quiz.id))
    expect(remainingAttempts).toHaveLength(0)

    // Deleting again when no quiz exists -> 404
    const delAgain = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      { method: 'DELETE', headers: { Cookie: editorCookie } },
      env,
    )
    expect(delAgain.status).toBe(404)
  })

  it('reorders modules and moves lessons atomically with strict membership validation and editor RBAC (B12)', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Order Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    const m1 = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'M1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const m2 = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'M2', position: 1 }),
        },
        env,
      )
    ).json()) as { id: string }

    const l1 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${m1.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'L1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const l2 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${m1.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'L2', position: 1 }),
        },
        env,
      )
    ).json()) as { id: string }

    const studentCookie = await inviteAndAccept(
      env,
      adminCookie,
      'student@learnia.dev',
      { courseId: course.id, courseRole: 'student' },
    )
    const editorCookie = await inviteAndAccept(
      env,
      adminCookie,
      'editor@learnia.dev',
      { courseId: course.id, courseRole: 'editor' },
    )

    // Student -> 403
    expect(
      (
        await api.request(
          `/api/courses/${course.id}/order`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Cookie: studentCookie,
            },
            body: JSON.stringify({
              modules: [
                { id: m2.id, lessonIds: [l1.id] },
                { id: m1.id, lessonIds: [l2.id] },
              ],
            }),
          },
          env,
        )
      ).status,
    ).toBe(403)

    // Invalid payloads -> 400 VALIDATION_ERROR and nothing changes
    const invalidPayloads = [
      // Missing module m2
      { modules: [{ id: m1.id, lessonIds: [l1.id, l2.id] }] },
      // Missing lesson l2
      {
        modules: [
          { id: m1.id, lessonIds: [l1.id] },
          { id: m2.id, lessonIds: [] },
        ],
      },
      // Duplicate lesson l1
      {
        modules: [
          { id: m1.id, lessonIds: [l1.id, l1.id] },
          { id: m2.id, lessonIds: [l2.id] },
        ],
      },
      // Unknown lesson
      {
        modules: [
          { id: m1.id, lessonIds: [l1.id, 'unknown-lesson'] },
          { id: m2.id, lessonIds: [l2.id] },
        ],
      },
    ]

    for (const payload of invalidPayloads) {
      const badRes = await api.request(
        `/api/courses/${course.id}/order`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: editorCookie },
          body: JSON.stringify(payload),
        },
        env,
      )
      expect(badRes.status).toBe(400)
      expect(await badRes.json()).toMatchObject({
        error: { code: 'VALIDATION_ERROR' },
      })
    }

    // Valid reorder: reverse modules and move l1 into m2
    const okRes = await api.request(
      `/api/courses/${course.id}/order`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: editorCookie },
        body: JSON.stringify({
          modules: [
            { id: m2.id, lessonIds: [l1.id] },
            { id: m1.id, lessonIds: [l2.id] },
          ],
        }),
      },
      env,
    )
    expect(okRes.status).toBe(200)

    const outline = (await (
      await api.request(
        `/api/courses/${course.id}`,
        { headers: { Cookie: editorCookie } },
        env,
      )
    ).json()) as {
      modules: Array<{ id: string; lessons: Array<{ id: string }> }>
    }
    expect(
      outline.modules.map((m) => ({
        id: m.id,
        lessonIds: m.lessons.map((l) => l.id),
      })),
    ).toEqual([
      { id: m2.id, lessonIds: [l1.id] },
      { id: m1.id, lessonIds: [l2.id] },
    ])
  })

  it('serves GET /api/courses?scope=all to super_admin only with myRole: null for non-member courses (B14)', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)
    const creatorCookie = await inviteAndAccept(
      env,
      adminCookie,
      'creator@learnia.dev',
      { instanceRole: 'creator' },
    )
    const learnerCookie = await inviteAndAccept(
      env,
      adminCookie,
      'learner@learnia.dev',
      { instanceRole: 'learner' },
    )

    const adminCourse = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Admin Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    const creatorCourse = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: creatorCookie,
          },
          body: JSON.stringify({ title: 'Creator Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    // Non-super_admin rejected with 403
    for (const cookie of [creatorCookie, learnerCookie]) {
      const denied = await api.request(
        '/api/courses?scope=all',
        { headers: { Cookie: cookie } },
        env,
      )
      expect(denied.status).toBe(403)
    }

    // Default GET /api/courses for super_admin only returns own memberships
    const mine = (await (
      await api.request(
        '/api/courses',
        { headers: { Cookie: adminCookie } },
        env,
      )
    ).json()) as { courses: Array<{ id: string; myRole: string | null }> }
    expect(mine.courses.map((c) => c.id)).toEqual([adminCourse.id])

    // GET /api/courses?scope=all returns all courses with myRole: null for non-member course
    const allRes = await api.request(
      '/api/courses?scope=all',
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(allRes.status).toBe(200)
    const allBody = (await allRes.json()) as {
      courses: Array<{ id: string; myRole: string | null; canInvite: boolean }>
    }
    expect(allBody.courses).toHaveLength(2)
    expect(allBody.courses.find((c) => c.id === adminCourse.id)).toMatchObject({
      myRole: 'owner',
      canInvite: true,
    })
    expect(
      allBody.courses.find((c) => c.id === creatorCourse.id),
    ).toMatchObject({
      myRole: null,
      canInvite: true,
    })
  })
})
