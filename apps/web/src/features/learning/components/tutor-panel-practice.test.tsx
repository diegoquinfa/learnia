import { ChatClient } from '@tanstack/ai-client'
import { expect, it, vi } from 'vitest'
import { chat, chatOptions, render, say } from './tutor-panel.harness'

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
}))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
}))
vi.mock('@tanstack/ai-react', () => ({ useChat: vi.fn() }))
vi.mock('#/shared/ui/markdown', () => ({ Markdown: () => null }))
vi.mock('#/shared/api/client', () => ({ errorMessage: (error: Error) => error.message }))
vi.mock('../api/practice.queries', () => ({
  appendLessonNote: vi.fn(async () => ({})),
  createFlashcard: vi.fn(async () => ({})),
  recordPracticeEvidence: vi.fn(async () => ({})),
}))
vi.mock('../api/tutor-thread.queries', () => ({
  fetchTutorThread: vi.fn(async () => ({ thread: null })),
  appendTutorThreadMessages: vi.fn(async () => ({ thread: null })),
  resetTutorThread: vi.fn(async () => ({ archived: true, thread: null })),
}))
import {
  appendTutorThreadMessages,
  fetchTutorThread,
  resetTutorThread,
} from '../api/tutor-thread.queries'

it('offers Chat, Practice, Assess and Review, forwarding the chosen mode', () => {
  const view = render()
  for (const label of ['Chat', 'Practice', 'Assess', 'Review']) expect(view.copy).toContain(label)
  expect(view.style('chat').props.checked).toBe(true)
  ;(view.style('practice').props.onChange as () => void)()
  const after = render()
  expect(after.style('practice').props.checked).toBe(true)
  expect(chatOptions?.forwardedProps).toEqual({ tutorStyle: 'socratic', activityMode: 'practice' })
})

it('retries a turn in the activity mode it was first sent in', async () => {
  const modes: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      modes.push(JSON.parse(init.body as string).activityMode)
      return new Response(null, { status: 500 })
    }),
  )
  render()
  const client = new ChatClient({
    threadId: 't',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'socratic', activityMode: 'practice' },
  })
  await client.sendMessage('Practise me')
  client.updateOptions({ forwardedProps: { tutorStyle: 'socratic', activityMode: 'assess' } })
  await client.reload()
  expect(modes).toEqual(['practice', 'practice'])
})

it('renders a structured exercise from an assistant answer in place', () => {
  const exercise = {
    id: 'ex-1',
    type: 'multiple_choice',
    concept: 'agreement',
    prompt: 'She ___ a doctor.',
    options: ['are', 'is'],
    correctIndex: 1,
  }
  chat.messages = [
    say('u1', 'user', 'Practise me'),
    say('a1', 'assistant', 'Try:\n\n```practice-exercise\n' + JSON.stringify(exercise) + '\n```'),
  ]
  const view = render()
  expect(view.copy).toContain('She ___ a doctor.')
  expect(view.copy).toContain('are')
  expect(view.button('Submit answer')).toBeDefined()
})

it('never exposes hint or answer keys from an unclosed exercise in assess mode while streaming', () => {
  ;(render().style('assess').props.onChange as () => void)()
  const exercise = {
    id: 'ex-1',
    type: 'multiple_choice',
    concept: 'agreement',
    prompt: 'She ___ a doctor.',
    options: ['are', 'is'],
    correctIndex: 1,
    hint: 'SECRET assess hint',
  }
  chat.isLoading = true
  // No closing fence: the stream (or Stop) cut the block before it completed.
  chat.messages = [
    say('u1', 'user', 'Assess me'),
    say('a1', 'assistant', 'Try:\n\n```practice-exercise\n' + JSON.stringify(exercise)),
  ]
  const view = render()
  expect(view.copy).toContain('Try:')
  expect(view.copy).not.toContain('practice-exercise')
  expect(view.copy).not.toContain('SECRET assess hint')
  expect(view.copy).not.toContain('correctIndex')
  expect(view.copy).not.toContain('"hint"')
  expect(view.copy).not.toContain('She ___ a doctor.')
  expect(view.button('Submit answer')).toBeUndefined()
})

const settle = () => new Promise((resolve) => setImmediate(resolve))

it('restores the persisted lesson thread on open with zero inference calls', async () => {
  vi.mocked(fetchTutorThread).mockResolvedValue({
    thread: {
      id: 'thread-1',
      courseId: 'course',
      lessonId: 'lesson',
      title: 'New conversation',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      messages: [
        {
          id: 'server-u1',
          role: 'user',
          content: 'Restored question',
          style: null,
          activityMode: null,
          position: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'server-a1',
          role: 'assistant',
          content: 'Restored answer.',
          style: null,
          activityMode: null,
          position: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    },
  } as never)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  render()
  await settle()
  expect(fetchTutorThread).toHaveBeenCalledWith('course', 'lesson')
  expect(chat.setMessages).toHaveBeenCalledWith([
    { id: 'server-u1', role: 'user', parts: [{ type: 'text', content: 'Restored question' }] },
    { id: 'server-a1', role: 'assistant', parts: [{ type: 'text', content: 'Restored answer.' }] },
  ])
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

it('persists a completed turn best-effort without sending another chat turn', async () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledWith(expect.anything(), 'course', 'lesson', {
    messages: [
      expect.objectContaining({ role: 'user', content: 'Why not are?' }),
      expect.objectContaining({ role: 'assistant', content: 'She takes "is".' }),
    ],
  })
  expect(chat.sendMessage).not.toHaveBeenCalled()
})

it('New conversation resets the thread without touching personal memories', async () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  const view = render()
  expect(
    view.all.some((node) => (node.type as { name?: string }).name === 'TutorMemorySheet'),
  ).toBe(true)
  view.click('New conversation')
  await settle()
  expect(resetTutorThread).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'course', 'lesson')
  expect(chat.setMessages).toHaveBeenLastCalledWith([])
})

it('sends a submitted exercise back to the tutor in that turn’s activity mode', async () => {
  const exercise = {
    id: 'ex-1',
    type: 'multiple_choice',
    concept: 'agreement',
    prompt: 'She ___ a doctor.',
    options: ['are', 'is'],
    correctIndex: 1,
  }
  ;(render().style('practice').props.onChange as () => void)()
  chat.messages = [
    say('u1', 'user', 'Practise me'),
    say('a1', 'assistant', 'Try:\n\n```practice-exercise\n' + JSON.stringify(exercise) + '\n```'),
  ]
  const view = render()
  const options = view.all.filter(
    (node) => node.props.type === 'radio' && node.props.name === 'a1:0',
  )
  ;(options[1]!.props.onChange as () => void)()
  render().click('Submit answer')
  await settle()

  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('I answered “is” — correct.', {
    body: { activityMode: 'practice' },
  })
  // The card itself is answered, so the follow-up turn cannot be sent twice.
  expect(render().button('Submit answer')).toBeUndefined()
})

it('never answers an exercise while the tutor is still writing', () => {
  const exercise = {
    id: 'ex-1',
    type: 'multiple_choice',
    concept: 'agreement',
    prompt: 'She ___ a doctor.',
    options: ['are', 'is'],
    correctIndex: 1,
  }
  chat.isLoading = true
  chat.messages = [
    say('u1', 'user', 'Practise me'),
    say('a1', 'assistant', 'Try:\n\n```practice-exercise\n' + JSON.stringify(exercise) + '\n```'),
  ]
  expect(render().button('Submit answer')!.props.disabled).toBe(true)
})
