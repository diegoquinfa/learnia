import { expect, it } from 'vitest'
import { setup } from '../../ai/presentation/tutor-context.fixture'
import { createMemoryRepository } from './memory.repository'
import { createTutorThreadRepository } from './tutor-thread.repository'

it('keeps both of two concurrent settings changes', async () => {
  const s = await setup()
  const repo = createMemoryRepository(s.env.DB!)
  const userId = (await s.env.DB!.prepare('SELECT id FROM user LIMIT 1').first<{ id: string }>())!
    .id
  await Promise.all([
    repo.upsertSettings(userId, { memoryEnabled: true }, new Date()),
    repo.upsertSettings(userId, { automaticCaptureEnabled: true }, new Date()),
  ])
  expect(await repo.getSettings(userId)).toMatchObject({
    memoryEnabled: true,
    automaticCaptureEnabled: true,
    recallEnabled: true,
  })
})

it('writes no sibling when the turn is taken between the check and the write', async () => {
  const s = await setup()
  const db = s.env.DB!
  const userId = (await db.prepare('SELECT id FROM user LIMIT 1').first<{ id: string }>())!.id
  const scope = { userId, courseId: s.course.id, lessonId: s.lesson.id }
  let rival = false
  const racing = {
    ...db,
    batch: async (statements: Parameters<typeof db.batch>[0]) => {
      if (rival) {
        rival = false
        await db
          .prepare(
            `INSERT INTO tutor_thread_messages (id, thread_id, user_id, role, content, turn_id, position, created_at)
             SELECT 'rival', id, user_id, 'user', 'first writer', 'turn-1', 0, 0 FROM tutor_threads`,
          )
          .run()
      }
      return db.batch(statements)
    },
  } as typeof db
  const repo = createTutorThreadRepository(racing)
  const started = await repo.openThread(scope, 'T', new Date())
  const { thread } = started as Extract<typeof started, { thread: unknown }>
  rival = true

  const result = await repo.appendMessages(
    thread,
    [
      { role: 'user', content: 'second writer', turnId: 'turn-1' },
      { role: 'assistant', content: 'orphan answer', turnId: 'turn-1' },
    ],
    new Date(),
  )

  expect(result).toBe('turn_conflict')
  const rows = await db.prepare('SELECT content FROM tutor_thread_messages').all()
  expect(rows.results).toEqual([{ content: 'first writer' }])
})
