import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createMemoryService } from '../application/memory.service'

type Env = ReturnType<typeof createTestEnv>
type Json = Record<string, unknown>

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
  const makeCourse = async (title: string) => {
    const course = (await (
      await call(env, 'POST', '/api/courses', adminCookie, { title })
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
    return { courseId: course.id, lessonId: lesson.id }
  }
  const c1 = await makeCourse('Course 1')
  const c2 = await makeCourse('Course 2')

  const inviteLearner = async (email: string) => {
    const inv = (await (
      await call(env, 'POST', '/api/invites', adminCookie, {
        courseId: c1.courseId,
        courseRole: 'student',
      })
    ).json()) as { token: string }
    const acc = await api.request(
      `/api/invites/${inv.token}/accept`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: email, email, password: 'password-123456' }),
      },
      env,
    )
    return {
      cookie: acc.headers.get('set-cookie')!.split(';')[0]!,
      userId: ((await acc.clone().json()) as { userId: string }).userId,
    }
  }
  const learner = await inviteLearner('learner@learnia.dev')
  const other = await inviteLearner('other@learnia.dev')
  return { env, adminCookie, learner, other, ...c1, course2Id: c2.courseId, lesson2Id: c2.lessonId }
}

const enable = (env: Env, cookie: string) =>
  call(env, 'PATCH', '/api/memory/settings', cookie, {
    memoryEnabled: true,
    automaticCaptureEnabled: true,
    recallEnabled: true,
  })

const prefBody = (over: Json = {}) => ({
  scope: 'learner',
  kind: 'preference',
  topicKey: 'learning/method',
  content: 'Prefers exercises first in all my courses',
  captureMode: 'manual',
  ...over,
})

describe('memory routes', () => {
  it('defaults settings and rejects writes while paused; inspection and tutoring still work', async () => {
    const s = await setup()
    const settings = (await (
      await call(s.env, 'GET', '/api/memory/settings', s.learner.cookie)
    ).json()) as Json
    expect(settings).toEqual({
      memoryEnabled: false,
      automaticCaptureEnabled: false,
      recallEnabled: true,
    })

    // Paused (default): write rejected, nothing stored.
    const paused = await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    expect(paused.status).toBe(403)

    await enable(s.env, s.learner.cookie)
    const created = await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    expect(created.status).toBe(201)

    // Pause again: writes rejected, list still inspects, recall empty, tutoring not blocked.
    await call(s.env, 'PATCH', '/api/memory/settings', s.learner.cookie, {
      memoryEnabled: false,
    })
    const paused2 = await call(
      s.env,
      'POST',
      '/api/memory',
      s.learner.cookie,
      prefBody({ content: 'Prefers videos first', sourceEventId: 'evt-paused' }),
    )
    expect(paused2.status).toBe(403)
    const list = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.learner.cookie)
    ).json()) as { memories: Json[] }
    expect(list.memories).toHaveLength(1)

    const recall = await createMemoryService(s.env.DB!).recall({
      userId: s.learner.userId,
      courseId: s.courseId,
      question: 'exercises',
    })
    expect(recall.preferences).toEqual([])

    const chat = await call(s.env, 'POST', '/api/ai/chat', s.learner.cookie, {
      mode: 'tutor',
      courseId: s.courseId,
      lessonId: s.lessonId,
      messages: [{ role: 'user', content: 'Explain this' }],
    })
    // Reaches the (unconfigured) provider stage instead of being blocked by paused memory.
    expect(chat.status).toBe(400)
    expect(await chat.json()).toMatchObject({ error: { code: 'AI_NOT_CONFIGURED' } })
  })

  it('isolates owners, applies course-over-learner precedence, and clears only the course', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ sourceEventId: 'e1' }))
    const coursePref = (await (
      await call(
        s.env,
        'POST',
        '/api/memory',
        s.learner.cookie,
        prefBody({
          scope: 'course',
          courseId: s.courseId,
          content: 'Prefers explanations first in this course',
          sourceEventId: 'e2',
        }),
      )
    ).json()) as Json
    expect(coursePref).toMatchObject({ scope: 'course', revision: 1 })

    const service = createMemoryService(s.env.DB!)
    const inCourse = await service.recall({
      userId: s.learner.userId,
      courseId: s.courseId,
      question: 'how to start',
    })
    expect(inCourse.preferences).toMatchObject([
      { content: 'Prefers explanations first in this course', source: 'course' },
    ])
    const inOtherCourse = await service.recall({
      userId: s.learner.userId,
      courseId: s.course2Id,
      question: 'how to start',
    })
    expect(inOtherCourse.preferences).toMatchObject([
      { content: 'Prefers exercises first in all my courses', source: 'learner' },
    ])

    // Owner isolation: other learner sees nothing and cannot address the record.
    const otherList = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.other.cookie)
    ).json()) as { memories: Json[] }
    expect(otherList.memories).toEqual([])
    const otherPatch = await call(
      s.env,
      'PATCH',
      `/api/memory/${String(coursePref.id)}`,
      s.other.cookie,
      { content: 'Hijacked preference', expectedRevision: 1 },
    )
    expect(otherPatch.status).toBe(404)
    const otherRecall = await service.recall({
      userId: s.other.userId,
      courseId: s.courseId,
      question: 'exercises',
    })
    expect(otherRecall.preferences).toEqual([])

    // Non-member course scope is rejected for the other learner on course 2 via list.
    const forbiddenList = await call(
      s.env,
      'GET',
      `/api/memory?scope=course&courseId=${s.course2Id}`,
      s.learner.cookie,
    )
    expect(forbiddenList.status).toBe(403)

    // Clear course preserves learner-wide memory.
    const cleared = (await (
      await call(s.env, 'DELETE', `/api/memory/courses/${s.courseId}`, s.learner.cookie)
    ).json()) as Json
    expect(cleared).toMatchObject({ deleted: true, cleared: 1 })
    const after = await service.recall({
      userId: s.learner.userId,
      courseId: s.courseId,
      question: 'how to start',
    })
    expect(after.preferences).toMatchObject([
      { content: 'Prefers exercises first in all my courses', source: 'learner' },
    ])
  })

  it('deduplicates by sourceEventId, bumps revision on upsert, and guards edit/undo with 409', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const first = (await (
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ sourceEventId: 'evt-1' }))
    ).json()) as Json
    const replay = await call(
      s.env,
      'POST',
      '/api/memory',
      s.learner.cookie,
      prefBody({ sourceEventId: 'evt-1', content: 'Prefers exercises first (retry wording)' }),
    )
    expect(replay.status).toBe(200)
    expect(((await replay.json()) as Json).id).toBe(first.id)
    const list1 = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.learner.cookie)
    ).json()) as { memories: Json[] }
    expect(list1.memories).toHaveLength(1)

    // Upsert same preference topic with a new event: revision bumps, still one record.
    const updated = (await (
      await call(
        s.env,
        'POST',
        '/api/memory',
        s.learner.cookie,
        prefBody({ content: 'Prefers short exercises first', sourceEventId: 'evt-2' }),
      )
    ).json()) as Json
    expect(updated).toMatchObject({ id: first.id, revision: 2, content: 'Prefers short exercises first' })

    // Stale revision edit -> 409, newer data untouched.
    const stale = await call(
      s.env,
      'PATCH',
      `/api/memory/${String(first.id)}`,
      s.learner.cookie,
      { content: 'Stale overwrite', expectedRevision: 1 },
    )
    expect(stale.status).toBe(409)
    const edited = (await (
      await call(s.env, 'PATCH', `/api/memory/${String(first.id)}`, s.learner.cookie, {
        content: 'Prefers mixed exercises first',
        expectedRevision: 2,
      })
    ).json()) as Json
    expect(edited).toMatchObject({ revision: 3, content: 'Prefers mixed exercises first' })

    // Undo with stale revision -> 409; with current revision restores previous content.
    const staleUndo = await call(s.env, 'POST', `/api/memory/${String(first.id)}/undo`, s.learner.cookie, {
      expectedRevision: 2,
    })
    expect(staleUndo.status).toBe(409)
    const undone = (await (
      await call(s.env, 'POST', `/api/memory/${String(first.id)}/undo`, s.learner.cookie, {
        expectedRevision: 3,
      })
    ).json()) as { record: Json }
    expect(undone.record).toMatchObject({
      revision: 4,
      content: 'Prefers short exercises first',
    })
  })

  it('undoes a creation, rejects secrets, and forget purges revisions', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const secret = await call(
      s.env,
      'POST',
      '/api/memory',
      s.learner.cookie,
      prefBody({ content: 'My password is hunter2 for this site', sourceEventId: 'evt-secret' }),
    )
    expect(secret.status).toBe(400)

    const created = (await (
      await call(
        s.env,
        'POST',
        '/api/memory',
        s.learner.cookie,
        prefBody({ topicKey: 'examples/style', content: 'Likes football examples', sourceEventId: 'evt-3' }),
      )
    ).json()) as Json
    const undone = (await (
      await call(s.env, 'POST', `/api/memory/${String(created.id)}/undo`, s.learner.cookie, {
        expectedRevision: 1,
      })
    ).json()) as { record: unknown }
    expect(undone.record).toBeNull()
    const listAfterUndo = (await (
      await call(s.env, 'GET', '/api/memory?scope=learner', s.learner.cookie)
    ).json()) as { memories: Json[] }
    expect(listAfterUndo.memories).toEqual([])

    const second = (await (
      await call(
        s.env,
        'POST',
        '/api/memory',
        s.learner.cookie,
        prefBody({ topicKey: 'examples/style', content: 'Likes tennis examples', sourceEventId: 'evt-4' }),
      )
    ).json()) as Json
    const del = await call(s.env, 'DELETE', `/api/memory/${String(second.id)}`, s.learner.cookie)
    expect(del.status).toBe(200)
    const row = await s.env
      .DB!.prepare('SELECT COUNT(*) AS c FROM memory_revisions WHERE memory_id = ?')
      .bind(String(second.id))
      .first<{ c: number }>()
    expect(row?.c).toBe(0)
    const again = await call(s.env, 'DELETE', `/api/memory/${String(second.id)}`, s.learner.cookie)
    expect(again.status).toBe(404)
  })
})
