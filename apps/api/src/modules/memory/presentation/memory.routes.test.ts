import { describe, expect, it } from 'vitest'
import { call, setup, type Env } from './memory.fixture'
import { createMemoryService } from '../application/memory.service'

type Json = Record<string, unknown>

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
    const forbiddenClear = await call(
      s.env,
      'DELETE',
      `/api/memory/courses/${s.course2Id}`,
      s.learner.cookie,
    )
    expect(forbiddenClear.status).toBe(403)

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

const listLearner = async (env: Env, cookie: string) =>
  ((await (await call(env, 'GET', '/api/memory?scope=learner', cookie)).json()) as {
    memories: Json[]
  }).memories

const revisionCount = async (env: Env, memoryId: unknown) =>
  (await env
    .DB!.prepare('SELECT COUNT(*) AS c FROM memory_revisions WHERE memory_id = ?')
    .bind(String(memoryId))
    .first<{ c: number }>())?.c

/** Commits a rival write just before the request's first statement matching `pattern`. */
function raceBefore(env: Env, pattern: RegExp, rivalSql: string): Env {
  const db = env.DB!
  let fired = false
  const prepare = (query: string) => {
    if (!fired && pattern.test(query.trim())) {
      fired = true
      void db.exec(rivalSql.replace(/\s+/g, ' '))
    }
    return db.prepare(query)
  }
  return { ...env, DB: { ...db, prepare, batch: db.batch, exec: db.exec } as typeof db }
}

describe('memory integrity', () => {
  it('keeps one active preference per topic when a competing save lands first', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const raced = raceBefore(
      s.env,
      /^insert into "memories"/i,
      `INSERT INTO memories (id, user_id, scope, kind, topic_key, content, capture_mode, status, revision, created_at, updated_at)
       VALUES ('rival', '${s.learner.userId}', 'learner', 'preference', 'learning/method', 'Answer in English', 'manual', 'active', 1, 0, 0)`,
    )
    const res = await call(raced, 'POST', '/api/memory', s.learner.cookie, prefBody({ content: 'Answer in Spanish' }))
    expect(res.status).toBe(409)
    expect(await listLearner(s.env, s.learner.cookie)).toMatchObject([{ id: 'rival', content: 'Answer in English' }])
  })

  it('replays a source event once, even when racing or after a newer update', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const raced = raceBefore(
      s.env,
      /^insert into "memories"/i,
      `INSERT INTO memories (id, user_id, scope, kind, topic_key, content, capture_mode, status, source_event_id, revision, created_at, updated_at)
       VALUES ('first', '${s.learner.userId}', 'learner', 'preference', 'learning/method', 'Prefers A', 'manual', 'active', 'evt-1', 1, 0, 0)`,
    )
    const replay1 = await call(raced, 'POST', '/api/memory', s.learner.cookie, prefBody({ sourceEventId: 'evt-1' }))
    expect(replay1.status).toBe(200)
    expect(await replay1.json()).toMatchObject({ id: 'first', content: 'Prefers A' })

    await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ content: 'Prefers B', sourceEventId: 'evt-2' }))
    await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ content: 'Prefers C', sourceEventId: 'evt-3' }))
    const replay2 = await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ content: 'Prefers B', sourceEventId: 'evt-2' }))
    expect(replay2.status).toBe(200)
    expect(await replay2.json()).toMatchObject({ id: 'first', content: 'Prefers C', revision: 3 })
  })

  it('rejects an edit or undo whose revision changed after it was read', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const created = (await (
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    ).json()) as Json
    const path = `/api/memory/${String(created.id)}`
    const rival = `UPDATE memories SET content = 'Rival edit', revision = revision + 1 WHERE id = '${String(created.id)}'`
    const edit = await call(raceBefore(s.env, /^update "memories"/i, rival), 'PATCH', path, s.learner.cookie, {
      content: 'Prefers videos',
      expectedRevision: 1,
    })
    expect(edit.status).toBe(409)
    expect((await call(s.env, 'PATCH', path, s.learner.cookie, { content: 'Prefers books', expectedRevision: 2 })).status).toBe(200)
    const undo = await call(raceBefore(s.env, /^update "memories"/i, rival), 'POST', `${path}/undo`, s.learner.cookie, {
      expectedRevision: 3,
    })
    expect(undo.status).toBe(409)
    expect(await listLearner(s.env, s.learner.cookie)).toMatchObject([{ content: 'Rival edit', revision: 4 }])
    expect(await revisionCount(s.env, created.id)).toBe(2)
  })

  it('leaves the memory unchanged when its history write fails', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const created = (await (
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    ).json()) as Json
    await s.env.DB!.exec(
      "CREATE TRIGGER fail_history BEFORE INSERT ON memory_revisions BEGIN SELECT RAISE(ABORT, 'history down'); END",
    )
    const res = await call(s.env, 'PATCH', `/api/memory/${String(created.id)}`, s.learner.cookie, {
      content: 'Prefers videos',
      expectedRevision: 1,
    })
    expect(res.status).toBe(500)
    await s.env.DB!.exec('DROP TRIGGER fail_history')
    expect(await listLearner(s.env, s.learner.cookie)).toMatchObject([
      { content: 'Prefers exercises first in all my courses', revision: 1 },
    ])
  })

  it('bounds history while undo keeps working', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const created = (await (
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    ).json()) as Json
    const path = `/api/memory/${String(created.id)}`
    for (let revision = 1; revision <= 25; revision++) {
      const res = await call(s.env, 'PATCH', path, s.learner.cookie, {
        content: `Prefers variant ${revision}`,
        expectedRevision: revision,
      })
      expect(res.status).toBe(200)
    }
    expect(await revisionCount(s.env, created.id)).toBe(20)
    const undone = (await (
      await call(s.env, 'POST', `${path}/undo`, s.learner.cookie, { expectedRevision: 26 })
    ).json()) as { record: Json }
    expect(undone.record).toMatchObject({ content: 'Prefers variant 24', revision: 27 })
  })

  it('clears course memories atomically', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    for (const topicKey of ['learning/pace', 'learning/style']) {
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ scope: 'course', courseId: s.courseId, topicKey }))
    }
    await s.env.DB!.exec(
      "CREATE TRIGGER fail_clear BEFORE DELETE ON memories WHEN OLD.topic_key = 'learning/style' BEGIN SELECT RAISE(ABORT, 'clear down'); END",
    )
    const failed = await call(s.env, 'DELETE', `/api/memory/courses/${s.courseId}`, s.learner.cookie)
    expect(failed.status).toBe(500)
    await s.env.DB!.exec('DROP TRIGGER fail_clear')
    const remaining = (await (
      await call(s.env, 'GET', `/api/memory?scope=course&courseId=${s.courseId}`, s.learner.cookie)
    ).json()) as { memories: Json[] }
    expect(remaining.memories).toHaveLength(2)
  })

  it('rejects a lesson outside the memory course and automatic capture while it is off', async () => {
    const s = await setup()
    await call(s.env, 'PATCH', '/api/memory/settings', s.learner.cookie, { memoryEnabled: true })
    const foreignLesson = await call(
      s.env,
      'POST',
      '/api/memory',
      s.learner.cookie,
      prefBody({ scope: 'course', courseId: s.courseId, lessonId: s.lesson2Id }),
    )
    expect(foreignLesson.status).toBe(404)
    const automatic = await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody({ captureMode: 'automatic' }))
    expect(automatic.status).toBe(403)
    expect(await automatic.json()).toMatchObject({ error: { params: { reason: 'automatic_capture_disabled' } } })
    expect(await listLearner(s.env, s.learner.cookie)).toEqual([])
    const manual = await call(
      s.env,
      'POST',
      '/api/memory',
      s.learner.cookie,
      prefBody({ scope: 'course', courseId: s.courseId, lessonId: s.lessonId }),
    )
    expect(manual.status).toBe(201)
  })

  it('keeps deliberate edit, undo and forget available while memory is paused', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const created = (await (
      await call(s.env, 'POST', '/api/memory', s.learner.cookie, prefBody())
    ).json()) as Json
    await call(s.env, 'PATCH', '/api/memory/settings', s.learner.cookie, { memoryEnabled: false })
    const path = `/api/memory/${String(created.id)}`
    expect((await call(s.env, 'PATCH', path, s.learner.cookie, { content: 'Prefers videos', expectedRevision: 1 })).status).toBe(200)
    expect((await call(s.env, 'POST', `${path}/undo`, s.learner.cookie, { expectedRevision: 2 })).status).toBe(200)
    expect((await call(s.env, 'DELETE', path, s.learner.cookie)).status).toBe(200)
  })

  it('bounds recalled preferences without letting learner-wide ones override the course', async () => {
    const s = await setup()
    await enable(s.env, s.learner.cookie)
    const service = createMemoryService(s.env.DB!)
    const actor = { id: s.learner.userId, instanceRole: 'learner' as const }
    const pref = (topicKey: string, content: string, courseId?: string) =>
      service.remember(actor, {
        scope: courseId ? 'course' : 'learner',
        courseId: courseId ?? null,
        kind: 'preference',
        topicKey,
        content,
        captureMode: 'manual',
      })
    await pref('learning/language', 'Answer in Spanish here', s.courseId)
    for (let i = 0; i < 30; i++) await pref(`topic/t${i}`, `Learner preference ${i}`)
    await pref('learning/language', 'Answer in English')
    const recall = await service.recall({ userId: s.learner.userId, courseId: s.courseId })
    expect(recall.preferences.length).toBeLessThanOrEqual(20)
    expect(recall.preferences.find((p) => p.topicKey === 'learning/language')).toMatchObject({
      content: 'Answer in Spanish here',
      source: 'course',
    })
  })
})
