import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Env = ReturnType<typeof createTestEnv>
type Thread = {
  id: string
  status: string
  messages: { role: string; content: string; position: number }[]
  hasMore?: boolean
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
  return {
    env,
    adminCookie,
    learnerCookie,
    base: `/api/courses/${course.id}/lessons/${lesson.id}/tutor/thread`,
  }
}

describe('tutor thread concurrency and paging contracts', () => {
  it('rejects reused turnId and role with different content instead of silently dropping it', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    const first = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [
        { role: 'user', content: 'Original question', turnId: 't1' },
        { role: 'assistant', content: 'Original answer', turnId: 't1' },
      ],
    })
    expect(first.status).toBe(201)

    const retry = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [
        { role: 'user', content: 'Original question', turnId: 't1' },
        { role: 'assistant', content: 'Original answer', turnId: 't1' },
      ],
    })
    expect(retry.status).toBe(201)

    const conflict = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [
        { role: 'user', content: 'Different question', turnId: 't1' },
        { role: 'user', content: 'Should not persist', turnId: 't2' },
      ],
    })
    expect(conflict.status).toBe(409)
    expect(await conflict.json()).toMatchObject({ error: { params: { reason: 'turn_conflict' } } })

    const { thread } = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread
    }
    expect(thread.messages.map((m) => m.content)).toEqual(['Original question', 'Original answer'])
  })

  it('pages archived threads by threadId for the owner without leaking across learners', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: Array.from({ length: 4 }, (_, i) => ({ role: 'user', content: `m${i}` })),
    })
    const reset = await call(s.env, 'POST', `${s.base}/reset?threadId=${threadId}`, s.learnerCookie)
    expect(reset.status).toBe(200)

    const page1 = (await (
      await call(s.env, 'GET', `${s.base}?threadId=${threadId}&limit=2`, s.learnerCookie)
    ).json()) as { thread: Thread | null }
    expect(page1.thread?.status).toBe('archived')
    expect(page1.thread?.messages.map((m) => m.content)).toEqual(['m2', 'm3'])
    expect(page1.thread?.hasMore).toBe(true)

    const page2 = (await (
      await call(s.env, 'GET', `${s.base}?threadId=${threadId}&limit=2&before=2`, s.learnerCookie)
    ).json()) as { thread: Thread | null }
    expect(page2.thread?.messages.map((m) => m.content)).toEqual(['m0', 'm1'])
    expect(page2.thread?.hasMore).toBe(false)

    const adminView = (await (
      await call(s.env, 'GET', `${s.base}?threadId=${threadId}`, s.adminCookie)
    ).json()) as { thread: Thread | null }
    expect(adminView.thread).toBeNull()
  })

  it('keeps a delayed delete-history retry from wiping a newer active conversation', async () => {
    const s = await setup()
    const oldId = crypto.randomUUID()
    const freshId = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: oldId,
      messages: [{ role: 'user', content: 'Old' }],
    })
    expect(
      (await call(s.env, 'DELETE', `${s.base}/history?threadId=${oldId}`, s.learnerCookie)).status,
    ).toBe(200)
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId: freshId,
      messages: [{ role: 'user', content: 'Fresh' }],
    })

    const retryDelete = await call(
      s.env,
      'DELETE',
      `${s.base}/history?threadId=${oldId}`,
      s.learnerCookie,
    )
    expect(retryDelete.status).toBe(200)
    expect(await retryDelete.json()).toEqual({ deleted: 0 })

    const { thread } = (await (await call(s.env, 'GET', s.base, s.learnerCookie)).json()) as {
      thread: Thread | null
    }
    expect(thread?.id).toBe(freshId)
    expect(thread?.messages.map((m) => m.content)).toEqual(['Fresh'])
  })

  it('determines append success atomically inside the batch even if reset wins immediately after', async () => {
    const s = await setup()
    const threadId = crypto.randomUUID()
    await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [{ role: 'user', content: 'First', turnId: 't1' }],
    })

    const originalBatch = s.env.DB.batch.bind(s.env.DB)
    let archiveOnce = true
    s.env.DB.batch = (async (statements: Parameters<typeof originalBatch>[0]) => {
      const result = await originalBatch(statements)
      if (archiveOnce) {
        archiveOnce = false
        await s.env.DB.prepare("UPDATE tutor_threads SET status = 'archived' WHERE id = ?")
          .bind(threadId)
          .run()
      }
      return result
    }) as typeof s.env.DB.batch

    const res = await call(s.env, 'POST', `${s.base}/messages`, s.learnerCookie, {
      threadId,
      messages: [{ role: 'user', content: 'Committed before reset', turnId: 't2' }],
    })
    expect(res.status).toBe(201)
    const body = (await res.json()) as { thread: Thread }
    expect(body.thread.messages.map((m) => m.content)).toEqual(['First', 'Committed before reset'])
  })
})
