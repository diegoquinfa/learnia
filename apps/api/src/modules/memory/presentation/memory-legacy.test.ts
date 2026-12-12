import { expect, it } from 'vitest'
import { call, setup } from './memory.fixture'

it('retains replay identity beyond undo history but purges it on forget', async () => {
  const { env, learner } = await setup()
  await call(env, 'PATCH', '/api/memory/settings', learner.cookie, { memoryEnabled: true })
  const save = (content: string, sourceEventId: string) =>
    call(env, 'POST', '/api/memory', learner.cookie, {
      scope: 'learner',
      kind: 'preference',
      topicKey: 'learning/pace',
      content,
      sourceEventId,
    })
  for (let index = 0; index < 23; index++) {
    expect((await save(`Pace ${index}`, `e${index}`)).status).toBe(index ? 200 : 201)
  }
  const replay = await save('Pace 1', 'e1')
  const record = (await replay.json()) as { id: string }
  expect(record).toMatchObject({ content: 'Pace 22', revision: 23 })
  expect((await call(env, 'DELETE', `/api/memory/${record.id}`, learner.cookie)).status).toBe(200)
  expect((await save('Pace 1', 'e1')).status).toBe(201)
})

it('does not replay an acknowledged identical preference over a later edit', async () => {
  const { env, learner } = await setup()
  await call(env, 'PATCH', '/api/memory/settings', learner.cookie, { memoryEnabled: true })
  const original = {
    scope: 'learner',
    kind: 'preference',
    topicKey: 'learning/method',
    content: 'Prefers exercises first',
  }
  const save = (body: typeof original) => call(env, 'POST', '/api/memory', learner.cookie, body)
  const event = { ...original, sourceEventId: 'same-content-retry' }
  expect((await save(original)).status).toBe(201)
  expect((await save(event)).status).toBe(200)
  const changed = { ...original, content: 'Prefers worked examples first' }
  expect((await save(changed)).status).toBe(200)
  const replay = await save(event)
  expect(replay.status).toBe(200)
  expect(await replay.json()).toMatchObject({ content: changed.content, revision: 2 })
})

it('does not undo a superseded preference over its active replacement', async () => {
  const { env, learner } = await setup()
  const db = env.DB!
  await db
    .prepare(`INSERT INTO memories
    (id, user_id, scope, kind, topic_key, content, capture_mode, status, revision, created_at, updated_at)
    VALUES ('old', ?, 'learner', 'preference', 'learning/style', 'old', 'manual', 'superseded', 2, 1, 1),
           ('new', ?, 'learner', 'preference', 'learning/style', 'new', 'manual', 'active', 1, 2, 2)`)
    .bind(learner.userId, learner.userId)
    .run()
  await db
    .prepare(`INSERT INTO memory_revisions
    (id, memory_id, user_id, revision, previous_content, previous_status, action, created_at)
    VALUES ('r', 'old', ?, 2, 'first', 'active', 'updated', 1)`)
    .bind(learner.userId)
    .run()
  const response = await call(env, 'POST', '/api/memory/old/undo', learner.cookie, {
    expectedRevision: 2,
  })
  expect(response.status).toBe(409)
  expect(
    await db.prepare("SELECT id, content FROM memories WHERE status = 'active'").all(),
  ).toMatchObject({ results: [{ id: 'new', content: 'new' }] })
})
