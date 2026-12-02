import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

describe('learning integration (progress, quiz attempts, notes, per-user isolation)', () => {
  it('tracks independent progress, quiz attempts, and notes per user while blocking non-members', async () => {
    const env = createTestEnv()

    // 1. Bootstrap admin & author a 2-lesson course with a quiz
    const adminSignUp = await api.request(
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
    const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Rust Basics' }),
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
          body: JSON.stringify({ title: 'Ownership', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson1 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Moves', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson2 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Borrowing', position: 1 }),
        },
        env,
      )
    ).json()) as { id: string }

    await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Moves Quiz',
          questions: [
            {
              prompt: 'Does String implement Copy?',
              options: ['Yes', 'No'],
              correctIndex: 1,
              explanation: 'String owns heap memory.',
            },
          ],
        }),
      },
      env,
    )

    // 2. Invite student A to the course and register outsider B via instance invite
    const courseInv = (await (
      await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ courseId: course.id, courseRole: 'student' }),
        },
        env,
      )
    ).json()) as { token: string }

    const studentSignUp = await api.request(
      `/api/invites/${courseInv.token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Student A',
          email: 'student-a@learnia.dev',
          password: 'student-password-123',
        }),
      },
      env,
    )
    const studentCookie = studentSignUp.headers.get('set-cookie')!.split(';')[0]!

    const instInv = (await (
      await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ instanceRole: 'learner' }),
        },
        env,
      )
    ).json()) as { token: string }

    const outsiderSignUp = await api.request(
      `/api/invites/${instInv.token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Outsider B',
          email: 'outsider@learnia.dev',
          password: 'outsider-password-123',
        }),
      },
      env,
    )
    const outsiderCookie = outsiderSignUp.headers
      .get('set-cookie')!
      .split(';')[0]!

    // 3. Student A completes lesson1, passes quiz, and saves a personal note
    const progSet = await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/progress`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ completed: true }),
      },
      env,
    )
    expect(progSet.status).toBe(200)

    const progGet = await api.request(
      `/api/courses/${course.id}/progress`,
      { headers: { Cookie: studentCookie } },
      env,
    )
    expect(progGet.status).toBe(200)
    expect(await progGet.json()).toMatchObject({
      completedCount: 1,
      totalLessons: 2,
      percentage: 50,
      completedLessonIds: [lesson1.id],
      nextLessonId: lesson2.id,
    })

    const attemptRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/quiz/attempts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ answers: [1] }),
      },
      env,
    )
    expect(attemptRes.status).toBe(201)
    expect(await attemptRes.json()).toMatchObject({
      score: 1,
      maxScore: 1,
      percentage: 100,
      results: [{ correct: true, explanation: 'String owns heap memory.' }],
    })

    await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/note`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ contentMarkdown: 'Remember move semantics!' }),
      },
      env,
    )

    // 4. Admin's learning state is completely isolated from Student A's
    const adminProg = await api.request(
      `/api/courses/${course.id}/progress`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(await adminProg.json()).toMatchObject({
      completedCount: 0,
      percentage: 0,
      nextLessonId: lesson1.id,
    })

    const adminNote = await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/note`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(await adminNote.json()).toMatchObject({
      contentMarkdown: '',
      updatedAt: null,
    })

    // 5. Outsider B (not a member) is rejected with 403
    const outsiderRes = await api.request(
      `/api/courses/${course.id}/progress`,
      { headers: { Cookie: outsiderCookie } },
      env,
    )
    expect(outsiderRes.status).toBe(403)
  })
})
