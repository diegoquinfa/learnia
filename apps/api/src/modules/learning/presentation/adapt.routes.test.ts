import { createDb, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Body = Record<string, unknown>
type Plan = {
  nextRecommendation: Body | null
  dueItems: Body[]
  skippedItems: Body[]
  hasSufficientEvidence: boolean
}

const json = async (res: Response) => (await res.json()) as Body

async function setup() {
  const env = createTestEnv()
  const call = async (path: string, init: RequestInit = {}) => api.request(path, init, env)
  const post = (path: string, cookie: string, body: Body) =>
    call(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    })

  const adminSignUp = await post('/api/auth/sign-up/email', '', {
    name: 'Admin',
    email: 'admin@learnia.dev',
    password: 'password-123456',
  })
  const adminCookie = adminSignUp.headers.get('set-cookie')!.split(';')[0]!

  const course = (await json(
    await post('/api/courses', adminCookie, { title: 'Adapt Course' }),
  )) as { id: string }
  const mod = (await json(
    await post(`/api/courses/${course.id}/modules`, adminCookie, { title: 'M1', position: 0 }),
  )) as { id: string }
  const lesson = (await json(
    await post(`/api/courses/${course.id}/modules/${mod.id}/lessons`, adminCookie, {
      title: 'Present tense',
      position: 0,
    }),
  )) as { id: string }
  const otherCourse = (await json(
    await post('/api/courses', adminCookie, { title: 'Other Course' }),
  )) as { id: string }
  const otherMod = (await json(
    await post(`/api/courses/${otherCourse.id}/modules`, adminCookie, {
      title: 'M1',
      position: 0,
    }),
  )) as { id: string }
  const otherLesson = (await json(
    await post(`/api/courses/${otherCourse.id}/modules/${otherMod.id}/lessons`, adminCookie, {
      title: 'Foreign lesson',
      position: 0,
    }),
  )) as { id: string }

  async function inviteAccept(payload: Body, acceptBody: Body) {
    const inv = (await json(await post('/api/invites', adminCookie, payload))) as { token: string }
    const acc = await call(`/api/invites/${inv.token}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(acceptBody),
    })
    const cookie = acc.headers.get('set-cookie')!.split(';')[0]!
    const { userId } = (await acc.json()) as { userId: string }
    return { cookie, userId }
  }

  const student = await inviteAccept(
    { courseId: course.id, courseRole: 'student' },
    { name: 'Student', email: 'student@learnia.dev', password: 'password-123456' },
  )
  const learnerB = await inviteAccept(
    { courseId: course.id, courseRole: 'student' },
    { name: 'Learner B', email: 'learner-b@learnia.dev', password: 'password-123456' },
  )
  const outsider = await inviteAccept(
    { instanceRole: 'learner' },
    { name: 'Outsider', email: 'outsider@learnia.dev', password: 'password-123456' },
  )

  const evidence = (path: string, cookie: string, body: Body) =>
    post(`/api/courses/${course.id}/lessons/${lesson.id}/practice/evidence`, cookie, body)
  const plan = async (cookie: string, query = '') =>
    (await json(
      await call(`/api/courses/${course.id}/adapt/plan${query}`, { headers: { Cookie: cookie } }),
    )) as unknown as Plan
  const skipPath = `/api/courses/${course.id}/adapt/skip`

  async function insertEvidence(input: {
    id: string
    concept: string
    outcome: 'correct' | 'incorrect'
    hintUsed?: boolean
    daysAgo: number
  }) {
    const db = createDb(env.DB)
    await db.insert(schema.practiceEvidence).values({
      id: input.id,
      userId: student.userId,
      courseId: course.id,
      lessonId: lesson.id,
      concept: input.concept,
      sourceEventId: input.id,
      activityMode: 'review',
      exerciseType: 'gap_fill',
      outcome: input.outcome,
      hintUsed: input.hintUsed ?? false,
      scored: true,
      createdAt: new Date(Date.now() - input.daysAgo * 86_400_000),
    })
  }

  return {
    env,
    call,
    post,
    adminCookie,
    studentCookie: student.cookie,
    studentId: student.userId,
    learnerBCookie: learnerB.cookie,
    outsiderCookie: outsider.cookie,
    courseId: course.id,
    lessonId: lesson.id,
    otherLessonId: otherLesson.id,
    evidence,
    plan,
    skipPath,
    insertEvidence,
  }
}

describe('adapt routes', () => {
  it('offers a diagnostic on a fresh lesson and on unverified-only feedback, without claiming mastery', async () => {
    const s = await setup()

    const fresh = await s.plan(s.studentCookie, `?lessonId=${s.lessonId}`)
    expect(fresh.hasSufficientEvidence).toBe(false)
    expect(fresh.nextRecommendation).toMatchObject({
      concept: 'Present tense',
      kind: 'diagnostic',
      reasonCode: 'insufficient_evidence',
    })
    expect(JSON.stringify(fresh)).not.toContain('mastered')

    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-unverified',
      exerciseType: 'open_response',
      outcome: 'unverified',
    })
    const unverified = await s.plan(s.studentCookie, `?lessonId=${s.lessonId}`)
    expect(unverified.hasSufficientEvidence).toBe(false)
    expect(unverified.nextRecommendation).toMatchObject({
      kind: 'diagnostic',
      reasonCode: 'insufficient_evidence',
    })
    expect(JSON.stringify(unverified)).not.toContain('mastered')
  })

  it('routes an incorrect attempt to foundational targeted review, then a later unaided correct attempt changes the recommendation', async () => {
    const s = await setup()

    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-mistake',
      exerciseType: 'gap_fill',
      outcome: 'incorrect',
      hintUsed: false,
    })
    const atMistake = await s.plan(s.studentCookie)
    expect(atMistake.hasSufficientEvidence).toBe(true)
    expect(atMistake.nextRecommendation).toMatchObject({
      concept: 'be verb',
      kind: 'targeted_review',
      difficulty: 'foundational',
      reasonCode: 'recent_mistake',
    })

    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-unaided',
      exerciseType: 'gap_fill',
      outcome: 'correct',
      hintUsed: false,
    })
    const afterSuccess = await s.plan(s.studentCookie)
    expect(afterSuccess.nextRecommendation).not.toMatchObject({ kind: 'targeted_review' })
    expect(afterSuccess.dueItems).toEqual([])
  })

  it('advances to spaced review then stretch after later unaided successes', async () => {
    const s = await setup()
    await s.insertEvidence({ id: 'ev-mistake', concept: 'be verb', outcome: 'incorrect', daysAgo: 10 })
    await s.insertEvidence({ id: 'ev-ok-1', concept: 'be verb', outcome: 'correct', daysAgo: 5 })

    const spaced = await s.plan(s.studentCookie)
    expect(spaced.nextRecommendation).toMatchObject({
      concept: 'be verb',
      kind: 'spaced_review',
      difficulty: 'standard',
      reasonCode: 'spaced_due',
      unaidedStreak: 1,
    })

    await s.insertEvidence({ id: 'ev-ok-2', concept: 'be verb', outcome: 'correct', daysAgo: 4 })
    const stretch = await s.plan(s.studentCookie)
    expect(stretch.nextRecommendation).toMatchObject({
      concept: 'be verb',
      kind: 'progressive_challenge',
      difficulty: 'stretch',
      reasonCode: 'ready_for_stretch',
      unaidedStreak: 2,
    })
  })

  it('suppresses a skipped concept into skippedItems without deleting evidence, and DELETE restores it', async () => {
    const s = await setup()
    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-mistake-2',
      exerciseType: 'gap_fill',
      outcome: 'incorrect',
    })

    const skippedRes = await s.post(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      lessonId: s.lessonId,
    })
    expect(skippedRes.status).toBe(200)
    const skipped = (await skippedRes.json()) as unknown as Plan
    expect(skipped.skippedItems).toEqual([
      expect.objectContaining({ concept: 'be verb', userId: s.studentId, courseId: s.courseId }),
    ])
    expect(skipped.dueItems).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ concept: 'be verb' })]),
    )

    // Evidence is untouched by the skip.
    const summary = (await json(
      await s.call(`/api/courses/${s.courseId}/lessons/${s.lessonId}/practice/summary`, {
        headers: { Cookie: s.studentCookie },
      }),
    )) as Body & { evidence: Body[] }
    expect(summary.evidence).toHaveLength(1)

    const restoredRes = await s.call(
      `${s.skipPath}?concept=${encodeURIComponent('be verb')}&lessonId=${s.lessonId}`,
      { method: 'DELETE', headers: { Cookie: s.studentCookie } },
    )
    expect(restoredRes.status).toBe(200)
    const restored = (await restoredRes.json()) as unknown as Plan
    expect(restored.skippedItems).toEqual([])
    expect(restored.dueItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ concept: 'be verb', kind: 'targeted_review' }),
      ]),
    )
  })

  it('rejects non-members, foreign lessons, unauthenticated and invalid skip durations', async () => {
    const s = await setup()

    expect(
      (await s.call(`/api/courses/${s.courseId}/adapt/plan`, {
        headers: { Cookie: s.outsiderCookie },
      })).status,
    ).toBe(403)
    expect((await s.post(s.skipPath, s.outsiderCookie, { concept: 'be verb' })).status).toBe(403)
    expect((await s.call(`/api/courses/${s.courseId}/adapt/plan`, { headers: {} })).status).toBe(401)
    expect(
      (
        await s.call(`/api/courses/${s.courseId}/adapt/plan?lessonId=${s.otherLessonId}`, {
          headers: { Cookie: s.studentCookie },
        })
      ).status,
    ).toBe(404)
    expect(
      (
        await s.post(s.skipPath, s.studentCookie, {
          concept: 'be verb',
          lessonId: s.otherLessonId,
        })
      ).status,
    ).toBe(404)
    expect(
      (await s.post(s.skipPath, s.studentCookie, { concept: 'be verb', durationHours: 0 })).status,
    ).toBe(400)
    expect(
      (await s.post(s.skipPath, s.studentCookie, { concept: 'be verb', durationHours: 721 })).status,
    ).toBe(400)
    expect((await s.call(s.skipPath, { method: 'DELETE', headers: { Cookie: s.studentCookie } })).status).toBe(400)
  })

  it('isolates learners: learner B skips and evidence never affect learner A', async () => {
    const s = await setup()
    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-a-mistake',
      exerciseType: 'gap_fill',
      outcome: 'incorrect',
    })

    const bPlan = await s.plan(s.learnerBCookie)
    expect(bPlan.hasSufficientEvidence).toBe(false)
    expect(bPlan.dueItems).toEqual([])

    await s.post(s.skipPath, s.learnerBCookie, { concept: 'be verb' })
    const aPlan = await s.plan(s.studentCookie)
    expect(aPlan.skippedItems).toEqual([])
    expect(aPlan.nextRecommendation).toMatchObject({
      concept: 'be verb',
      kind: 'targeted_review',
    })

    const bAfterSkip = await s.plan(s.learnerBCookie)
    expect(bAfterSkip.skippedItems).toEqual([
      expect.objectContaining({ concept: 'be verb' }),
    ])
  })

  it('does not emit a phantom lesson-title diagnostic once a lesson has scored evidence, scopes skippedItems to the lesson, and matches skips case-insensitively', async () => {
    const s = await setup()
    const secondLesson = (await json(
      await s.post(
        `/api/courses/${s.courseId}/modules/${
          ((
            await json(
              await s.call(`/api/courses/${s.courseId}`, {
                headers: { Cookie: s.adminCookie },
              }),
            )
          ) as { modules: { id: string }[] }).modules[0]!.id
        }/lessons`,
        s.adminCookie,
        { title: 'Past tense', position: 1 },
      ),
    )) as { id: string }

    await s.evidence(s.skipPath, s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'evt-lesson-unaided',
      exerciseType: 'gap_fill',
      outcome: 'correct',
      hintUsed: false,
    })

    // With lessonId set and scored evidence caught up, lesson title must NOT appear as a phantom diagnostic.
    const caughtUp = await s.plan(s.studentCookie, `?lessonId=${s.lessonId}`)
    expect(caughtUp.hasSufficientEvidence).toBe(true)
    expect(caughtUp.dueItems).toEqual([])
    expect(caughtUp.nextRecommendation).toBeNull()

    // Skip with different casing in lesson 1, verify it does not leak into lesson 2's skippedItems,
    // and restore it using lowercase.
    await s.post(s.skipPath, s.studentCookie, {
      concept: '  BE   VERB ',
      lessonId: s.lessonId,
    })
    const lesson1Plan = await s.plan(s.studentCookie, `?lessonId=${s.lessonId}`)
    expect(lesson1Plan.skippedItems).toHaveLength(1)

    const lesson2Plan = await s.plan(s.studentCookie, `?lessonId=${secondLesson.id}`)
    expect(lesson2Plan.skippedItems).toEqual([])

    const restoredRes = await s.call(
      `${s.skipPath}?concept=${encodeURIComponent('be verb')}&lessonId=${s.lessonId}`,
      { method: 'DELETE', headers: { Cookie: s.studentCookie } },
    )
    expect(restoredRes.status).toBe(200)
    const restored = (await restoredRes.json()) as unknown as Plan
    expect(restored.skippedItems).toEqual([])
  })
})
