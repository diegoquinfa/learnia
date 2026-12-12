import { expect, it } from 'vitest'
import { call, setup } from './memory.fixture'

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
