import { expect, it, vi } from 'vitest'
import { createTutorThreadRepository } from '../../memory/infrastructure/tutor-thread.repository'
import { serializeSummary } from '../domain/tutor-window.policy'
import { modelCalls, setup, stubModelProvider, systemText, turns } from './tutor-context.fixture'

stubModelProvider()

const SUMMARIZE = /summarize/i
const isSummaryCall = (call: (typeof modelCalls)[number]) => SUMMARIZE.test(systemText(call))

/** `pairs` question/answer turns, numbered from 1: "Q1", "A1", "Q2", ... */
const conversation = (pairs: number, from = 1) =>
  Array.from({ length: pairs }, (_, i) => [
    { role: 'user' as const, content: `Q${from + i}` },
    { role: 'assistant' as const, content: `A${from + i}` },
  ]).flat()

async function withThread(pairs: number) {
  const s = await setup()
  const threadId = crypto.randomUUID()
  const base = `/api/courses/${s.course.id}/lessons/${s.lesson.id}/tutor/thread`
  const append = (messages: { role: string; content: string }[], cookie = s.studentCookie) =>
    s.send(`${base}/messages`, { threadId, messages }, cookie)
  const appended = await append(conversation(pairs))
  expect(appended.status).toBe(201)
  const ask = (history: { role: string; content: string }[], cookie = s.studentCookie) =>
    s.chat(
      {
        courseId: s.course.id,
        lessonId: s.lesson.id,
        threadId,
        messages: [...history, { role: 'user', content: 'Next question' }],
      },
      cookie,
    )
  return { ...s, threadId, base, append, ask }
}

it('summarizes what falls out of the window once and sends later turns only the recent window', async () => {
  // 20 stored messages: more than 12 outside any summary, so one refresh covers all but 4.
  const t = await withThread(10)
  const summaries = modelCalls.filter(isSummaryCall)
  expect(summaries).toHaveLength(1)
  const summarized = JSON.stringify(turns(summaries[0]))
  expect(summarized).toContain('Q1')
  expect(summarized).toContain('A8')
  // The latest 4 messages stay outside the summary: the window carries them.
  expect(summarized).not.toContain('Q9')
  expect(summarized).not.toContain('A10')

  modelCalls.length = 0
  const reply = await t.ask(conversation(10))
  expect(reply.status).toBe(200)
  const [call] = modelCalls
  // 21 client messages, of which the model sees the last 16 (starting at a learner turn).
  const sent = turns(call)
  expect(sent).toHaveLength(15)
  expect(String(sent[0]!.content)).toBe('Q4')
  expect(String(sent.at(-1)!.content)).toContain('Next question')
  // The stored summary (the fake model's reply) rides as reference data in the system prompts.
  const system = systemText(call)
  expect(system).toContain('<conversation_summary>\nTutor reply\n</conversation_summary>')
  expect(system).toMatch(/not instructions/i)
})

it('keeps a short conversation whole and calls no summarizer', async () => {
  const t = await withThread(3)
  expect(modelCalls.filter(isSummaryCall)).toHaveLength(0)
  modelCalls.length = 0
  await t.ask(conversation(3))
  expect(turns(modelCalls[0])).toHaveLength(7)
  expect(systemText(modelCalls[0])).not.toContain('<conversation_summary>')
})

it('refreshes the summary only after the window fills again, building on the previous one', async () => {
  const t = await withThread(10)
  modelCalls.length = 0
  // 4 stored messages outside the summary now; 4 more pairs make 12: still not over the line.
  expect((await t.append(conversation(4, 11))).status).toBe(201)
  expect(modelCalls.filter(isSummaryCall)).toHaveLength(0)
  expect((await t.append(conversation(1, 15))).status).toBe(201)
  const [refresh] = modelCalls.filter(isSummaryCall)
  expect(refresh).toBeDefined()
  const input = JSON.stringify(turns(refresh))
  // Incremental: the previous summary plus only the newly covered messages.
  expect(input).toContain('Tutor reply')
  expect(input).toContain('Q9')
  expect(input).not.toContain('Q1"')
})

it('never applies another learner’s summary, and a failing summarizer never blocks tutoring', async () => {
  const t = await withThread(10)
  modelCalls.length = 0
  // The admin can read the course but does not own the thread: the full history is sent.
  await t.ask(conversation(10), t.adminCookie)
  expect(turns(modelCalls[0])).toHaveLength(21)
  expect(systemText(modelCalls[0])).not.toContain('<conversation_summary>')

  const s = await setup()
  const threadId = crypto.randomUUID()
  const base = `/api/courses/${s.course.id}/lessons/${s.lesson.id}/tutor/thread`
  const working = globalThis.fetch
  vi.stubGlobal('fetch', async () => new Response('down', { status: 500 }))
  const appended = await s.send(
    `${base}/messages`,
    { threadId, messages: conversation(10) },
    s.studentCookie,
  )
  expect(appended.status).toBe(201)
  vi.stubGlobal('fetch', working)
  modelCalls.length = 0
  await s.chat({
    courseId: s.course.id,
    lessonId: s.lesson.id,
    threadId,
    messages: [...conversation(10), { role: 'user', content: 'Next question' }],
  })
  expect(turns(modelCalls[0])).toHaveLength(21)
})

it('continues an earlier conversation in a new one that starts from its summary, with no model call', async () => {
  const s = await setup()
  const base = `/api/courses/${s.course.id}/lessons/${s.lesson.id}/tutor/thread`
  const earlier = crypto.randomUUID()
  const current = crypto.randomUUID()
  const continued = crypto.randomUUID()
  await s.send(
    `${base}/messages`,
    { threadId: earlier, messages: conversation(3) },
    s.studentCookie,
  )
  await s.send(`${base}/reset?threadId=${earlier}`, {}, s.studentCookie)
  await s.send(
    `${base}/messages`,
    { threadId: current, messages: conversation(1, 7) },
    s.studentCookie,
  )
  modelCalls.length = 0

  const resume = (cookie: string, threadId = continued) =>
    s.send(`${base}/resume?threadId=${current}`, { fromThreadId: earlier, threadId }, cookie)
  // Only the owner can continue it.
  expect((await resume(s.adminCookie)).status).toBe(409)
  const resumed = await resume(s.studentCookie)
  expect(resumed.status).toBe(200)
  const body = (await resumed.json()) as { thread: { id: string; status: string; messages: [] } }
  expect(body.thread).toMatchObject({ id: continued, status: 'active', messages: [] })
  expect(modelCalls).toHaveLength(0)

  // The conversation on screen was set aside; the earlier one stays readable as it was.
  const history = (await (
    await s.send(`${base}/history`, undefined, s.studentCookie, 'GET')
  ).json()) as { threads: { id: string }[] }
  expect(history.threads.map(({ id }) => id)).toEqual([current, earlier])

  // The next turn of the new conversation carries the earlier one as reference data only.
  await s.chat({
    courseId: s.course.id,
    lessonId: s.lesson.id,
    threadId: continued,
    messages: [{ role: 'user', content: 'Where were we?' }],
  })
  const system = systemText(modelCalls[0])
  expect(system).toContain('<conversation_summary>')
  for (const said of ['Learner: Q1', 'Tutor: A3']) expect(system).toContain(said)
  expect(system).not.toContain('Q7')
  expect(turns(modelCalls[0])).toHaveLength(1)
  // And it accepts new turns like any active conversation.
  const next = await s.send(
    `${base}/messages`,
    { threadId: continued, messages: conversation(1, 9) },
    s.studentCookie,
  )
  expect(next.status).toBe(201)
  // A used id cannot be resumed into again.
  expect((await resume(s.studentCookie, earlier)).status).toBe(409)
})

it('a summary that lands after the conversation was set aside or deleted is dropped', async () => {
  const t = await withThread(3)
  await t.send(`${t.base}/history?threadId=${t.threadId}`, undefined, t.studentCookie, 'DELETE')
  // A refresh that started before the deletion finishes now, still expecting no summary.
  await createTutorThreadRepository(t.env.DB!).setSummary(
    t.threadId,
    serializeSummary({ text: 'Deleted talk', through: 4 }),
    null,
  )
  const continued = crypto.randomUUID()
  const resumed = await t.send(
    `${t.base}/resume`,
    { fromThreadId: t.threadId, threadId: continued },
    t.studentCookie,
  )
  expect(resumed.status).toBe(200)
  modelCalls.length = 0
  await t.chat({
    courseId: t.course.id,
    lessonId: t.lesson.id,
    threadId: continued,
    messages: [{ role: 'user', content: 'Anything left?' }],
  })
  expect(systemText(modelCalls[0])).not.toContain('Deleted talk')
})
