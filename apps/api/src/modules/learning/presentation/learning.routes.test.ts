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

  it('returns attemptedQuizLessonIds and outline-ordered next item (lesson -> quiz -> lesson -> null) on progress (B7)', async () => {
    const env = createTestEnv()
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

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Outline Order Course' }),
        },
        env,
      )
    ).json()) as { id: string }

    // Create module 2 first (position 1), then module 1 (position 0) to verify outline ordering
    const mod2 = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Module 2', position: 1 }),
        },
        env,
      )
    ).json()) as { id: string }

    const mod1 = (await (
      await api.request(
        `/api/courses/${course.id}/modules`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Module 1', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson2 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod2.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Second Lesson', position: 0 }),
        },
        env,
      )
    ).json()) as { id: string }

    const lesson1 = (await (
      await api.request(
        `/api/courses/${course.id}/modules/${mod1.id}/lessons`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'First Lesson', position: 0 }),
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
          title: 'First Quiz',
          questions: [
            { prompt: '1+1?', options: ['1', '2'], correctIndex: 1 },
          ],
        }),
      },
      env,
    )

    // 1. Before any progress -> next is First Lesson
    const p1 = (await (
      await api.request(
        `/api/courses/${course.id}/progress`,
        { headers: { Cookie: adminCookie } },
        env,
      )
    ).json()) as {
      attemptedQuizLessonIds: string[]
      next: { kind: string; lessonId: string; title: string } | null
      nextLessonId: string | null
    }
    expect(p1.attemptedQuizLessonIds).toEqual([])
    expect(p1.nextLessonId).toBe(lesson1.id)
    expect(p1.next).toEqual({
      kind: 'lesson',
      lessonId: lesson1.id,
      title: 'First Lesson',
    })

    // 2. Complete First Lesson -> next is First Quiz (while nextLessonId is Second Lesson)
    await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/progress`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ completed: true }),
      },
      env,
    )
    const p2 = (await (
      await api.request(
        `/api/courses/${course.id}/progress`,
        { headers: { Cookie: adminCookie } },
        env,
      )
    ).json()) as typeof p1
    expect(p2.attemptedQuizLessonIds).toEqual([])
    expect(p2.nextLessonId).toBe(lesson2.id)
    expect(p2.next).toEqual({
      kind: 'quiz',
      lessonId: lesson1.id,
      title: 'First Quiz',
    })

    // 3. Attempt First Quiz -> attemptedQuizLessonIds includes lesson1, next is Second Lesson
    await api.request(
      `/api/courses/${course.id}/lessons/${lesson1.id}/quiz/attempts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ answers: [1] }),
      },
      env,
    )
    const p3 = (await (
      await api.request(
        `/api/courses/${course.id}/progress`,
        { headers: { Cookie: adminCookie } },
        env,
      )
    ).json()) as typeof p1
    expect(p3.attemptedQuizLessonIds).toEqual([lesson1.id])
    expect(p3.next).toEqual({
      kind: 'lesson',
      lessonId: lesson2.id,
      title: 'Second Lesson',
    })

    // 4. Complete Second Lesson -> next is null
    await api.request(
      `/api/courses/${course.id}/lessons/${lesson2.id}/progress`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ completed: true }),
      },
      env,
    )
    const p4 = (await (
      await api.request(
        `/api/courses/${course.id}/progress`,
        { headers: { Cookie: adminCookie } },
        env,
      )
    ).json()) as typeof p1
    expect(p4.attemptedQuizLessonIds).toEqual([lesson1.id])
    expect(p4.nextLessonId).toBeNull()
    expect(p4.next).toBeNull()
  })

  it('serves GET /api/learning/overview scoped to caller memberships, ordered by lastActivityAt desc with nulls last (B8)', async () => {
    const env = createTestEnv()

    expect((await api.request('/api/learning/overview', {}, env)).status).toBe(
      401,
    )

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

    async function createCourseWithLesson(
      cookie: string,
      title: string,
      coverColor: string,
    ) {
      const course = (await (
        await api.request(
          '/api/courses',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookie },
            body: JSON.stringify({
              title,
              description: `${title} desc`,
              coverColor,
            }),
          },
          env,
        )
      ).json()) as { id: string }

      const mod = (await (
        await api.request(
          `/api/courses/${course.id}/modules`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: cookie },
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
            headers: { 'Content-Type': 'application/json', Cookie: cookie },
            body: JSON.stringify({ title: `${title} L1`, position: 0 }),
          },
          env,
        )
      ).json()) as { id: string }

      return { courseId: course.id, lessonId: lesson.id }
    }

    const courseA = await createCourseWithLesson(adminCookie, 'Course A', 'sand')
    const courseB = await createCourseWithLesson(adminCookie, 'Course B', 'moss')
    const courseC = await createCourseWithLesson(adminCookie, 'Course C', 'ocean')

    // Invite a student to A, B, and C (not a 4th private course D)
    await createCourseWithLesson(adminCookie, 'Course D', 'clay')

    const invA = (await (
      await api.request(
        '/api/invites',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            courseId: courseA.courseId,
            courseRole: 'student',
          }),
        },
        env,
      )
    ).json()) as { token: string }

    const studentAccept = await api.request(
      `/api/invites/${invA.token}/accept`,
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
    const studentCookie = studentAccept.headers.get('set-cookie')!.split(';')[0]!

    for (const cId of [courseB.courseId, courseC.courseId]) {
      const inv = (await (
        await api.request(
          '/api/invites',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
            body: JSON.stringify({ courseId: cId, courseRole: 'student' }),
          },
          env,
        )
      ).json()) as { token: string }
      await api.request(
        `/api/invites/${inv.token}/accept`,
        { method: 'POST', headers: { Cookie: studentCookie } },
        env,
      )
    }

    // Activity on Course B first, then later on Course C; Course A has no activity
    await api.request(
      `/api/courses/${courseB.courseId}/lessons/${courseB.lessonId}/progress`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ completed: true }),
      },
      env,
    )
    await new Promise((r) => setTimeout(r, 10))
    await api.request(
      `/api/courses/${courseC.courseId}/lessons/${courseC.lessonId}/note`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ contentMarkdown: 'Recent note' }),
      },
      env,
    )

    const overviewRes = await api.request(
      '/api/learning/overview',
      { headers: { Cookie: studentCookie } },
      env,
    )
    expect(overviewRes.status).toBe(200)
    const overview = (await overviewRes.json()) as {
      courses: Array<{
        id: string
        title: string
        description: string
        coverColor: string
        myRole: string
        completedCount: number
        totalLessons: number
        next: { kind: string; lessonId: string; title: string } | null
        lastActivityAt: string | null
      }>
    }

    expect(overview.courses.map((c) => c.id)).toEqual([
      courseC.courseId,
      courseB.courseId,
      courseA.courseId,
    ])
    expect(overview.courses[0]).toMatchObject({
      id: courseC.courseId,
      title: 'Course C',
      description: 'Course C desc',
      coverColor: 'ocean',
      myRole: 'student',
      completedCount: 0,
      totalLessons: 1,
      next: {
        kind: 'lesson',
        lessonId: courseC.lessonId,
        title: 'Course C L1',
      },
    })
    expect(overview.courses[0]!.lastActivityAt).toEqual(expect.any(String))
    expect(overview.courses[1]).toMatchObject({
      id: courseB.courseId,
      coverColor: 'moss',
      completedCount: 1,
      totalLessons: 1,
      next: null,
    })
    expect(overview.courses[1]!.lastActivityAt).toEqual(expect.any(String))
    expect(overview.courses[2]).toMatchObject({
      id: courseA.courseId,
      coverColor: 'sand',
      completedCount: 0,
      totalLessons: 1,
      lastActivityAt: null,
    })
  })
})
