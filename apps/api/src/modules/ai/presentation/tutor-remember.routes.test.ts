import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLearniaTools } from '../../mcp/presentation/learnia-tools'
import { setup, systemText, type ModelRequest } from './tutor-context.fixture'

const calls: ModelRequest[] = []
/** Queue one model tool call independently of how the learner phrases the message. */
let toolArgs: Record<string, unknown> | undefined

const sse = (chunks: unknown[]) =>
  new Response(
    chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n',
    {
      headers: { 'Content-Type': 'text/event-stream' },
    },
  )
const text = (content: string) => ({
  id: 'c',
  model: 'fake-model',
  choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }],
})

beforeEach(() => {
  calls.length = 0
  toolArgs = undefined
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = (await new Request(input, init).json()) as ModelRequest
    calls.push(body)
    const last = body.messages.at(-1)
    // After the tool ran, the model answers in words.
    if (last?.role === 'tool') return sse([text('Saved reply')])
    if (toolArgs) {
      const args = toolArgs
      toolArgs = undefined
      return sse([
        {
          id: 'c',
          model: 'fake-model',
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_1',
                    type: 'function',
                    function: { name: 'save_learner_memory', arguments: JSON.stringify(args) },
                  },
                ],
              },
              finish_reason: null,
            },
          ],
        },
        {
          id: 'c',
          model: 'fake-model',
          choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
        },
      ])
    }
    return sse([text('Tutor reply')])
  })
})
afterEach(() => vi.unstubAllGlobals())

const toolNames = (call: ModelRequest | undefined) =>
  ((call?.tools ?? []) as { function?: { name?: string }; name?: string }[]).map(
    (tool) => tool.function?.name ?? tool.name,
  )
const toolResult = () =>
  JSON.stringify(calls.flatMap((call) => call.messages.filter((m) => m.role === 'tool')))

async function tutor() {
  const s = await setup()
  // Memory starts paused for new learners; this learner turned it on, like the user's account.
  await s.send(
    '/api/memory/settings',
    { memoryEnabled: true, automaticCaptureEnabled: true },
    s.studentCookie,
    'PATCH',
  )
  const ask = (content: string, threadId = crypto.randomUUID()) =>
    s.chat({
      courseId: s.course.id,
      lessonId: s.lesson.id,
      threadId,
      messages: [{ role: 'user', content }],
    })
  const learnerMemories = async () =>
    (
      (await (
        await s.send('/api/memory?scope=learner', undefined, s.studentCookie, 'GET')
      ).json()) as {
        memories: {
          topicKey: string
          content: string
          kind: string
          scope: string
          captureMode: string
          id: string
        }[]
      }
    ).memories
  return { ...s, ask, learnerMemories }
}

it('saves the name the learner asks it to remember, and a new conversation knows it', async () => {
  const t = await tutor()
  toolArgs = { topic: 'profile/name', content: 'Diego', explicit: true }
  const saved = await t.ask('Soy diego, guardalo')
  expect(saved.status).toBe(200)
  expect(saved.text).toContain('Saved reply')
  expect(await t.learnerMemories()).toMatchObject([
    {
      topicKey: 'profile/name',
      content: 'Diego',
      kind: 'preference',
      scope: 'learner',
      captureMode: 'confirmed',
    },
  ])

  calls.length = 0
  await t.ask('Como me llamo y como me gusta aprender?')
  expect(systemText(calls[0])).toContain('profile/name: Diego')
})

it('keeps free notes as observations and a detected preference as automatic capture', async () => {
  const t = await tutor()
  const preference = 'Me gusta aprender con videojuegos'
  toolArgs = { topic: 'learning/method', content: preference, explicit: false }
  const response = await t.ask(preference)
  expect(response.status).toBe(200)
  const prompt = systemText(calls[0])
  expect(prompt).toContain('call save_learner_memory with explicit: false')
  expect(prompt).toContain('without waiting for a request to remember')
  toolArgs = { topic: 'learning/note', content: 'Plays the guitar', explicit: true }
  await t.ask('toco guitarra, guardalo')
  const memories = await t.learnerMemories()
  expect(memories).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        topicKey: 'learning/method',
        content: preference,
        kind: 'preference',
        captureMode: 'automatic',
      }),
      expect.objectContaining({
        topicKey: 'learning/note',
        kind: 'observation',
        captureMode: 'confirmed',
      }),
    ]),
  )
  calls.length = 0
  await t.ask('¿Cómo puedes explicarme esta lección?')
  expect(systemText(calls[0])).toContain(`learning/method: ${preference}`)
})

it('respects the memory switches and the sensitive-data filter, telling the model why', async () => {
  const t = await tutor()
  toolArgs = { topic: 'learning/note', content: 'my password is hunter2', explicit: true }
  await t.ask('guardalo')
  expect(toolResult()).toContain('sensitive')

  await t.send('/api/memory/settings', { memoryEnabled: false }, t.studentCookie, 'PATCH')
  calls.length = 0
  toolArgs = { topic: 'learning/note', content: 'my password is hunter2', explicit: true }
  await t.ask('guardalo')
  expect(toolResult()).toContain('sensitive')
  expect(toolResult()).not.toContain('proposal')
})

it.each([true, false])(
  'offers to turn memory on instead of saving while it is off (explicit: %s)',
  async (explicit) => {
    const t = await tutor()
    await t.send('/api/memory/settings', { memoryEnabled: false }, t.studentCookie, 'PATCH')
    toolArgs = { topic: 'profile/name', content: 'Diego', explicit }
    await t.ask('Hola, me llamo diego')
    const [result] = calls.flatMap((call) => call.messages.filter((m) => m.role === 'tool'))
    const { reply, ...outcome } = JSON.parse(result!.content as string)
    // The card is certain only when the learner asked: the tutor never promises a missing button.
    expect(reply.includes('button shown in this reply')).toBe(explicit)
    expect(outcome).toEqual({
      saved: false,
      reason: 'memory_disabled',
      explicit,
      proposal: { topic: 'profile/name', content: 'Diego' },
    })
    expect(systemText(calls[0])).toContain('On memory_disabled, follow its reply field')
    expect(systemText(calls[0])).toContain('or whether you saved it')
    expect(await t.learnerMemories()).toEqual([])
  },
)

it.each([true, false])(
  'only proposes a memory while automatic capture is off (explicit: %s)',
  async (explicit) => {
    const t = await tutor()
    await t.send(
      '/api/memory/settings',
      { automaticCaptureEnabled: false },
      t.studentCookie,
      'PATCH',
    )
    toolArgs = { topic: 'learning/pace', content: 'Slow and steady', explicit }
    await t.ask('Prefiero aprender despacio')
    expect(toolResult()).toContain('confirmation_required')
    expect(toolResult()).toContain('Slow and steady')
    expect(await t.learnerMemories()).toEqual([])

    calls.length = 0
    toolArgs = { topic: 'learning/note', content: 'my password is hunter2', explicit }
    await t.ask('guardalo')
    expect(toolResult()).toContain('sensitive')
    expect(toolResult()).not.toContain('proposal')
  },
)

it('drops conversation summaries when a memory is forgotten', async () => {
  const t = await tutor()
  toolArgs = { topic: 'profile/name', content: 'Diego', explicit: true }
  await t.ask('guardalo')
  const [memory] = await t.learnerMemories()
  const db = t.env.DB!
  const { id: userId } = (await db
    .prepare('SELECT user_id AS id FROM memories')
    .first<{ id: string }>())!
  await db
    .prepare(
      `INSERT INTO tutor_threads (id, user_id, course_id, lesson_id, status, title, summary, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'archived', 't', 'Learner is Diego', 0, 0)`,
    )
    .bind(crypto.randomUUID(), userId, t.course.id, t.lesson.id)
    .run()

  await t.send(`/api/memory/${memory!.id}`, undefined, t.studentCookie, 'DELETE')

  const left = await db
    .prepare('SELECT summary FROM tutor_threads')
    .all<{ summary: string | null }>()
  expect(left.results).toEqual([{ summary: null }])
})

it('saves two long notes that only differ at the end', async () => {
  const t = await tutor()
  const prefix = 'likes long explanations '.repeat(12)
  const threadId = crypto.randomUUID()
  for (const ending of ['about verbs', 'about nouns']) {
    toolArgs = { topic: 'learning/note', content: prefix + ending, explicit: true }
    await t.ask('guardalo', threadId)
  }
  expect(await t.learnerMemories()).toHaveLength(2)
})

it.each(['Fast', 'Slow'])('never revives a past expiry when saving %s again', async (content) => {
  const t = await tutor()
  const save = async (body: object) =>
    (await (
      await t.send(
        '/api/memory',
        { scope: 'learner', kind: 'preference', topicKey: 'learning/pace', ...body },
        t.studentCookie,
      )
    ).json()) as { expiresAt: string | null }
  await save({ content: 'Slow', expiresAt: '2000-01-01T00:00:00.000Z' })
  expect((await save({ content })).expiresAt).toBeNull()
})

it('saves a preference again after the learner changed it back', async () => {
  const t = await tutor()
  const threadId = crypto.randomUUID()
  const history: { role: string; content: string }[] = []
  for (const content of ['Slow', 'Fast', 'Slow']) {
    toolArgs = { topic: 'learning/pace', content, explicit: true }
    history.push({ role: 'user', content: `${content}, please` })
    await t.chat({
      courseId: t.course.id,
      lessonId: t.lesson.id,
      threadId,
      messages: history,
    })
    history.push({ role: 'assistant', content: 'Saved reply' })
  }
  expect(await t.learnerMemories()).toMatchObject([{ content: 'Slow' }])
})

it('offers the tool to the lesson tutor only: never to author mode or the MCP catalog', async () => {
  const t = await tutor()
  await t.ask('Hola')
  expect(toolNames(calls[0])).toContain('save_learner_memory')

  calls.length = 0
  await t.chat(
    { mode: 'author', messages: [{ role: 'user', content: 'Draft an outline' }] },
    t.adminCookie,
  )
  expect(toolNames(calls[0])).not.toContain('save_learner_memory')

  const catalog = createLearniaTools({
    binding: t.env.DB!,
    actor: { id: 'someone', instanceRole: 'learner' },
  }).map(({ name }) => name)
  expect(catalog).not.toContain('save_learner_memory')
})

it('rejects topics outside the fixed list and never writes course memory', async () => {
  const t = await tutor()
  toolArgs = { topic: 'course/secret', content: 'Anything', explicit: true }
  await t.ask('guardalo')
  toolArgs = { topic: 'profile/name', content: 'Diego', explicit: true, scope: 'course' }
  await t.ask('guardalo')
  const memories = await t.learnerMemories()
  expect(memories.map(({ topicKey }) => topicKey)).toEqual(['profile/name'])
  const course = (await (
    await t.send(
      `/api/memory?scope=course&courseId=${t.course.id}`,
      undefined,
      t.studentCookie,
      'GET',
    )
  ).json()) as { memories: unknown[] }
  expect(course.memories).toEqual([])
})
