import { createDb, schema } from '@learnia/db'
import { expect, it } from 'vitest'
import { call, registerThroughInvite, signUpAdmin } from '../../../test-utils/api-client'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Overview = {
  courses: Array<{ id: string; lessonsDone: boolean[] }>
  activity: Array<{ kind: string; at: string }>
  review: Array<{ courseId: string; lessonId: string; title: string; score: number }>
}

it('reports which lessons are done, recent activity and quizzes to review, only for the caller', async () => {
  const env = createTestEnv()
  const db = createDb(env.DB)
  const admin = await signUpAdmin(env)
  const student = await registerThroughInvite(env, admin, 'student')
  const { body: course } = await call<{ id: string }>(env, admin, 'POST', '/courses', {
    title: 'A1',
  })
  const { body: mod } = await call<{ id: string }>(
    env,
    admin,
    'POST',
    `/courses/${course.id}/modules`,
    { title: 'Basics' },
  )
  const lessonIds: string[] = []
  for (const title of ['One', 'Two', 'Three']) {
    const { body } = await call<{ id: string }>(
      env,
      admin,
      'POST',
      `/courses/${course.id}/modules/${mod.id}/lessons`,
      { title },
    )
    lessonIds.push(body.id)
  }

  const day = 24 * 60 * 60 * 1000
  const ago = (days: number) => new Date(Date.now() - days * day)
  const done = (userId: string, lesson: number, at: Date) => ({
    userId,
    lessonId: lessonIds[lesson]!,
    completed: true,
    completedAt: at,
    updatedAt: at,
  })
  await db
    .insert(schema.lessonProgress)
    .values([
      done(admin.id, 0, ago(200)),
      done(admin.id, 2, ago(3)),
      done(student.id, 1, ago(1)),
      { ...done(admin.id, 1, ago(2)), completed: false, completedAt: null },
    ])
  await db.insert(schema.quizzes).values(
    ['improved', 'slipped'].map((id, index) => ({
      id,
      lessonId: lessonIds[index]!,
      title: id,
      createdAt: ago(9),
    })),
  )
  const attempt = (userId: string, quizId: string, score: number, at: Date) => ({
    id: crypto.randomUUID(),
    userId,
    quizId,
    score,
    maxScore: 3,
    answersJson: '[]',
    createdAt: at,
  })
  // Newest first, so the latest attempt is not simply the last row.
  await db
    .insert(schema.quizAttempts)
    .values([
      attempt(admin.id, 'improved', 3, ago(4)),
      attempt(admin.id, 'improved', 1, ago(5)),
      attempt(admin.id, 'slipped', 2, ago(6)),
      attempt(admin.id, 'slipped', 3, ago(7)),
      attempt(student.id, 'improved', 0, ago(1)),
    ])

  const { body } = await call<Overview>(env, admin, 'GET', '/learning/overview')

  expect(body.courses[0]!.lessonsDone).toEqual([true, false, true])
  // The completion from 200 days ago is outside the window.
  expect(body.activity.map((event) => event.kind).toSorted()).toEqual([
    'lesson',
    'quiz',
    'quiz',
    'quiz',
    'quiz',
  ])
  expect(body.review).toEqual([
    { courseId: course.id, lessonId: lessonIds[1], title: 'slipped', score: 2, maxScore: 3 },
  ])

  const progress = await call<{ quizScores: unknown[] }>(
    env,
    admin,
    'GET',
    `/courses/${course.id}/progress`,
  )
  expect(progress.body.quizScores).toHaveLength(2)
  expect(progress.body.quizScores).toEqual(
    expect.arrayContaining([
      { lessonId: lessonIds[0], score: 3, maxScore: 3 },
      { lessonId: lessonIds[1], score: 2, maxScore: 3 },
    ]),
  )

  const stranger = await call<Overview>(env, student, 'GET', '/learning/overview')
  expect(stranger.body).toEqual({ courses: [], activity: [], review: [] })
})
