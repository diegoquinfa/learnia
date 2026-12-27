import { expect, it, vi } from 'vitest'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'
import { setup, stubModelProvider } from './tutor-context.fixture'

stubModelProvider()

type Report = { summary: { conversations: number }; byUser?: unknown[] }

it('counts one conversation when the first message of a thread is retried', async () => {
  const s = await setup()
  const body = { courseId: s.course.id, lessonId: s.lesson.id, threadId: crypto.randomUUID() }
  const working = globalThis.fetch
  vi.stubGlobal('fetch', async () => new Response('down', { status: 400 }))
  await s.chat(body)
  vi.stubGlobal('fetch', working)
  await s.chat(body)
  const res = await s.send('/api/ai/usage', undefined, s.studentCookie, 'GET')
  expect(((await res.json()) as Report).summary.conversations).toBe(1)
})

it.each(['garbage', '2026-13-45', '2026-02-31'])('rejects the invalid date %s', async (from) => {
  const s = await setup()
  const path = `/api/ai/usage?from=${from}&to=2026-12-31`
  expect((await s.send(path, undefined, s.studentCookie, 'GET')).status).toBe(400)
})

it('accounts for every user in the admin report', async () => {
  const s = await setup()
  const repo = new AiUsageRepository(s.env.DB)
  for (let i = 0; i < 60; i++) {
    await repo.recordUsage({
      userId: `u${i}`,
      keySource: 'instance',
      provider: 'openai',
      model: 'gpt-4o',
      feature: 'tutor',
      usage: { promptTokens: i, completionTokens: 1, totalTokens: i + 1 },
    })
  }
  const res = await s.send('/api/admin/ai-usage', undefined, s.adminCookie, 'GET')
  expect(((await res.json()) as Report).byUser).toHaveLength(60)
})
