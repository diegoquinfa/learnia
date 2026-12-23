import { expect, it } from 'vitest'
import { setup } from '../../ai/presentation/tutor-context.fixture'

async function notes() {
  const s = await setup()
  await s.send('/api/memory/settings', { memoryEnabled: true }, s.studentCookie, 'PATCH')
  const add = (content: string) =>
    s.send(
      '/api/memory',
      { scope: 'learner', kind: 'observation', topicKey: 'learning/note', content },
      s.studentCookie,
    )
  const list = async () =>
    (
      (await (await s.send('/api/memory', undefined, s.studentCookie, 'GET')).json()) as {
        memories: unknown[]
      }
    ).memories
  return { add, list }
}

it('keeps one copy of an identical note', async () => {
  const t = await notes()
  await t.add('Plays the guitar')
  expect((await t.add('Plays the guitar')).status).toBeLessThan(300)
  expect(await t.list()).toHaveLength(1)
})

it('refuses the 51st note with a reason', async () => {
  const t = await notes()
  for (let i = 0; i < 50; i += 1) await t.add(`Hobby number ${i}`)
  const refused = await t.add('One hobby too many')
  expect(refused.status).toBe(400)
  expect(await refused.json()).toMatchObject({ error: { params: { reason: 'note_limit' } } })
  expect(await t.list()).toHaveLength(50)
})
