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
        password: 'super-secure-password-123',
      }),
    },
    env,
  )
  expect(res.status).toBe(200)
  return res.headers.get('set-cookie')!.split(';')[0]!
}

describe('courses integration (Course -> Module -> Lesson -> Quiz + RBAC)', () => {
  it('authors a full course, enforces student read-only access and hides quiz answers, and cascades delete', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)

    // 1. Admin creates a course
    const courseRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Clean Architecture',
          description: 'Vertical slicing with Hono and D1',
        }),
      },
      env,
    )
    expect(courseRes.status).toBe(201)
    const course = (await courseRes.json()) as { id: string }

    // 2. Add module -> lesson -> quiz
    const modRes = await api.request(
      `/api/courses/${course.id}/modules`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: 'Module 1: Boundaries', position: 0 }),
      },
      env,
    )
    expect(modRes.status).toBe(201)
    const mod = (await modRes.json()) as { id: string }

    const lessonRes = await api.request(
      `/api/courses/${course.id}/modules/${mod.id}/lessons`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Dependency Rule',
          contentMarkdown: '# Dependencies point inward',
          position: 0,
        }),
      },
      env,
    )
    expect(lessonRes.status).toBe(201)
    const lesson = (await lessonRes.json()) as { id: string }

    const quizRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Boundaries Check',
          questions: [
            {
              prompt: 'Where should Drizzle live?',
              options: ['presentation/', 'infrastructure/', 'domain/'],
              correctIndex: 1,
              explanation: 'Persistence belongs in infrastructure.',
            },
          ],
        }),
      },
      env,
    )
    expect(quizRes.status).toBe(200)

    // 3. Invite a learner to the course
    const invRes = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ courseId: course.id, courseRole: 'student' }),
      },
      env,
    )
    const { token } = (await invRes.json()) as { token: string }

    const acceptRes = await api.request(
      `/api/invites/${token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Learner',
          email: 'learner@learnia.dev',
          password: 'learner-password-123',
        }),
      },
      env,
    )
    expect(acceptRes.status).toBe(201)
    const learnerCookie = acceptRes.headers.get('set-cookie')!.split(';')[0]!

    // 4. Learner lists courses and reads outline + lesson (without quiz answer key)
    const listRes = await api.request(
      '/api/courses',
      { headers: { Cookie: learnerCookie } },
      env,
    )
    expect(listRes.status).toBe(200)
    expect(await listRes.json()).toMatchObject({
      courses: [{ id: course.id, myRole: 'student' }],
    })

    const outlineRes = await api.request(
      `/api/courses/${course.id}`,
      { headers: { Cookie: learnerCookie } },
      env,
    )
    expect(outlineRes.status).toBe(200)
    expect(await outlineRes.json()).toMatchObject({
      myRole: 'student',
      modules: [
        {
          id: mod.id,
          lessons: [{ id: lesson.id, quiz: { title: 'Boundaries Check', questionCount: 1 } }],
        },
      ],
    })

    const studentLessonRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}`,
      { headers: { Cookie: learnerCookie } },
      env,
    )
    expect(studentLessonRes.status).toBe(200)
    const studentLesson = (await studentLessonRes.json()) as {
      quiz: { questions: Array<{ correctIndex?: number }> }
    }
    expect(studentLesson.quiz.questions[0]?.correctIndex).toBeUndefined()

    // 5. Learner cannot create, edit, or delete
    const createDenied = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: learnerCookie },
        body: JSON.stringify({ title: 'Unauthorized' }),
      },
      env,
    )
    expect(createDenied.status).toBe(403)

    const editDenied = await api.request(
      `/api/courses/${course.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: learnerCookie },
        body: JSON.stringify({ title: 'Hacked' }),
      },
      env,
    )
    expect(editDenied.status).toBe(403)

    // 6. Owner deletes course -> 404 afterwards
    const deleteRes = await api.request(
      `/api/courses/${course.id}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    )
    expect(deleteRes.status).toBe(200)

    const afterDelete = await api.request(
      `/api/courses/${course.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(afterDelete.status).toBe(404)
  })

  it('supports coverColor default, create, update, and validation (B4)', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)

    // Default coverColor is ink
    const defaultRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: 'Default Cover' }),
      },
      env,
    )
    expect(defaultRes.status).toBe(201)
    const defaultCourse = (await defaultRes.json()) as {
      id: string
      coverColor: string
    }
    expect(defaultCourse.coverColor).toBe('ink')

    // Explicit coverColor on create
    const mossRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: 'Moss Cover', coverColor: 'moss' }),
      },
      env,
    )
    expect(mossRes.status).toBe(201)
    const mossCourse = (await mossRes.json()) as {
      id: string
      coverColor: string
    }
    expect(mossCourse.coverColor).toBe('moss')

    // Update coverColor via PATCH
    const patchRes = await api.request(
      `/api/courses/${defaultCourse.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ coverColor: 'ocean' }),
      },
      env,
    )
    expect(patchRes.status).toBe(200)
    expect(((await patchRes.json()) as { coverColor: string }).coverColor).toBe(
      'ocean',
    )

    // Returned on GET /api/courses and GET /api/courses/{courseId}
    const listRes = await api.request(
      '/api/courses',
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      courses: Array<{ id: string; coverColor: string }>
    }
    expect(
      listBody.courses.find((c) => c.id === defaultCourse.id)?.coverColor,
    ).toBe('ocean')

    const getRes = await api.request(
      `/api/courses/${defaultCourse.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(getRes.status).toBe(200)
    const getBody = (await getRes.json()) as { course: { coverColor: string } }
    expect(getBody.course.coverColor).toBe('ocean')

    // Invalid coverColor rejected
    const invalidRes = await api.request(
      `/api/courses/${defaultCourse.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ coverColor: 'neon-pink' }),
      },
      env,
    )
    expect(invalidRes.status).toBe(400)
  })

  it('returns canInvite on GET /api/courses/{courseId} for super_admin, owner, editor, and flagged/unflagged students (B5)', async () => {
    const env = createTestEnv()
    const adminCookie = await bootstrapAdmin(env)

    // Invite a creator who owns the course (so super_admin is a non-member viewer)
    const creatorInv = await api.request(
      '/api/invites',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ instanceRole: 'creator' }),
      },
      env,
    )
    const { token: creatorToken } = (await creatorInv.json()) as {
      token: string
    }
    const creatorAccept = await api.request(
      `/api/invites/${creatorToken}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Owner',
          email: 'owner@learnia.dev',
          password: 'password-123456',
        }),
      },
      env,
    )
    const ownerCookie = creatorAccept.headers.get('set-cookie')!.split(';')[0]!

    const courseRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
        body: JSON.stringify({ title: 'Invite Flags Course' }),
      },
      env,
    )
    const { id: courseId } = (await courseRes.json()) as { id: string }

    async function inviteToCourse(
      email: string,
      courseRole: 'editor' | 'student',
      canInvite = false,
    ) {
      const inv = await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
          body: JSON.stringify({ courseId, courseRole, canInvite }),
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

    const editorCookie = await inviteToCourse('editor@learnia.dev', 'editor')
    const plainStudentCookie = await inviteToCourse(
      'plain@learnia.dev',
      'student',
      false,
    )
    const flaggedStudentCookie = await inviteToCourse(
      'flagged@learnia.dev',
      'student',
      true,
    )

    const cases = [
      { label: 'super_admin', cookie: adminCookie, expected: true },
      { label: 'owner', cookie: ownerCookie, expected: true },
      { label: 'editor', cookie: editorCookie, expected: true },
      { label: 'flagged student', cookie: flaggedStudentCookie, expected: true },
      { label: 'plain student', cookie: plainStudentCookie, expected: false },
    ]

    for (const c of cases) {
      const res = await api.request(
        `/api/courses/${courseId}`,
        { headers: { Cookie: c.cookie } },
        env,
      )
      expect(res.status).toBe(200)
      const body = (await res.json()) as { canInvite: boolean }
      expect(body.canInvite, c.label).toBe(c.expected)
    }
  })
})
