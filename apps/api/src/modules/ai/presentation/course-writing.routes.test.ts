import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CourseWriterParams } from '../../../shared/types'
import { writeLessonDrafts } from '../application/write-lesson-drafts'
import { setup as setupCourse } from './tutor-context.fixture'

const QUIZ = JSON.stringify({
  title: 'Check',
  questions: [{ prompt: 'Which?', options: ['a', 'b'], correctIndex: 1, explanation: 'Because' }],
})

const NO_EDITS = '{"edits":[]}'

/** What the fake model answers to each prompt. */
let answer: (prompt: string) => string | Response
let prompts: string[]

beforeEach(() => {
  prompts = []
  answer = (prompt) => {
    if (prompt.startsWith('Review')) return NO_EDITS
    return prompt.startsWith('Write a quiz') ? QUIZ : '## Written by AI'
  }
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const { messages } = (await new Request(input, init).json()) as {
      messages: Array<{ role: string; content: string }>
    }
    const prompt = messages.at(-1)!.content
    prompts.push(prompt)
    const reply = answer(prompt)
    if (reply instanceof Response) return reply
    const choices = [{ index: 0, delta: { content: reply }, finish_reason: 'stop' }]
    return new Response(
      `data: ${JSON.stringify({ id: '1', model: 'fake', choices })}\n\ndata: [DONE]\n\n`,
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

type Status = {
  available: boolean
  lessons: Array<{ lessonId: string; status: string; hasQuiz: boolean }>
}

/** A course with one written lesson and `empty` empty ones, and a Workflow run by hand. */
async function setup(empty = 2) {
  const base = await setupCourse()
  const runs = new Map<string, { params: CourseWriterParams; status: string }>()
  const env = Object.assign(base.env, {
    COURSE_WRITER: {
      async create({ id, params }: { id: string; params: CourseWriterParams }) {
        runs.set(id, { params, status: 'running' })
      },
      async get(id: string) {
        const run = runs.get(id)
        if (!run) throw new Error('instance.not_found')
        return {
          status: async () => ({ status: run.status }),
          terminate: async () => void (run.status = 'terminated'),
        }
      },
    },
  })
  const path = `/api/courses/${base.course.id}`
  const send = (suffix: string, method: string, body: unknown = {}, cookie = base.adminCookie) =>
    base.send(`${path}${suffix}`, method === 'GET' ? undefined : body, cookie, method)
  const read = async <T>(suffix: string, cookie?: string) =>
    (await (await send(suffix, 'GET', undefined, cookie)).json()) as T
  const outline = await read<{ modules: Array<{ id: string }> }>('')
  const ids: string[] = []
  for (let i = 0; i < empty; i++) {
    const created = await send(`/modules/${outline.modules[0]!.id}/lessons`, 'POST', {
      title: `Empty ${i}`,
      objective: `Reach ${i}`,
      position: i + 1,
    })
    ids.push(((await created.json()) as { id: string }).id)
  }
  const status = () => read<Status>('/writing')
  /** Runs every started instance like the engine does: failed steps retry, finished ones do not. */
  const work = async (onStep?: (name: string) => Promise<unknown>) => {
    for (const [id, run] of runs) {
      if (run.status !== 'running') continue
      await writeLessonDrafts(env, run.params, id, {
        async do(name, config, callback) {
          await onStep?.(name)
          for (let attempt = 0; ; attempt++) {
            try {
              return await callback()
            } catch (error) {
              if (attempt >= config.retries.limit) throw error
            }
          }
        },
      })
      run.status = 'complete'
    }
  }
  const later = () => vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ['Date'] })
  return { ...base, request: base.send, env, runs, ids, send, read, status, work, later }
}

const states = ({ lessons }: Status) => lessons.map((lesson) => [lesson.status, lesson.hasQuiz])

describe('course writing', () => {
  it('writes only the empty lessons, as drafts learners cannot see', async () => {
    const { ids, runs, send, read, status, work, studentCookie } = await setup()
    await send('', 'PATCH', { brief: 'For nurses' })
    const started = await send('/writing', 'POST')
    expect(started.status).toBe(202)
    expect(states((await started.json()) as Status)).toEqual([
      ['queued', false],
      ['queued', false],
    ])
    expect(JSON.stringify([...runs.values()])).not.toContain('test-secret-1234')
    await work()

    const written = await status()
    expect(written.available).toBe(true)
    expect(written.lessons.map((lesson) => lesson.lessonId)).toEqual(ids)
    expect(states(written)).toEqual([
      ['ready', true],
      ['ready', true],
    ])
    expect(prompts).toHaveLength(6)
    expect(prompts[0]).toContain('For nurses')
    expect(prompts[0]).toContain('Objective: Reach 0')
    expect(prompts[1]).toMatch(/^Review[^]*For nurses[^]*## Written by AI/)
    expect(prompts[2]).toMatch(/^Write a quiz[^]*## Written by AI/)

    const seen = JSON.stringify([
      await read('', studentCookie),
      await read(`/lessons/${ids[0]}`, studentCookie),
    ])
    expect(seen).not.toContain('Written by AI')
    expect(seen).not.toContain('Which?')
  })

  it('corrects each lesson before writing its quiz', async () => {
    const { ids, send, read, work } = await setup(1)
    answer = (prompt) => {
      if (prompt.startsWith('Write a quiz')) return QUIZ
      if (!prompt.startsWith('Review')) return '2 + 2 = 5\n\n## Recap'
      return JSON.stringify({ edits: [{ problem: 'Wrong sum', find: '= 5', replace: '= 4' }] })
    }
    await send('/writing', 'POST')
    await work()
    expect(await read(`/lessons/${ids[0]}/draft`)).toMatchObject({
      draft: {
        status: 'ready',
        contentMarkdown: '2 + 2 = 4\n\n## Recap',
        quiz: { title: 'Check' },
      },
    })
    expect(prompts.at(-1)).toContain('2 + 2 = 4')
  })

  it('still writes the quiz when the review fails', async () => {
    const { ids, send, read, work } = await setup(1)
    const reply = answer
    answer = (prompt) => (prompt.startsWith('Review') ? 'Looks good' : reply(prompt))
    await send('/writing', 'POST')
    await work()
    expect(await read(`/lessons/${ids[0]}/draft`)).toMatchObject({
      draft: { status: 'ready', contentMarkdown: '## Written by AI', quiz: { title: 'Check' } },
    })
  })

  it('publishes a draft with its quiz when the author accepts it', async () => {
    const { ids, send, read, status, work, studentCookie } = await setup(1)
    await send('/writing', 'POST')
    await work()
    const lesson = `/lessons/${ids[0]}`
    expect(await read(`${lesson}/draft`)).toMatchObject({
      draft: { status: 'ready', contentMarkdown: '## Written by AI', quiz: { title: 'Check' } },
    })
    expect((await send(`${lesson}/draft/accept`, 'POST')).status).toBe(200)
    expect(await read(lesson, studentCookie)).toMatchObject({
      contentMarkdown: '## Written by AI',
      quiz: { title: 'Check', questions: [{ prompt: 'Which?', options: ['a', 'b'] }] },
    })
    expect((await status()).lessons).toEqual([])
    expect((await send(`${lesson}/draft/accept`, 'POST')).status).toBe(404)
  })

  it('never replaces what the author wrote meanwhile unless asked', async () => {
    const { ids, send, read, work } = await setup(1)
    await send('/writing', 'POST')
    await work()
    const lesson = `/lessons/${ids[0]}`
    await send(lesson, 'PATCH', { contentMarkdown: 'Mine' })
    await send(`${lesson}/quiz`, 'PUT', {
      title: 'My quiz',
      questions: [{ prompt: 'q', options: ['1', '2'], correctIndex: 0 }],
    })
    expect((await send(`${lesson}/draft/accept`, 'POST')).status).toBe(409)
    expect(await read(lesson)).toMatchObject({ contentMarkdown: 'Mine' })
    expect((await send(`${lesson}/draft/accept`, 'POST', { replace: true })).status).toBe(200)
    expect(await read(lesson)).toMatchObject({
      contentMarkdown: '## Written by AI',
      quiz: { title: 'My quiz' },
    })
  })

  it('publishes the version the author edited, never the original', async () => {
    const { ids, send, read, work } = await setup(1)
    await send('/writing', 'POST')
    await work()
    const lesson = `/lessons/${ids[0]}`
    const body = { contentMarkdown: 'Edited' }
    expect((await send(`${lesson}/draft/accept`, 'POST', body)).status).toBe(200)
    expect(await read(lesson)).toMatchObject({
      contentMarkdown: 'Edited',
      quiz: { title: 'Check' },
    })
  })

  it('never publishes a draft other than the one the author read', async () => {
    const { ids, send, read, work } = await setup(1)
    const lesson = `/lessons/${ids[0]}`
    const write = async () => {
      await send('/writing', 'POST')
      await work()
      return (await read<{ draft: { runId: string } }>(`${lesson}/draft`)).draft.runId
    }
    const first = await write()
    await send(`${lesson}/draft`, 'DELETE')
    const second = await write()

    const accept = (runId: string) => send(`${lesson}/draft/accept`, 'POST', { runId })
    expect((await accept(first)).status).toBe(404)
    expect(await read(lesson)).toMatchObject({ contentMarkdown: '', quiz: null })
    expect((await accept(second)).status).toBe(200)
    expect(await read(lesson)).toMatchObject({ quiz: { title: 'Check' } })
  })

  it('adds one quiz when the same draft is accepted twice at once', async () => {
    const { ids, send, read, work } = await setup(1)
    await send('/writing', 'POST')
    await work()
    const lesson = `/lessons/${ids[0]}`
    const accepted = await Promise.all([1, 2].map(() => send(`${lesson}/draft/accept`, 'POST')))
    expect(accepted.map(({ status }) => status)).toContain(200)
    const { quiz } = await read<{ quiz: { questions: unknown[] } }>(lesson)
    expect(quiz.questions).toHaveLength(1)
  })

  it('ignores the step of a discarded draft that finishes after a new start', async () => {
    const { ids, runs, send, read, status, env } = await setup(1)
    await send('/writing', 'POST')
    const [id, run] = [...runs][0]!
    // The answer of the old run arrives once its draft is gone and another run holds the lesson.
    const step = {
      do: async (_name: string, _config: unknown, callback: () => Promise<boolean>) => callback(),
    }
    const old = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      vi.stubGlobal('fetch', old)
      await send(`/lessons/${ids[0]}/draft`, 'DELETE')
      await send('/writing', 'POST')
      return old(input, init)
    })
    await writeLessonDrafts(env, run.params, id, step)
    expect(states(await status())).toEqual([['queued', false]])
    expect(await read(`/lessons/${ids[0]}/draft`)).toMatchObject({ draft: { contentMarkdown: '' } })
  })

  it('keeps the other lessons when one fails, and a lesson whose quiz fails', async () => {
    const { send, status, work, ids } = await setup(3)
    answer = (prompt) => {
      if (prompt.includes('Lesson: Empty 0')) return new Response('{}', { status: 400 })
      if (prompt.startsWith('Review')) return NO_EDITS
      if (!prompt.startsWith('Write a quiz')) return 'Text'
      return prompt.includes('Lesson: Empty 1') ? 'no quiz here' : QUIZ
    }
    await send('/writing', 'POST')
    await work()
    expect(states(await status())).toEqual([
      ['failed', false],
      ['ready', false],
      ['ready', true],
    ])
    // The provider rejected the first one for good; the unreadable quiz was worth more tries.
    const asked = (title: string) => prompts.filter((prompt) => prompt.includes(`Lesson: ${title}`))
    expect(asked('Empty 0')).toHaveLength(1)
    expect(asked('Empty 1').length).toBeGreaterThan(3)

    // Starting again only tries the failed one.
    answer = () => 'Second try'
    await send('/writing', 'POST')
    prompts = []
    await work()
    expect(prompts.filter((prompt) => prompt.startsWith('Write this lesson'))).toHaveLength(1)
    expect(await (await send(`/lessons/${ids[0]}/draft`, 'GET')).json()).toMatchObject({
      draft: { contentMarkdown: 'Second try' },
    })
  })

  it('does not write a lesson twice when started twice', async () => {
    const { runs, send, work } = await setup(9)
    await Promise.all([send('/writing', 'POST'), send('/writing', 'POST')])
    await send('/writing', 'POST')
    const claimed = [...runs.values()].flatMap((run) => run.params.lessonIds)
    expect(claimed).toHaveLength(9)
    expect(new Set(claimed).size).toBe(9)
    expect(runs.size).toBeGreaterThan(1)
    await work()
    expect(prompts).toHaveLength(27)
  })

  it('stops without losing what is written, and ignores the stopped run', async () => {
    const { runs, send, status, work, env } = await setup(3)
    await send('/writing', 'POST')
    const [id, run] = [...runs][0]!
    let steps = 0
    await work(async () => {
      // The first lesson has its text and is waiting for the review.
      if (++steps === 2) expect((await send('/writing', 'DELETE')).status).toBe(200)
    })
    expect(prompts).toHaveLength(1)
    expect(states(await status())).toEqual([['ready', false]])
    expect(runs.get(id)?.status).not.toBe('running')

    // A late run of the stopped instance must not touch the lessons of a new one.
    await send('/writing', 'POST')
    await writeLessonDrafts(env, run.params, id, { do: (_name, _config, callback) => callback() })
    expect(prompts).toHaveLength(1)
    expect(states(await status()).filter(([state]) => state === 'queued')).toHaveLength(2)
  })

  it('ends as failed when the platform kills the run', async () => {
    const { runs, send, status, later } = await setup(1)
    await send('/writing', 'POST')
    for (const run of runs.values()) run.status = 'errored'
    expect(states(await status())).toEqual([['queued', false]])
    later()
    expect(states(await status())).toEqual([['failed', false]])
  })

  it('does not give up on a run whose state cannot be read', async () => {
    const { env, send, status, later } = await setup(1)
    await send('/writing', 'POST')
    later()
    env.COURSE_WRITER.get = async () => {
      throw new Error('network')
    }
    expect(states(await status())).toEqual([['queued', false]])
  })

  it('fails at once when the run cannot start', async () => {
    const { env, send } = await setup(1)
    env.COURSE_WRITER.create = async () => {
      throw new Error('limit')
    }
    const started = await send('/writing', 'POST')
    expect(states((await started.json()) as Status)).toEqual([['failed', false]])
  })

  it('discards a draft', async () => {
    const { ids, send, status, work } = await setup(1)
    await send('/writing', 'POST')
    await work()
    expect((await send(`/lessons/${ids[0]}/draft`, 'DELETE')).status).toBe(200)
    expect((await status()).lessons).toEqual([])
  })

  it('is only for editors, and only for lessons of their course', async () => {
    const { ids, runs, send, privateCourse, studentCookie, ...rest } = await setup(1)
    const draft = `/lessons/${ids[0]}/draft`
    for (const [method, path] of [
      ['GET', '/writing'],
      ['POST', '/writing'],
      ['DELETE', '/writing'],
      ['GET', draft],
      ['DELETE', draft],
      ['POST', `${draft}/accept`],
    ] as const) {
      expect((await send(path, method, {}, studentCookie)).status, `${method} ${path}`).toBe(403)
      expect((await send(path, method, {}, 'none=1')).status, `${method} ${path}`).toBe(401)
    }
    expect(runs.size).toBe(0)
    await send('/writing', 'POST')
    await rest.work()
    const other = `/api/courses/${privateCourse.id}/lessons/${ids[0]}/draft`
    const accepted = await rest.request(`${other}/accept`, {}, rest.adminCookie)
    expect(accepted.status).toBe(404)
    await rest.request(other, {}, rest.adminCookie, 'DELETE')
    expect((await rest.status()).lessons).toHaveLength(1)
  })

  it('says so when this instance cannot run it', async () => {
    const { env, send, status } = await setup(1)
    Reflect.deleteProperty(env, 'COURSE_WRITER')
    expect((await status()).available).toBe(false)
    expect((await send('/writing', 'POST')).status).toBe(503)
  })
})
