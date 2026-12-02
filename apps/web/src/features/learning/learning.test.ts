import { afterEach, describe, expect, it, vi } from 'vitest'
import { adjacentSteps, courseSteps, type OutlineModule } from './outline'
import { collectAnswers } from './quiz-answers'
import { requestTutor, toChatMessages } from './tutor-request'

const modules: OutlineModule[] = [
  {
    id: 'm1',
    title: 'One',
    lessons: [
      { id: 'a', title: 'A', quiz: { title: 'Quiz A' } },
      { id: 'b', title: 'B', quiz: null },
    ],
  },
  { id: 'empty', title: 'Empty', lessons: [] },
  { id: 'm2', title: 'Two', lessons: [{ id: 'c', title: 'C', quiz: null }] },
]

function titles(kind: 'lesson' | 'quiz', lessonId: string) {
  const { previous, next } = adjacentSteps(modules, { kind, lessonId })
  return [previous?.title, next?.title]
}

function text(role: 'user' | 'assistant', content: string) {
  return { role, parts: [{ type: 'text' as const, content }] }
}

describe('course outline order', () => {
  it('puts each quiz right after its lesson', () => {
    expect(courseSteps(modules).map((step) => step.title)).toEqual(['A', 'Quiz A', 'B', 'C'])
  })

  it('moves between lessons, quizzes and modules', () => {
    expect(titles('lesson', 'a')).toEqual([undefined, 'Quiz A'])
    expect(titles('quiz', 'a')).toEqual(['A', 'B'])
    expect(titles('lesson', 'b')).toEqual(['Quiz A', 'C'])
    expect(titles('lesson', 'c')).toEqual(['B', undefined])
    expect(titles('lesson', 'gone')).toEqual([undefined, undefined])
  })
})

describe('collectAnswers', () => {
  const questions = [{ id: 'q1' }, { id: 'q2' }]

  it('keeps question order, including option 0', () => {
    expect(collectAnswers(questions, { q2: 2, q1: 0 })).toEqual({ answers: [0, 2] })
  })

  it('points at the first unanswered question', () => {
    expect(collectAnswers(questions, { q1: 0 })).toEqual({ missing: 1 })
  })
})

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
      await requestTutor({ ...input, messages: [text('user', 'Question')] }, signal),
    ).toBe(response)
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/ai/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Question' }],
        mode: 'tutor',
        ...input,
      }),
    })
  })
})
