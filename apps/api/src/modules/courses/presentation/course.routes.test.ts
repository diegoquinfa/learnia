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
          lessons: [{ id: lesson.id, quiz: { title: 'Boundaries Check' } }],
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
})
