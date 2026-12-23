import { TUTOR_FOCUS_HEADER } from '@learnia/domain'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestTutor, toChatMessages, tutorSource } from './tutor-request'

function text(role: 'user' | 'assistant', content: string) {
  return { role, parts: [{ type: 'text' as const, content }] }
}

describe('toChatMessages', () => {
  it('keeps only the text of each turn and drops empty ones', () => {
    expect(
      toChatMessages([
        text('user', 'Hi'),
        { role: 'assistant', parts: [{ type: 'thinking', content: 'hmm' }] },
        text('assistant', 'Hello'),
      ]),
    ).toEqual([
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello' },
    ])
  })

  it('stays inside the API limit and still opens with the user', () => {
    const long = Array.from({ length: 61 }, (_, i) => [
      text('user', `q${i}`),
      text('assistant', `a${i}`),
    ]).flat()
    const sent = toChatMessages([...long, text('user', 'last')])
    expect(sent.length).toBeLessThanOrEqual(100)
    expect(sent[0]?.role).toBe('user')
    expect(sent.at(-1)?.content).toBe('last')
  })
})

describe('requestTutor', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends plain tutor turns and lesson context, and returns the stream', async () => {
    const response = new Response('data: event\n\n')
    const fetch = vi.fn().mockResolvedValue(response)
    vi.stubGlobal('fetch', fetch)
    const { signal } = new AbortController()
    const input = { courseId: 'course', lessonId: 'lesson', tutorStyle: 'qa' } as const

    expect(
      await requestTutor(
        { ...input, threadId: 'conversation-a', messages: [text('user', 'Question')] },
        signal,
      ),
    ).toBe(response)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/ai/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Question' }],
        mode: 'tutor',
        threadId: 'conversation-a',
        ...input,
      }),
    })
  })

  it('adds a focus snapshot outside the text history', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(''))
    vi.stubGlobal('fetch', fetch)
    const focus = { kind: 'section', revision: 'v1-abc', section: 2 } as const
    await requestTutor(
      {
        courseId: 'course',
        lessonId: 'lesson',
        tutorStyle: 'qa',
        threadId: 't',
        messages: [text('user', 'Why?')],
        focus,
      },
      new AbortController().signal,
    )
    const body = JSON.parse(fetch.mock.calls[0]![1].body as string)
    expect(body.focus).toEqual(focus)
    expect(body.messages).toEqual([{ role: 'user', content: 'Why?' }])
  })

  it('sends the activity mode alongside style, course and lesson', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(''))
    vi.stubGlobal('fetch', fetch)
    for (const activityMode of ['chat', 'practice', 'assess', 'review'] as const) {
      await requestTutor(
        {
          courseId: 'course',
          lessonId: 'lesson',
          tutorStyle: 'socratic',
          activityMode,
          threadId: 't',
          messages: [text('user', 'Practice me')],
        },
        new AbortController().signal,
      )
      const body = JSON.parse(fetch.mock.calls.at(-1)![1].body as string)
      expect(body).toMatchObject({
        mode: 'tutor',
        tutorStyle: 'socratic',
        activityMode,
        courseId: 'course',
        lessonId: 'lesson',
      })
    }
  })
})

const withHeader = (value?: string) =>
  new Response('', { headers: value === undefined ? {} : { [TUTOR_FOCUS_HEADER]: value } })

describe('tutorSource', () => {
  const focus = { kind: 'selection', revision: 'v1-abc', section: 1, block: 0, start: 0, end: 5 }

  it('reads the server-verified focus from the response header', () => {
    expect(tutorSource(withHeader(JSON.stringify(focus)))).toEqual(focus)
  })

  it('ignores a missing, malformed or invalid header', () => {
    for (const value of [undefined, '{oops', JSON.stringify({ ...focus, end: 0 }), '"x"']) {
      expect(tutorSource(withHeader(value))).toBeNull()
    }
  })
})
