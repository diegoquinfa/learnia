import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Body = Record<string, unknown>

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
    await post('/api/courses', adminCookie, { title: 'Practice Course' }),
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
  const lesson2 = (await json(
    await post(`/api/courses/${course.id}/modules/${mod.id}/lessons`, adminCookie, {
      title: 'Past tense',
      position: 1,
    }),
  )) as { id: string }

  async function inviteAccept(payload: Body, acceptBody: Body) {
    const inv = (await json(await post('/api/invites', adminCookie, payload))) as { token: string }
    const acc = await call(`/api/invites/${inv.token}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(acceptBody),
    })
    return acc.headers.get('set-cookie')!.split(';')[0]!
  }

  const studentCookie = await inviteAccept(
    { courseId: course.id, courseRole: 'student' },
    { name: 'Student', email: 'student@learnia.dev', password: 'password-123456' },
  )
  const outsiderCookie = await inviteAccept(
    { instanceRole: 'learner' },
    { name: 'Outsider', email: 'outsider@learnia.dev', password: 'password-123456' },
  )

  return {
    env,
    call,
    json,
    post,
    adminCookie,
    studentCookie,
    outsiderCookie,
    courseId: course.id,
    lessonId: lesson.id,
    lesson2Id: lesson2.id,
  }
}

const evidencePath = (s: Awaited<ReturnType<typeof setup>>) =>
  `/api/courses/${s.courseId}/lessons/${s.lessonId}/practice/evidence`
const summaryPath = (s: Awaited<ReturnType<typeof setup>>) =>
  `/api/courses/${s.courseId}/lessons/${s.lessonId}/practice/summary`

describe('practice routes', () => {
  it('records scored evidence, deduplicates retries, and excludes unscored feedback from review states', async () => {
    const s = await setup()

    const first = await s.post(evidencePath(s), s.studentCookie, {
      concept: 'third-person agreement',
      sourceEventId: 'evt-1',
      activityMode: 'practice',
      exerciseType: 'gap_fill',
      outcome: 'incorrect',
      hintUsed: false,
    })
    expect(first.status).toBe(200)
    const firstBody = (await first.json()) as Body & { evidence: Body; reviewStates: Body[] }
    expect(firstBody.deduplicated).toBe(false)
    expect(firstBody.evidence).toMatchObject({
      outcome: 'incorrect',
      scored: true,
      concept: 'third-person agreement',
    })
    expect(firstBody.reviewStates).toEqual([
      expect.objectContaining({
        concept: 'third-person agreement',
        state: 'needs_review',
        scoredAttempts: 1,
      }),
    ])

    // Retry of the same source event (even with a different outcome) returns the existing record.
    const retry = await s.post(evidencePath(s), s.studentCookie, {
      concept: 'third-person agreement',
      sourceEventId: 'evt-1',
      exerciseType: 'gap_fill',
      outcome: 'correct',
    })
    const retryBody = (await retry.json()) as typeof firstBody
    expect(retryBody.deduplicated).toBe(true)
    expect(retryBody.evidence.id).toBe(firstBody.evidence.id)
    expect(retryBody.evidence).toMatchObject({ outcome: 'incorrect', scored: true })

    // Unverified open_response feedback is persisted unscored but never changes review state.
    const open = await s.post(evidencePath(s), s.studentCookie, {
      concept: 'third-person agreement',
      sourceEventId: 'evt-2',
      exerciseType: 'open_response',
      outcome: 'unverified',
    })
    const openBody = (await open.json()) as typeof firstBody
    expect(openBody.evidence).toMatchObject({ outcome: 'unverified', scored: false })
    expect(openBody.reviewStates).toEqual([
      expect.objectContaining({ state: 'needs_review', scoredAttempts: 1 }),
    ])

    for (const exerciseType of ['open_response', 'code_exercise', 'flashcard']) {
      const bad = await s.post(evidencePath(s), s.studentCookie, {
        concept: 'third-person agreement',
        sourceEventId: `bad-${exerciseType}`,
        exerciseType,
        outcome: 'correct',
        scored: true,
      })
      expect(bad.status, exerciseType).toBe(400)
    }

    const summary = (await (
      await s.call(summaryPath(s), { headers: { Cookie: s.studentCookie } })
    ).json()) as Body & { evidence: Body[]; reviewStates: Body[] }
    expect(summary.evidence).toHaveLength(2)
    expect(summary.reviewStates).toEqual([
      expect.objectContaining({
        state: 'needs_review',
        scoredAttempts: 1,
        correctAttempts: 0,
        incorrectAttempts: 1,
      }),
    ])

    // A different member of the same course sees none of the student's evidence.
    const adminSummary = (await (
      await s.call(summaryPath(s), { headers: { Cookie: s.adminCookie } })
    ).json()) as typeof summary
    expect(adminSummary.evidence).toEqual([])
    expect(adminSummary.reviewStates).toEqual([])
  })

  it('deduplicates flashcards on retry and deletes only the owner copy', async () => {
    const s = await setup()
    const path = `/api/courses/${s.courseId}/lessons/${s.lessonId}/flashcards`
    const body = {
      sourceEventId: 'card-evt-1',
      front: 'She ___ a doctor.',
      back: 'is',
      concept: 'be verb',
    }

    const first = (await (await s.post(path, s.studentCookie, body)).json()) as Body & {
      flashcard: Body
    }
    expect(first.deduplicated).toBe(false)
    const retry = (await (await s.post(path, s.studentCookie, body)).json()) as typeof first
    expect(retry.deduplicated).toBe(true)
    expect(retry.flashcard.id).toBe(first.flashcard.id)

    const summary = (await (
      await s.call(summaryPath(s), { headers: { Cookie: s.studentCookie } })
    ).json()) as Body & { flashcards: Body[] }
    expect(summary.flashcards).toHaveLength(1)

    // Another course member cannot delete the student's card.
    const forbiddenDelete = await s.call(`${path}/${first.flashcard.id}`, {
      method: 'DELETE',
      headers: { Cookie: s.adminCookie },
    })
    expect(forbiddenDelete.status).toBe(404)

    const deleted = await s.call(`${path}/${first.flashcard.id}`, {
      method: 'DELETE',
      headers: { Cookie: s.studentCookie },
    })
    expect(deleted.status).toBe(200)
    expect(await deleted.json()).toMatchObject({ cardId: first.flashcard.id, deleted: true })

    const after = (await (
      await s.call(summaryPath(s), { headers: { Cookie: s.studentCookie } })
    ).json()) as typeof summary
    expect(after.flashcards).toEqual([])
  })

  it('explicitly appends to notes preserving existing content and deduplicates exact retries', async () => {
    const s = await setup()
    const appendPath = `/api/courses/${s.courseId}/lessons/${s.lessonId}/notes/append`
    const notePath = `/api/courses/${s.courseId}/lessons/${s.lessonId}/note`

    // Nothing exists yet: append creates the note with only the appended text.
    const created = (await (
      await s.post(appendPath, s.studentCookie, { contentMarkdown: 'First appended line.' })
    ).json()) as Body
    expect(created).toMatchObject({ contentMarkdown: 'First appended line.', deduplicated: false })

    // Existing note content is preserved verbatim as a prefix.
    await s.call(notePath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: s.studentCookie },
      body: JSON.stringify({ contentMarkdown: 'Original note text.' }),
    })
    const appended = (await (
      await s.post(appendPath, s.studentCookie, {
        contentMarkdown: 'Tutor tip: she is, they are.',
        sourceEventId: 'note-evt-1',
      })
    ).json()) as Body
    expect(appended.contentMarkdown).toBe('Original note text.\n\nTutor tip: she is, they are.')

    const retry = (await (
      await s.post(appendPath, s.studentCookie, {
        contentMarkdown: 'Tutor tip: she is, they are.',
        sourceEventId: 'note-evt-1',
      })
    ).json()) as Body
    expect(retry).toMatchObject({
      contentMarkdown: 'Original note text.\n\nTutor tip: she is, they are.',
      deduplicated: true,
    })

    // Admin's note for the same lesson is untouched.
    const adminNote = (await (
      await s.call(notePath, { headers: { Cookie: s.adminCookie } })
    ).json()) as Body
    expect(adminNote.contentMarkdown).toBe('')
  })

  it('rejects unauthenticated, non-member, and wrong-lesson requests', async () => {
    const s = await setup()
    const body = {
      concept: 'be verb',
      sourceEventId: 'evt-x',
      exerciseType: 'multiple_choice',
      outcome: 'correct',
    }

    expect((await s.post(evidencePath(s), '', body)).status).toBe(401)
    expect((await s.post(evidencePath(s), s.outsiderCookie, body)).status).toBe(403)
    expect((await s.call(summaryPath(s), { headers: { Cookie: s.outsiderCookie } })).status).toBe(
      403,
    )
    expect(
      (
        await s.post(
          `/api/courses/${s.courseId}/lessons/${s.lessonId}/flashcards`,
          s.outsiderCookie,
          {
            sourceEventId: 'c1',
            front: 'f',
            back: 'b',
            concept: 'be verb',
          },
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await s.post(
          `/api/courses/${s.courseId}/lessons/${s.lessonId}/notes/append`,
          s.outsiderCookie,
          {
            contentMarkdown: 'hi',
          },
        )
      ).status,
    ).toBe(403)

    // A lesson from another course is not found for this courseId.
    const wrongLesson = await s.post(
      `/api/courses/${s.courseId}/lessons/nope-lesson/practice/evidence`,
      s.studentCookie,
      body,
    )
    expect(wrongLesson.status).toBe(404)
  })

  it('does not falsely deduplicate note substrings and rejects cross-lesson sourceEventId reuse', async () => {
    const s = await setup()
    const notePath = `/api/courses/${s.courseId}/lessons/${s.lessonId}/note`
    const appendPath = `/api/courses/${s.courseId}/lessons/${s.lessonId}/notes/append`

    await s.call(notePath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: s.studentCookie },
      body: JSON.stringify({ contentMarkdown: 'This is True indeed.' }),
    })

    const appended = (await (
      await s.post(appendPath, s.studentCookie, {
        contentMarkdown: 'True',
        sourceEventId: 'note-true-1',
      })
    ).json()) as Body
    expect(appended).toMatchObject({
      contentMarkdown: 'This is True indeed.\n\nTrue',
      deduplicated: false,
    })

    const retry = (await (
      await s.post(appendPath, s.studentCookie, {
        contentMarkdown: 'True',
        sourceEventId: 'note-true-1',
      })
    ).json()) as Body
    expect(retry).toMatchObject({
      contentMarkdown: 'This is True indeed.\n\nTrue',
      deduplicated: true,
    })

    // Recording evidence with the same sourceEventId in lesson 2 must not silently return lesson 1's row.
    const first = await s.post(evidencePath(s), s.studentCookie, {
      concept: 'be verb',
      sourceEventId: 'shared-evt',
      exerciseType: 'multiple_choice',
      outcome: 'correct',
    })
    expect(first.status).toBe(200)

    const crossLesson = await s.post(
      `/api/courses/${s.courseId}/lessons/${s.lesson2Id}/practice/evidence`,
      s.studentCookie,
      {
        concept: 'past tense',
        sourceEventId: 'shared-evt',
        exerciseType: 'multiple_choice',
        outcome: 'incorrect',
      },
    )
    expect(crossLesson.status).toBe(409)
  })
})
