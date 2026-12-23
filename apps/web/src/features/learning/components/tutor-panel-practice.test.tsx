import { ChatClient } from '@tanstack/ai-client'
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
import {
  appendTutorThreadMessages,
  deleteTutorHistory,
  fetchTutorThread,
  resetTutorThread,
  resumeTutorThread,
} from '../api/tutor-thread.queries'

beforeEach(() => {
  vi.mocked(fetchTutorThread).mockResolvedValue({ thread: null })
  vi.mocked(appendTutorThreadMessages).mockResolvedValue({ thread: null })
})

it('offers Chat, Practice, Assess and Review, forwarding the chosen mode', () => {
  const view = render()
  for (const label of ['Chat', 'Practice', 'Assess', 'Review'])
    expect(view.choices).toContain(label)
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

it('persists a completed turn best-effort, once restore settles, without sending another chat turn', async () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  render()
  // Nothing is written before the restore says which thread this conversation continues.
  expect(appendTutorThreadMessages).not.toHaveBeenCalled()
  await settle()
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    {
      threadId: chatOptions!.threadId,
      messages: [
        expect.objectContaining({ role: 'user', content: 'Why not are?', turnId: 'u1' }),
        expect.objectContaining({ role: 'assistant', content: 'She takes "is".', turnId: 'u1' }),
      ],
    },
  )
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledOnce()
  expect(chat.sendMessage).not.toHaveBeenCalled()
})

it('persists the whole reply when the tutor called a tool before answering', async () => {
  chat.messages = [
    say('u1', 'user', 'I learn by doing'),
    say('a1', 'assistant', ''),
    say('a2', 'assistant', 'Noted.'),
  ]
  render()
  await settle()
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({
      messages: [
        expect.objectContaining({ role: 'user', turnId: 'u1' }),
        expect.objectContaining({ role: 'assistant', content: 'Noted.', turnId: 'u1' }),
      ],
    }),
  )
})

it('a late restore keeps a turn the learner already started, and that turn joins the restored thread', async () => {
  let resolve!: (value: never) => void
  vi.mocked(fetchTutorThread).mockReturnValueOnce(new Promise((r) => (resolve = r)))
  render()
  chat.messages = [say('u1', 'user', 'New question'), say('a1', 'assistant', 'New answer')]
  render()
  resolve(
    restoredThread([
      ['s1', 'user', 'Old question', 0],
      ['s2', 'assistant', 'Old answer', 1],
    ]),
  )
  await settle()
  expect(chat.setMessages).toHaveBeenCalledExactlyOnceWith([
    say('s1', 'user', 'Old question'),
    say('s2', 'assistant', 'Old answer'),
    say('u1', 'user', 'New question'),
    say('a1', 'assistant', 'New answer'),
  ])
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({ threadId: 'thread-1' }),
  )
})

it('never persists an interrupted answer, even after later turns complete', async () => {
  chat.messages = [say('u1', 'user', 'First'), say('a1', 'assistant', 'Cut')]
  chat.error = new Error('network')
  render()
  await settle()
  chat.error = undefined
  chat.messages = [...chat.messages, say('u2', 'user', 'Second'), say('a2', 'assistant', 'Done.')]
  render()
  await settle()
  expect(appendTutorThreadMessages).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    {
      threadId: expect.any(String),
      messages: [
        expect.objectContaining({ content: 'Second', turnId: 'u2' }),
        expect.objectContaining({ content: 'Done.', turnId: 'u2' }),
      ],
    },
  )
})

it('New conversation retires the old conversation: its late turns never join the fresh one', async () => {
  vi.mocked(appendTutorThreadMessages).mockReturnValueOnce(new Promise(() => {}))
  chat.messages = [say('u1', 'user', 'Old'), say('a1', 'assistant', 'Old answer.')]
  render()
  await settle()
  const old = chatOptions!.threadId
  render().confirm('Start new')
  await settle()
  expect(resetTutorThread).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    old,
  )
  chat.messages = [say('u2', 'user', 'Fresh'), say('a2', 'assistant', 'Fresh answer.')]
  render()
  await settle()
  const fresh = chatOptions!.threadId
  expect(fresh).not.toBe(old)
  expect(vi.mocked(appendTutorThreadMessages).mock.calls.map((call) => call[3].threadId)).toEqual([
    old,
    fresh,
  ])
})

it('New conversation asks first, and is off while there is nothing to set aside', async () => {
  const dialog = (view: ReturnType<typeof render>) =>
    view.all.find(
      (node) =>
        (node.type as { name?: string }).name === 'ConfirmDialog' &&
        (node.props.copy as { confirm: string }).confirm === 'Start new',
    )!
  const icon = (view: ReturnType<typeof render>) =>
    (dialog(view).props.trigger as { props: { disabled?: boolean; onClick?: unknown } }).props
  expect(icon(render()).disabled).toBe(true)
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  const view = render()
  expect(icon(view).disabled).toBe(false)
  // The icon only opens the dialog: nothing is archived until the learner confirms.
  expect(icon(view).onClick).toBeUndefined()
  expect(resetTutorThread).not.toHaveBeenCalled()
  expect(dialog(view).props.copy).toMatchObject({
    title: 'Start a new conversation?',
    description: expect.stringContaining('Earlier conversations'),
  })
  await view.confirm('Start new')
  expect(resetTutorThread).toHaveBeenCalledOnce()
  // Earlier conversations stay reachable from the header.
  expect(
    view.all.some((node) => (node.type as { name?: string }).name === 'TutorHistorySheet'),
  ).toBe(true)
})

it('continues an earlier conversation in a fresh one that names it and shows its text', async () => {
  chat.messages = [say('u1', 'user', 'Current'), say('a1', 'assistant', 'Current answer.')]
  const view = render()
  await settle()
  const current = chatOptions!.threadId
  const sheet = view.all.find(
    (node) => (node.type as { name?: string }).name === 'TutorHistorySheet',
  )!
  const earlier = {
    id: 'earlier-thread',
    preview: 'Why "I am"?',
    messageCount: 4,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:05:00.000Z',
  }
  await (sheet.props.onContinue as (item: typeof earlier) => Promise<void>)(earlier)
  // The server sets aside the conversation on screen and starts the new one it is told about.
  const [, course, lesson, input, retired] = vi.mocked(resumeTutorThread).mock.calls[0]!
  expect([course, lesson, retired]).toEqual(['course', 'lesson', current])
  expect(input.fromThreadId).toBe('earlier-thread')
  expect(chat.setMessages).toHaveBeenLastCalledWith([])
  chat.messages = []
  const after = render()
  expect(chatOptions!.threadId).toBe(input.threadId)
  expect(after.copy).toContain('Continues the conversation from')
  expect(after.copy).toContain('Why "I am"?')
  expect(
    after.all.some((node) => (node.type as { name?: string }).name === 'ArchivedMessages'),
  ).toBe(true)
  // A new conversation drops the reference to the earlier one.
  chat.messages = [say('u2', 'user', 'More'), say('a2', 'assistant', 'More answer.')]
  await render().confirm('Start new')
  await settle()
  chat.messages = []
  expect(render().copy).not.toContain('Continues the conversation from')
})

it('a failed reset says so and keeps the conversation', async () => {
  vi.mocked(resetTutorThread).mockRejectedValueOnce(new Error('offline'))
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  const before = render()
  const id = chatOptions!.threadId
  before.confirm('Start new')
  await settle()
  const after = render()
  expect(after.copy).toContain('Could not start a new conversation.')
  expect(chat.setMessages).not.toHaveBeenCalledWith([])
  expect(chatOptions!.threadId).toBe(id)
})

it('deletes this lesson’s history only after explicit confirmation', async () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  render()
  await settle()
  const id = chatOptions!.threadId
  const dialog = render().all.find(
    (node) =>
      (node.type as { name?: string }).name === 'ConfirmDialog' &&
      (node.props.copy as { confirm: string }).confirm === 'Delete history',
  )!
  expect(dialog.props.destructive).toBe(true)
  expect(dialog.props.copy).toMatchObject({ confirm: 'Delete history' })
  expect(deleteTutorHistory).not.toHaveBeenCalled()
  await (dialog.props.onConfirm as () => Promise<unknown>)()
  expect(deleteTutorHistory).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    id,
  )
  expect(chat.setMessages).toHaveBeenLastCalledWith([])
  render()
  expect(chatOptions!.threadId).not.toBe(id)
})

it('loads earlier messages on request, page by page', async () => {
  vi.mocked(fetchTutorThread)
    .mockResolvedValueOnce(restoredThread([['s3', 'user', 'Latest', 3]], true))
    .mockResolvedValueOnce(restoredThread([['s1', 'user', 'Earlier', 1]]))
  render()
  await settle()
  chat.messages = [say('s3', 'user', 'Latest')]
  render().click('Show earlier messages')
  render().click('Show earlier messages')
  await settle()
  expect(fetchTutorThread).toHaveBeenCalledTimes(2)
  expect(fetchTutorThread).toHaveBeenLastCalledWith('course', 'lesson', 3)
  expect(chat.setMessages).toHaveBeenLastCalledWith([
    say('s1', 'user', 'Earlier'),
    say('s3', 'user', 'Latest'),
  ])
  expect(render().button('Show earlier messages')).toBeUndefined()
})

it('New conversation resets the thread without touching personal memories', async () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', 'She takes "is".')]
  const view = render()
  expect(
    view.all.some((node) => (node.type as { name?: string }).name === 'TutorMemorySheet'),
  ).toBe(true)
  view.confirm('Start new')
  await settle()
  expect(resetTutorThread).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    expect.any(String),
  )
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
