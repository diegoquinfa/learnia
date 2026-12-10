import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestTutor, toChatMessages } from './tutor-request'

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
})
