import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Env = ReturnType<typeof createTestEnv>
type Thread = {
  id: string
  title: string
  status: string
  messages: { role: string; content: string; position: number }[]
}

async function call(env: Env, method: string, path: string, cookie: string, body?: unknown) {
  return api.request(
    path,
    {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    },
    env,
  )
}

async function setup() {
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
    await call(env, 'POST', '/api/courses', adminCookie, { title: 'Course' })
  ).json()) as { id: string }
  const mod = (await (
    await call(env, 'POST', `/api/courses/${course.id}/modules`, adminCookie, {
      title: 'M1',
      position: 0,
    })
  ).json()) as { id: string }
  const lesson = (await (
    await call(env, 'POST', `/api/courses/${course.id}/modules/${mod.id}/lessons`, adminCookie, {
      title: 'L1',
      position: 0,
    })
  ).json()) as { id: string }

  const invite = (await (
    await call(env, 'POST', '/api/invites', adminCookie, {
      courseId: course.id,
      courseRole: 'student',
    })
  ).json()) as { token: string }
  const acc = await api.request(
    `/api/invites/${invite.token}/accept`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Learner',
        email: 'learner@learnia.dev',
        password: 'password-123456',
      }),
    },
    env,
  )
  const learnerCookie = acc.headers.get('set-cookie')!.split(';')[0]!
  const base = `/api/courses/${course.id}/lessons/${lesson.id}/tutor/thread`
  return { env, adminCookie, learnerCookie, base, courseId: course.id, lessonId: lesson.id }
}

describe('tutor thread routes', () => {
  it('resumes lazily-created threads in order, resets without touching memories, and isolates owners', async () => {
    const s = await setup()

    // No thread yet: null, and no inference involved in reading it.
    const empty = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(empty.thread).toBeNull()

    // Memory enabled with one preference, to prove reset preserves it.
    await call(s.env, 'PATCH', '/api/memory/settings', s.learnerCookie, { memoryEnabled: true })
    await call(s.env, 'POST', '/api/memory', s.learnerCookie, {
      scope: 'learner',
      kind: 'preference',
      topicKey: 'learning/method',
      content: 'Prefers exercises first in all my courses',
      captureMode: 'manual',
      sourceEventId: 'evt-thread-1',
    })

    const appended = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      messages: [
        { role: 'user', content: 'Why is she a doctor?' },
        { role: 'assistant', content: 'Because "she is" agrees with she.' },
      ],
    })
    expect(appended.status).toBe(201)
    const appendedBody = (await appended.json()) as { thread: Thread }
    expect(appendedBody.thread.messages.map((m) => m.position)).toEqual([0, 1])

    // Resume: same active thread, ordered messages.
    const resumed = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread
    }
    expect(resumed.thread.id).toBe(appendedBody.thread.id)
    expect(resumed.thread.messages.map((m) => m.content)).toEqual([
      'Why is she a doctor?',
      'Because "she is" agrees with she.',
    ])

    // Appending a single message keeps order and position.
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      role: 'user',
      content: 'And they are?',
    })
    const resumed2 = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread
    }
    expect(resumed2.thread.messages).toHaveLength(3)
    expect(resumed2.thread.messages[2]).toMatchObject({ content: 'And they are?', position: 2 })

    // Owner isolation: admin (course owner, different user) sees no learner thread.
    const adminView = (await (await call(s.env, 'GET', s.base, s.adminCookie)).json()) as {
      thread: Thread | null
    }
    expect(adminView.thread).toBeNull()

    // Reset archives the active thread; a fresh GET is empty/null.
    const reset = await call(s.env, 'POST', `${s.base}/reset`, s.learnerCookie)
    expect(reset.status).toBe(200)
    const afterReset = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(afterReset.thread).toBeNull()

    // Memories survive the reset untouched.
    const memories = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.learnerCookie)
    ).json()) as { memories: unknown[] }
    expect(memories.memories).toHaveLength(1)

    // A new message lazily starts a fresh thread, distinct from the archived one.
    const fresh = (await (
      await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
        messages: [{ role: 'user', content: 'New question' }],
      })
    ).json()) as { thread: Thread }
    expect(fresh.thread.id).not.toBe(appendedBody.thread.id)
    expect(fresh.thread.messages.map((m) => m.content)).toEqual(['New question'])
  })

  it('rejects non-members and unknown lessons', async () => {
    const s = await setup()
    const stranger = await call(s.env, 'GET', s.base, '')
    expect(stranger.status).toBe(401)
    const wrongLesson = `/api/courses/${s.courseId}/lessons/nope/tutor/thread`
    const res = await call(s.env, 'GET', wrongLesson, s.learnerCookie)
    expect(res.status).toBe(404)
  })
})
