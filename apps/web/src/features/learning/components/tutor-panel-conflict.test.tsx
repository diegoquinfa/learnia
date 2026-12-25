import { beforeEach, expect, it, vi } from 'vitest'
import { chat, chatOptions, render, restoredThread, say, settle } from './tutor-panel.harness'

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
  deleteTutorHistory: vi.fn(async () => ({ deleted: 1 })),
  resumeTutorThread: vi.fn(async () => ({ thread: null })),
}))
import { appendTutorThreadMessages, fetchTutorThread } from '../api/tutor-thread.queries'

beforeEach(() => {
  vi.mocked(fetchTutorThread).mockResolvedValue({ thread: null })
  vi.mocked(appendTutorThreadMessages).mockResolvedValue({ thread: null })
})

const conflict = (activeThreadId: string) => ({
  status: 409,
  params: { reason: 'thread_conflict', activeThreadId },
})
const threadIds = () =>
  vi.mocked(appendTutorThreadMessages).mock.calls.map((call) => call[3].threadId)

it('a first turn that lost the race joins the winning thread, even after a failed restore', async () => {
  vi.mocked(fetchTutorThread).mockRejectedValueOnce(new Error('offline'))
  vi.mocked(appendTutorThreadMessages).mockRejectedValueOnce(conflict('winner'))
  chat.messages = [say('u1', 'user', 'First'), say('a1', 'assistant', 'One.')]
  render()
  await settle()
  const provisional = chatOptions!.threadId
  render()
  await settle()
  await settle()
  expect(threadIds()).toEqual([provisional, 'winner'])
  expect(vi.mocked(appendTutorThreadMessages).mock.calls[1]![3].messages).toEqual(
    vi.mocked(appendTutorThreadMessages).mock.calls[0]![3].messages,
  )
  chat.messages = [...chat.messages, say('u2', 'user', 'Second'), say('a2', 'assistant', 'Two.')]
  const view = render()
  await settle()
  expect(threadIds()).toEqual([provisional, 'winner', 'winner'])
  expect(view.copy).not.toContain('were not saved')
})

it('a thread already in use never switches to another one: it says so and keeps the turns', async () => {
  vi.mocked(fetchTutorThread).mockResolvedValueOnce(restoredThread([['s1', 'user', 'Old', 0]]))
  vi.mocked(appendTutorThreadMessages).mockRejectedValueOnce(conflict('other'))
  render()
  await settle()
  chat.messages = [
    say('s1', 'user', 'Old'),
    say('u1', 'user', 'New'),
    say('a1', 'assistant', 'Kept.'),
  ]
  render()
  await settle()
  expect(threadIds()).toEqual(['thread-1'])
  expect(render().copy).toContain('New messages in this conversation were not saved.')
  expect(chat.setMessages).not.toHaveBeenCalledWith([])
})

it('after a refused save, nothing more is written until the learner saves the turns as a new conversation', async () => {
  vi.mocked(appendTutorThreadMessages).mockRejectedValueOnce({
    status: 409,
    params: { reason: 'thread_stale' },
  })
  chat.messages = [say('u1', 'user', 'First'), say('a1', 'assistant', 'One.')]
  render()
  await settle()
  const first = chatOptions!.threadId
  render()
  await settle()
  chat.messages = [...chat.messages, say('u2', 'user', 'Second'), say('a2', 'assistant', 'Two.')]
  const view = render()
  await settle()
  expect(threadIds()).toEqual([first])
  expect(view.copy).toContain('New messages in this conversation were not saved.')
  view.click('Save as new conversation')
  render()
  await settle()
  const [, retried] = vi.mocked(appendTutorThreadMessages).mock.calls
  expect(retried![3].threadId).not.toBe(first)
  expect(retried![3].messages.map(({ turnId }) => turnId)).toEqual(['u1', 'u1', 'u2', 'u2'])
  // The chat itself continues: same client, same messages.
  expect(chatOptions!.threadId).toBe(first)
  expect(render().copy).not.toContain('were not saved')
})

it('after a refused save, the learner may reload the saved conversation instead', async () => {
  vi.mocked(appendTutorThreadMessages).mockRejectedValueOnce({
    status: 409,
    params: { reason: 'thread_stale' },
  })
  chat.messages = [say('u1', 'user', 'First'), say('a1', 'assistant', 'One.')]
  render()
  await settle()
  const first = chatOptions!.threadId
  render()
  await settle()
  render().click('Reload saved conversation')
  render()
  await settle()
  expect(fetchTutorThread).toHaveBeenCalledTimes(2)
  expect(chat.setMessages).toHaveBeenCalledWith([])
  expect(chatOptions!.threadId).not.toBe(first)
})

it('a new conversation forgets per-turn state such as each turn’s style and the stop notice', async () => {
  const styles: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      styles.push(JSON.parse(init.body as string).tutorStyle)
      return new Response(null, { status: 500 })
    }),
  )
  const ask = (style: string) =>
    Promise.resolve(
      chatOptions!.fetcher!(
        {
          messages: [say('u1', 'user', 'Hi')],
          data: { tutorStyle: style },
          threadId: 't',
        } as never,
        { signal: new AbortController().signal },
      ),
    ).catch(() => {})
  chat.isLoading = true
  render().click('Stop')
  chat.isLoading = false
  await ask('qa')
  expect(render().copy).toContain('Stopped before the answer finished.')
  render().confirm('Start new')
  await settle()
  expect(render().copy).not.toContain('Stopped before the answer finished.')
  await ask('socratic')
  expect(styles).toEqual(['qa', 'socratic'])
})
