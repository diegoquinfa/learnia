import { createDb, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

describe('D1 100-bound-parameter limit compliance', () => {
  it('handles a 120-lesson course across outline, progress, and learning overview without exceeding 100 bound params', async () => {
    const env = createTestEnv()

    const adminRes = await api.request(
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
    expect(adminRes.status).toBe(200)
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    const courseRes = await api.request(
      '/api/courses',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: 'Large Course 120+' }),
      },
      env,
    )
    expect(courseRes.status).toBe(201)
    const { id: courseId } = (await courseRes.json()) as { id: string }

    // Seed 6 modules x 21 lessons = 126 lessons directly (staying under 100 params per insert)
    const db = createDb(env.DB)
    const now = new Date()
    let firstLessonId = ''
    for (let m = 0; m < 6; m++) {
      const moduleId = `mod-${m}`
      await db.insert(schema.modules).values({
        id: moduleId,
        courseId,
        title: `Module ${m}`,
        position: m,
        createdAt: now,
      })
      for (let l = 0; l < 21; l++) {
        const lessonId = `lesson-${m}-${l}`
        if (m === 0 && l === 0) firstLessonId = lessonId
        await db.insert(schema.lessons).values({
          id: lessonId,
          moduleId,
          title: `Lesson ${m}.${l}`,
          contentMarkdown: '# Content',
          position: l,
          createdAt: now,
          updatedAt: now,
        })
      }
    }

    // Complete first lesson so progress + activity exist
    const markRes = await api.request(
      `/api/courses/${courseId}/lessons/${firstLessonId}/progress`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ completed: true }),
      },
      env,
    )
    expect(markRes.status).toBe(200)

    // 1. Course outline
    const outlineRes = await api.request(
      `/api/courses/${courseId}`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(outlineRes.status).toBe(200)
    const outline = (await outlineRes.json()) as {
      modules: Array<{ lessons: Array<{ id: string }> }>
    }
    const totalOutlineLessons = outline.modules.reduce(
      (sum, mod) => sum + mod.lessons.length,
      0,
    )
    expect(totalOutlineLessons).toBe(126)

    // 2. Course progress
    const progressRes = await api.request(
      `/api/courses/${courseId}/progress`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(progressRes.status).toBe(200)
    const progress = (await progressRes.json()) as {
      totalLessons: number
      completedCount: number
      next: { kind: string; lessonId: string; title: string } | null
    }
    expect(progress.totalLessons).toBe(126)
    expect(progress.completedCount).toBe(1)
    expect(progress.next).toEqual({
      kind: 'lesson',
      lessonId: 'lesson-0-1',
      title: 'Lesson 0.1',
    })

    // 3. Learning overview
    const overviewRes = await api.request(
      '/api/learning/overview',
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(overviewRes.status).toBe(200)
    const overview = (await overviewRes.json()) as {
      courses: Array<{
        id: string
        totalLessons: number
        completedCount: number
        lastActivityAt: string | null
      }>
    }
    expect(overview.courses).toHaveLength(1)
    expect(overview.courses[0]).toMatchObject({
      id: courseId,
      totalLessons: 126,
      completedCount: 1,
    })
    expect(overview.courses[0]!.lastActivityAt).toEqual(expect.any(String))
  })

  it('upserts a 50-question quiz atomically without exceeding 100 bound params', async () => {
    const env = createTestEnv()

    const adminRes = await api.request(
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
    const adminCookie = adminRes.headers.get('set-cookie')!.split(';')[0]!

    const course = (await (
      await api.request(
        '/api/courses',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ title: 'Big Quiz Course' }),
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

    const questions = Array.from({ length: 50 }, (_, i) => ({
      prompt: `Question ${i + 1}`,
      options: ['A', 'B', 'C'],
      correctIndex: i % 3,
      explanation: `Explanation ${i + 1}`,
    }))

    const upsertRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: '50-Question Exam', questions }),
      },
      env,
    )
    expect(upsertRes.status).toBe(200)
    const quiz = (await upsertRes.json()) as {
      title: string
      questions: Array<{ prompt: string; position: number }>
    }
    expect(quiz.title).toBe('50-Question Exam')
    expect(quiz.questions).toHaveLength(50)
    expect(quiz.questions[49]?.prompt).toBe('Question 50')

    // Re-upserting (update path) also works atomically
    const updateRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ title: '50-Question Exam v2', questions }),
      },
      env,
    )
    expect(updateRes.status).toBe(200)

    const detailRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(detailRes.status).toBe(200)
    const detail = (await detailRes.json()) as {
      quiz: { title: string; questions: unknown[] }
    }
    expect(detail.quiz.title).toBe('50-Question Exam v2')
    expect(detail.quiz.questions).toHaveLength(50)
  })
})
