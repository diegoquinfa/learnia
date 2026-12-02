import { createDb, eq, schema } from '@learnia/db'
import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createLearniaMcpServer } from '../../mcp/presentation/mcp.routes'

describe('quiz attempts persisted results integration (B9)', () => {
  it('stores graded results snapshot on HTTP and MCP submit, preserves them after quiz edits, returns null for legacy rows, and isolates attempts per user', async () => {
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
          body: JSON.stringify({ title: 'Snapshot Course' }),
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

    const quizRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Original Quiz',
          questions: [
            {
              prompt: 'Original prompt?',
              options: ['Alpha', 'Beta'],
              correctIndex: 1,
              explanation: 'Beta is right.',
            },
          ],
        }),
      },
      env,
    )
    expect(quizRes.status).toBe(200)
    const quiz = (await quizRes.json()) as {
      id: string
      questions: Array<{ id: string }>
    }

    // Invite student
    const inv = (await (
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
    const studentAcc = await api.request(
      `/api/invites/${inv.token}/accept`,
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
    const studentCookie = studentAcc.headers.get('set-cookie')!.split(';')[0]!
    const { userId: studentId } = (await studentAcc.json()) as {
      userId: string
    }

    // 1. Insert a legacy attempt row with results_json = NULL
    const db = createDb(env.DB)
    await db.insert(schema.quizAttempts).values({
      id: 'legacy-attempt-1',
      userId: studentId,
      quizId: quiz.id,
      score: 1,
      maxScore: 1,
      answersJson: JSON.stringify([1]),
      createdAt: new Date(Date.now() - 60_000),
    })

    // 2. Student submits an attempt via HTTP
    const submitRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz/attempts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: studentCookie },
        body: JSON.stringify({ answers: [0] }),
      },
      env,
    )
    expect(submitRes.status).toBe(201)
    const { attemptId: httpAttemptId } = (await submitRes.json()) as {
      attemptId: string
    }

    // 3. Student submits an attempt via MCP submit_quiz_attempt
    const studentMcp = createLearniaMcpServer(env.DB, {
      id: studentId,
      instanceRole: 'learner',
    })
    const mcpRes = await studentMcp.handle(
      new Request('http://localhost:3000/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'submit_quiz_attempt',
            arguments: {
              courseId: course.id,
              lessonId: lesson.id,
              answers: [1],
            },
          },
        }),
      }),
    )
    expect(mcpRes.status).toBe(200)
    const mcpText = await mcpRes.text()
    const mcpLine = mcpText.split('\n').find((l) => l.startsWith('data: '))
    const mcpRpc = JSON.parse(mcpLine ? mcpLine.slice(6) : mcpText)
    const { attemptId: mcpAttemptId } = JSON.parse(
      mcpRpc.result.content[0].text,
    ) as { attemptId: string }

    // 4. Admin edits the quiz completely AFTER those attempts
    const editRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          title: 'Edited Quiz',
          questions: [
            {
              prompt: 'Completely different prompt?',
              options: ['X', 'Y', 'Z'],
              correctIndex: 2,
              explanation: 'Z is now right.',
            },
          ],
        }),
      },
      env,
    )
    expect(editRes.status).toBe(200)

    // 5. Student reads own attempts -> past snapshots unchanged, legacy row has results: null
    const listRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz/attempts`,
      { headers: { Cookie: studentCookie } },
      env,
    )
    expect(listRes.status).toBe(200)
    const { attempts } = (await listRes.json()) as {
      attempts: Array<{
        id: string
        results: Array<{
          questionId: string
          prompt: string
          options: string[]
          selectedIndex: number
          correctIndex: number
          correct: boolean
          explanation: string
        }> | null
      }>
    }

    const legacy = attempts.find((a) => a.id === 'legacy-attempt-1')
    const httpAttempt = attempts.find((a) => a.id === httpAttemptId)
    const mcpAttempt = attempts.find((a) => a.id === mcpAttemptId)

    expect(legacy?.results).toBeNull()
    expect(httpAttempt?.results).toEqual([
      {
        questionId: quiz.questions[0]!.id,
        prompt: 'Original prompt?',
        options: ['Alpha', 'Beta'],
        selectedIndex: 0,
        correctIndex: 1,
        correct: false,
        explanation: 'Beta is right.',
      },
    ])
    expect(mcpAttempt?.results).toEqual([
      {
        questionId: quiz.questions[0]!.id,
        prompt: 'Original prompt?',
        options: ['Alpha', 'Beta'],
        selectedIndex: 1,
        correctIndex: 1,
        correct: true,
        explanation: 'Beta is right.',
      },
    ])

    // 6. Nobody (even super_admin / course owner) reads another user's attempts
    const adminListRes = await api.request(
      `/api/courses/${course.id}/lessons/${lesson.id}/quiz/attempts`,
      { headers: { Cookie: adminCookie } },
      env,
    )
    expect(adminListRes.status).toBe(200)
    expect(await adminListRes.json()).toEqual({ attempts: [] })

    // Sanity: verify DB actually has 3 student rows while admin saw 0
    const allRows = await db
      .select()
      .from(schema.quizAttempts)
      .where(eq(schema.quizAttempts.quizId, quiz.id))
    expect(allRows).toHaveLength(3)
  })
})
