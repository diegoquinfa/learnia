import { ChatClient } from '@tanstack/ai-client'
import { useChat } from '@tanstack/ai-react'
import type { KeyboardEvent } from 'react'
import { expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { learningKeys } from '../api/learning.keys'
import { TutorPanel } from './tutor-panel'
import {
  chat,
  chatOptions,
  invalidateQueries,
  lessonTitle,
  render,
  say,
  text,
  type,
  type Node,
} from './tutor-panel.harness'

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
import { appendLessonNote } from '../api/practice.queries'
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

it('opens on the actual lesson title with local starters and no model request', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const view = render()
  ;(view.sheet.onOpenChange as (open: boolean) => void)(true)

  expect(view.content.title).toBe('AI tutor')
  expect(view.content.description).toBe(lessonTitle)
  expect(view.copy).toContain('What would help right now?')
  expect(view.copy).toContain('The tutor can be wrong.')
  for (const label of ['Explain this lesson', 'Give me an example', 'Guide me with a question']) {
    expect(view.button(label)).toBeDefined()
  }
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

it('sends a starter once with its own style, keeping the chosen style and any draft', () => {
  type('My own question')
  render().click('Explain this lesson')

  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith(
    'Explain the key ideas of the lesson “Present tense of "to be"”.',
    { body: { tutorStyle: 'qa' } },
  )
  const after = render()
  expect(after.textarea!.value).toBe('My own question')
  expect(after.style('socratic').props.checked).toBe(true)
  expect(chatOptions?.forwardedProps).toEqual({ tutorStyle: 'socratic', activityMode: 'chat' })
})

it('removes the starters once a turn is under way', () => {
  expect(render().welcome).toBe(true)
  chat.isLoading = true
  expect(render().welcome).toBe(false)
  chat.isLoading = false
  chat.messages = [{ id: 'u1', role: 'user', parts: [{ type: 'text', content: 'Hi' }] }]
  expect(render().welcome).toBe(false)
})

it('names the styles Guide and Direct and keeps Guide as the default', () => {
  const view = render()
  expect(view.copy).toContain('Guide')
  expect(view.copy).toContain('Direct')
  expect(view.style('socratic').props.checked).toBe(true)
  ;(view.style('qa').props.onChange as () => void)()
  render()
  expect(chatOptions?.forwardedProps).toEqual({ tutorStyle: 'qa', activityMode: 'chat' })
})

it('still sends the composer question on Enter, stops, retries and refreshes progress', () => {
  type('  Why not are?  ')
  const enter = { key: 'Enter', shiftKey: false, nativeEvent: {}, preventDefault: vi.fn() }
  ;(render().textarea!.onKeyDown as (event: KeyboardEvent) => void)(enter as never)
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('Why not are?')
  expect(render().textarea!.value).toBe('')

  chat.isLoading = true
  render().click('Stop')
  expect(chat.stop).toHaveBeenCalledOnce()

  chat.isLoading = false
  chat.error = new Error('boom')
  const retry = render().all.find((node) => typeof node.props.onRetry === 'function')
  ;(retry!.props.onRetry as () => void)()
  expect(chat.reload).toHaveBeenCalledOnce()

  ;(chatOptions!.onFinish as () => void)()
  expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: learningKeys.all })
})

it('retries each turn once with the style it was first sent in, through the installed client', async () => {
  const fetch = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(null, { status: 500 }),
  )
  vi.stubGlobal('fetch', fetch)
  render()
  const client = new ChatClient({
    threadId: 'conversation',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'socratic' },
  })
  const sent = () => fetch.mock.calls.map(([, init]) => JSON.parse(init.body as string))
  const questions = () => client.getMessages().filter(({ role }) => role === 'user').length

  // A Direct starter fails; the composer stays on Guide.
  await client.sendMessage('Explain', undefined, { body: { tutorStyle: 'qa' } })
  await client.reload()
  expect(sent().map(({ tutorStyle }) => tutorStyle)).toEqual(['qa', 'qa'])
  expect(sent()[1].messages).toEqual([{ role: 'user', content: 'Explain' }])
  expect(questions()).toBe(1)

  // A composer turn keeps its style after the learner switches back to Guide.
  client.updateOptions({ forwardedProps: { tutorStyle: 'qa' } })
  await client.sendMessage('Why not are?')
  client.updateOptions({ forwardedProps: { tutorStyle: 'socratic' } })
  await client.reload()
  expect(sent().map(({ tutorStyle }) => tutorStyle)).toEqual(['qa', 'qa', 'qa', 'qa'])
  expect(questions()).toBe(2)
})

it('marks a stopped answer as partial and retries it without touching the draft', () => {
  chat.isLoading = true
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes')]
  type('Next question')
  render().click('Stop')
  expect(chat.stop).toHaveBeenCalledOnce()

  chat.isLoading = false
  const stopped = render()
  expect(stopped.copy).toContain('Why not are?')
  expect(stopped.copy).toContain('Partial answer')
  expect(stopped.copy).toContain('Stopped before the answer finished.')
  stopped.click('Try again')
  expect(chat.reload).toHaveBeenCalledOnce()
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(render().textarea!.value).toBe('Next question')

  chat.messages = [say('u1', 'user', 'Why not are?'), say('a2', 'assistant', '"She" takes "is".')]
  const done = render()
  expect(done.copy).not.toContain('Partial answer')
  expect(done.copy).not.toContain('Stopped before the answer finished.')
})

it('marks the answer cut by a failure as partial, unlike a completed one', () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes')]
  expect(render().copy).not.toContain('Partial answer')
  chat.error = new Error('boom')
  const failed = render()
  expect(failed.copy).toContain('Why not are?')
  expect(failed.copy).toContain('Partial answer')
  expect(failed.copy).toContain('The AI provider did not answer.')
})

it('P1 keeps a stopped answer marked partial after a later question is sent', () => {
  chat.isLoading = true
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes')]
  render().click('Stop')
  chat.isLoading = false
  expect(render().copy).toContain('Partial answer')
  type('And they?')
  const form = render().all.find((node) => typeof node.props.onSubmit === 'function')!
  ;(form.props.onSubmit as (event: object) => void)({ preventDefault: vi.fn() })
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('And they?')
  chat.messages = [...chat.messages, say('u2', 'user', 'And they?'), say('a2', 'assistant', 'Are.')]
  const later = render().copy
  expect(later).toContain('Partial answer')
  // Only the cut answer: the completed one keeps the tutor label.
  expect(later.split('Partial answer')).toHaveLength(2)
  expect(later).not.toContain('Stopped before the answer finished.')
})

it('P2 keeps a failure-cut answer marked partial after a later question succeeds', () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes')]
  chat.error = new Error('boom')
  expect(render().copy).toContain('Partial answer')
  chat.error = undefined
  chat.messages = [
    ...chat.messages,
    say('u2', 'user', 'And they?'),
    say('a2', 'assistant', 'Done.'),
  ]
  expect(render().copy.split('Partial answer')).toHaveLength(2)
})

it('marks the replacement from a successful retry as complete', () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes')]
  chat.error = new Error('boom')
  expect(render().copy).toContain('Partial answer')
  ;(
    render().all.find((node) => typeof node.props.onRetry === 'function')!.props
      .onRetry as () => void
  )()
  chat.error = undefined
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a2', 'assistant', '"She" takes "is".')]
  expect(render().copy).not.toContain('Partial answer')
})

it('P3 Jump to latest and Stop never submit the composer form', () => {
  chat.messages = [say('u1', 'user', 'Q'), say('a1', 'assistant', 'A')]
  type('draft')
  render().scroll({ scrollTop: -320, isConnected: true, scrollTo: vi.fn() })
  const jump = render().button('Jump to latest')!
  expect((Button(jump.props as never) as Node).props.type).toBe('button')
  chat.isLoading = true
  expect((Button(render().button('Stop')!.props as never) as Node).props.type).toBe('button')
  chat.isLoading = false
  ;(jump.props.onClick as () => void)()
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(render().textarea!.value).toBe('draft')
})

it('P4 a failed retry with no answer text keeps the draft and nothing marked partial', () => {
  chat.messages = [say('u1', 'user', 'Why not are?')]
  chat.error = new Error('boom')
  type('Keep me')
  ;(
    render().all.find((node) => typeof node.props.onRetry === 'function')!.props
      .onRetry as () => void
  )()
  expect(chat.reload).toHaveBeenCalledOnce()
  expect(chat.sendMessage).not.toHaveBeenCalled()
  const view = render()
  expect(view.textarea!.value).toBe('Keep me')
  expect(view.copy).not.toContain('Partial answer')
})

it('P5 stop mid-stream then retry resends the same turn once in its first style', async () => {
  const bodies: { tutorStyle: string; messages: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string))
      // A body that never ends keeps the turn streaming until Stop.
      return new Response(new ReadableStream({ start() {} }), {
        headers: { 'content-type': 'text/event-stream' },
      })
    }),
  )
  render()
  const client = new ChatClient({
    threadId: 't',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'qa' },
  })
  void client.sendMessage('Why not are?')
  await new Promise((resolve) => setImmediate(resolve))
  client.stop()
  client.updateOptions({ forwardedProps: { tutorStyle: 'socratic' } })
  void client.reload()
  await new Promise((resolve) => setImmediate(resolve))
  client.stop()
  expect(bodies.map(({ tutorStyle }) => tutorStyle)).toEqual(['qa', 'qa'])
  expect(client.getMessages().filter(({ role }) => role === 'user')).toHaveLength(1)
  expect(bodies[1]!.messages).toEqual([{ role: 'user', content: 'Why not are?' }])
})

it('P6 a new question after a style switch uses the current composer style, also on retry', async () => {
  const styles: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      styles.push(JSON.parse(init.body as string).tutorStyle)
      return new Response(null, { status: 500 })
    }),
  )
  render()
  const client = new ChatClient({
    threadId: 't',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'qa' },
  })
  await client.sendMessage('One')
  client.updateOptions({ forwardedProps: { tutorStyle: 'socratic' } })
  await client.sendMessage('Two')
  await client.reload()
  expect(styles).toEqual(['qa', 'socratic', 'socratic'])
})

it('offers Jump to latest while reading earlier answers, scrolling only when asked', () => {
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes "is".')]
  const log = { scrollTop: -320, isConnected: true, scrollTo: vi.fn() }
  const view = render()
  expect(view.button('Jump to latest')).toBeUndefined()
  view.scroll(log)

  chat.messages = [...chat.messages, say('u2', 'user', 'And they?')]
  const reading = render()
  expect(log.scrollTo).not.toHaveBeenCalled()
  reading.click('Jump to latest')
  expect(log.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0 })

  log.scrollTop = 0
  render().scroll(log)
  expect(render().button('Jump to latest')).toBeUndefined()
})

it('keeps the draft, style and reading state while the same lesson panel closes and reopens', () => {
  type('Half a question')
  ;(render().style('qa').props.onChange as () => void)()
  const log = { scrollTop: -320, isConnected: true, scrollTo: vi.fn() }
  render().scroll(log)
  expect(render().button('Jump to latest')).toBeDefined()
  render({ open: false })
  // Closing unmounts the transcript; the reopened one starts at the latest answer.
  log.isConnected = false
  const reopened = render()
  expect(reopened.textarea!.value).toBe('Half a question')
  expect(reopened.style('qa').props.checked).toBe(true)
  expect(reopened.button('Jump to latest')).toBeUndefined()
})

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

it('saves an assistant answer to notes only on the explicit click', async () => {
  chat.messages = [say('u1', 'user', 'Why?'), say('a1', 'assistant', 'She takes "is".')]
  const view = render()
  expect(view.copy).toContain('She takes "is".')
  expect(appendLessonNote).not.toHaveBeenCalled()
  view.click('Save to notes')
  expect(appendLessonNote).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'course', 'lesson', {
    contentMarkdown: 'She takes "is".',
    sourceEventId: 'a1:note',
  })
  await new Promise((resolve) => setImmediate(resolve))
  expect(render().copy).toContain('Saved to notes')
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

it('keeps the unavailable state without starting a chat', () => {
  const view = TutorPanel({
    available: false,
    courseId: 'course',
    lessonId: 'lesson',
    lessonTitle,
    open: false,
    onOpenChange: vi.fn(),
  })
  expect(text(view)).toContain('The in-app tutor needs an AI key.')
  expect(useChat).not.toHaveBeenCalled()
})
