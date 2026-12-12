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

  it('joins simultaneous first appends into one thread and stores each turn once', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    const turn = (turnId: string, text: string) => ({
      threadId,
      messages: [
        { role: 'user', content: text, turnId },
        { role: 'assistant', content: `Answer to ${text}`, turnId },
      ],
    })
    const results = await Promise.all([
      call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, turn('u1', 'First')),
      call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, turn('u1', 'First')),
      call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, turn('u2', 'Second')),
    ])
    expect(results.map((r) => r.status)).toEqual([201, 201, 201])
    const { thread } = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread
    }
    expect(thread.id).toBe(threadId)
    expect(thread.messages.map((m) => m.position)).toEqual([0, 1, 2, 3])
    expect(thread.messages.filter((m) => m.content === 'First')).toHaveLength(1)
  })

  it('rejects a late append for a reset or never-saved conversation without touching the fresh one', async () => {
    const s = await setup()
    const old = crypto.randomUUID()
    const unsaved = crypto.randomUUID()
    const fresh = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: old,
      messages: [{ role: 'user', content: 'Old', turnId: 'u1' }],
    })
    expect(
      (await call(s.env, 'POST', `${s.base}/reset?threadId=${old}`, s.learnerCookie)).status,
    ).toBe(200)
    // A conversation whose first append is still in flight is retired by its own reset.
    expect(
      (await call(s.env, 'POST', `${s.base}/reset?threadId=${unsaved}`, s.learnerCookie)).status,
    ).toBe(200)
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: fresh,
      messages: [{ role: 'user', content: 'Fresh', turnId: 'u2' }],
    })
    for (const stale of [old, unsaved]) {
      const late = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
        threadId: stale,
        messages: [{ role: 'user', content: 'Late', turnId: 'u3' }],
      })
      expect(late.status).toBe(409)
      expect(await late.json()).toMatchObject({ error: { params: { reason: 'thread_stale' } } })
    }
    const { thread } = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread
    }
    expect(thread.id).toBe(fresh)
    expect(thread.messages.map((m) => m.content)).toEqual(['Fresh'])
  })

  it('reads history in bounded pages, newest first page in order', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: Array.from({ length: 5 }, (_, i) => ({ role: 'user', content: `m${i}` })),
    })
    const page = (await (
      await call(s.env, 'GET', `${s.base}?limit=2`, s.learnerCookie)
    ).json()) as {
      thread: Thread & { hasMore: boolean }
    }
    expect(page.thread.messages.map((m) => m.content)).toEqual(['m3', 'm4'])
    expect(page.thread.hasMore).toBe(true)
    const earlier = (await (
      await call(s.env, 'GET', `${s.base}?limit=2&before=3`, s.learnerCookie)
    ).json()) as { thread: Thread & { hasMore: boolean } }
    expect(earlier.thread.messages.map((m) => m.content)).toEqual(['m1', 'm2'])
    const first = (await (
      await call(s.env, 'GET', `${s.base}?limit=2&before=1`, s.learnerCookie)
    ).json()) as { thread: Thread & { hasMore: boolean } }
    expect(first.thread.messages.map((m) => m.content)).toEqual(['m0'])
    expect(first.thread.hasMore).toBe(false)
  })

  it('deletes all lesson history independently of memories, and late appends cannot revive it', async () => {
    const s = await setup()
    await call(s.env, 'PATCH', '/api/memory/settings', s.learnerCookie, { memoryEnabled: true })
    await call(s.env, 'POST', '/api/memory', s.learnerCookie, {
      scope: 'learner',
      kind: 'preference',
      topicKey: 'learning/method',
      content: 'Prefers exercises first',
      captureMode: 'manual',
    })
    const archived = crypto.randomUUID()
    const active = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: archived,
      messages: [{ role: 'user', content: 'One' }],
    })
    await call(s.env, 'POST', `${s.base}/reset?threadId=${archived}`, s.learnerCookie)
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: active,
      messages: [{ role: 'user', content: 'Two' }],
    })
    // Another learner's thread in the same lesson is never touched.
    await call(s.env, 'POST', `${s.base}/messages`, s.adminCookie, {
      messages: [{ role: 'user', content: 'Admin' }],
    })

    const deleted = await call(
      s.env,
      'DELETE',
      `${s.base}/history?threadId=${active}`,
      s.learnerCookie,
    )
    expect(deleted.status).toBe(200)
    expect(await deleted.json()).toEqual({ deleted: 2 })
    const after = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(after.thread).toBeNull()
    const late = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: active,
      messages: [{ role: 'user', content: 'Late' }],
    })
    expect(late.status).toBe(409)
    const memories = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.learnerCookie)
    ).json()) as { memories: unknown[] }
    expect(memories.memories).toHaveLength(1)
    const admin = (await (await call(s.env, 'GET', s.base, s.adminCookie)).json()) as {
      thread: Thread
    }
    expect(admin.thread.messages.map((m) => m.content)).toEqual(['Admin'])
  })

  it('rejects a thread id owned by another learner', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.adminCookie, {
      threadId,
      messages: [{ role: 'user', content: 'Admin' }],
    })
    const res = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [{ role: 'user', content: 'Hijack' }],
    })
    expect(res.status).toBe(409)
    const admin = (await (await call(s.env, 'GET', s.base, s.adminCookie)).json()) as {
      thread: Thread
    }
    expect(admin.thread.messages.map((m) => m.content)).toEqual(['Admin'])
  })

  it('names the winning thread when two first opens race, but never revives it once reset', async () => {
    const s = await setup()
    const [a, b] = [crypto.randomUUID(), crypto.randomUUID()]
    const append = (threadId: string, content: string) =>
      call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
        threadId,
        messages: [{ role: 'user', content, turnId: content }],
      })
    expect((await append(a, 'From A')).status).toBe(201)
    const lost = await append(b, 'From B')
    expect(lost.status).toBe(409)
    expect(await lost.json()).toMatchObject({
      error: { params: { reason: 'thread_conflict', activeThreadId: a } },
    })
    // The losing tab joins the winner explicitly.
    expect((await append(a, 'From B')).status).toBe(201)
    await call(s.env, 'POST', `${s.base}/reset?threadId=${a}`, s.learnerCookie)
    const revived = await append(a, 'Late')
    expect(revived.status).toBe(409)
    expect(await revived.json()).toMatchObject({ error: { params: { reason: 'thread_stale' } } })
    const after = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(after.thread).toBeNull()
    expect((await append(b, 'Fresh')).status).toBe(201)
    // A delayed reset from a different tab may only retire its original thread.
    await call(s.env, 'POST', `${s.base}/reset?threadId=${a}`, s.learnerCookie)
    const current = await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()
    expect(current).toMatchObject({ thread: { id: b } })
  })

  it('keeps every retired id rejected across repeated resets and deletions', async () => {
    const s = await setup()
    const [x, y, z] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    const append = (threadId: string) =>
      call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
        threadId,
        messages: [{ role: 'user', content: 'Late' }],
      })
    await append(x)
    await call(s.env, 'POST', `${s.base}/reset?threadId=${x}`, s.learnerCookie)
    await call(s.env, 'POST', `${s.base}/reset?threadId=${y}`, s.learnerCookie)
    await call(s.env, 'DELETE', `${s.base}/history?threadId=${z}`, s.learnerCookie)
    await call(s.env, 'DELETE', `${s.base}/history`, s.learnerCookie)
    for (const id of [x, y, z]) expect((await append(id)).status).toBe(409)
    const after = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(after.thread).toBeNull()
  })

  it('cannot archive, delete or retire another learner’s thread by its id', async () => {
    const s = await setup()
    const theirs = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.adminCookie, {
      threadId: theirs,
      messages: [{ role: 'user', content: 'Admin' }],
    })
    await call(s.env, 'POST', `${s.base}/reset?threadId=${theirs}`, s.learnerCookie)
    await call(s.env, 'DELETE', `${s.base}/history?threadId=${theirs}`, s.learnerCookie)
    expect(
      (
        await call(s.env, 'POST', `${s.base}/messages`, s.adminCookie, {
          threadId: theirs,
          messages: [{ role: 'user', content: 'Still mine' }],
        })
      ).status,
    ).toBe(201)
    const admin = (await (await call(s.env, 'GET', s.base, s.adminCookie)).json()) as {
      thread: Thread
    }
    expect(admin.thread.id).toBe(theirs)
    expect(admin.thread.messages.map((m) => m.content)).toEqual(['Admin', 'Still mine'])
  })

  it('lists earlier conversations newest first, readable by id, and only the learner’s own', async () => {
    const s = await setup()
    type Listed = { id: string; preview: string | null; messageCount: number; createdAt: string }
    const history = async (cookie: string) =>
      (await (await call(s.env, 'GET', `${s.base}/history`, cookie)).json()) as {
        threads: Listed[]
      }
    const converse = async (threadId: string, question: string) => {
      const res = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
        threadId,
        messages: [
          { role: 'user', content: question },
          { role: 'assistant', content: `Answer to ${question}` },
        ],
      })
      expect(res.status).toBe(201)
    }
    const first = crypto.randomUUID()
    const second = crypto.randomUUID()
    const current = crypto.randomUUID()
    expect((await history(s.learnerCookie)).threads).toEqual([])

    await converse(first, 'Why "I am"?')
    await call(s.env, 'POST', `${s.base}/reset?threadId=${first}`, s.learnerCookie)
    await converse(second, 'And "she is"?')
    await call(s.env, 'POST', `${s.base}/reset?threadId=${second}`, s.learnerCookie)
    // A reset with no turns leaves an empty retired row: never listed.
    await call(s.env, 'POST', `${s.base}/reset?threadId=${crypto.randomUUID()}`, s.learnerCookie)
    await converse(current, 'What about "they are"?')

    // The active conversation is the one on screen, not history.
    const listed = (await history(s.learnerCookie)).threads
    expect(listed.map(({ id }) => id)).toEqual([second, first])
    expect(listed.map(({ preview }) => preview)).toEqual(['And "she is"?', 'Why "I am"?'])
    expect(listed.map(({ messageCount }) => messageCount)).toEqual([2, 2])

    // An earlier conversation opens read-only by its id.
    const opened = (await (
      await call(s.env, 'GET', `${s.base}?threadId=${first}`, s.learnerCookie)
    ).json()) as { thread: Thread }
    expect(opened.thread.status).toBe('archived')
    expect(opened.thread.messages.map((m) => m.content)).toEqual([
      'Why "I am"?',
      'Answer to Why "I am"?',
    ])

    // Another member of the course sees none of it.
    expect((await history(s.adminCookie)).threads).toEqual([])

    // Deleting the lesson history empties the list.
    await call(s.env, 'DELETE', `${s.base}/history?threadId=${current}`, s.learnerCookie)
    expect((await history(s.learnerCookie)).threads).toEqual([])
  })

  it('rejects non-members and unknown lessons', async () => {
    const s = await setup()
    const stranger = await call(s.env, 'GET', s.base, '')
    expect(stranger.status).toBe(401)
    expect((await call(s.env, 'GET', `${s.base}/history`, '')).status).toBe(401)
    const wrongLesson = `/api/courses/${s.courseId}/lessons/nope/tutor/thread`
    const res = await call(s.env, 'GET', wrongLesson, s.learnerCookie)
    expect(res.status).toBe(404)
  })
})
