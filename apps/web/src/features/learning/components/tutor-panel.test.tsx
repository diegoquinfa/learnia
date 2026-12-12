import { ChatClient } from '@tanstack/ai-client'
import { useChat } from '@tanstack/ai-react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Children,
  isValidElement,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent } from '#/shared/ui/dialog'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import { learningKeys } from '../api/learning.keys'
import { TutorPanel } from './tutor-panel'
import { TutorWelcome } from './tutor-welcome'

// The workspace runs Vitest in Node: call the components and drive their rendered bindings.
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: vi.fn(),
}))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
}))
vi.mock('@tanstack/ai-react', () => ({ useChat: vi.fn() }))
vi.mock('#/shared/ui/markdown', () => ({ Markdown: () => null }))
vi.mock('#/shared/api/client', () => ({ errorMessage: (error: Error) => error.message }))

type Chat = ReturnType<typeof useChat>
type ChatOptions = Parameters<typeof useChat>[0]

let hook = 0
let chat: Partial<Chat>
let chatOptions: ChatOptions | undefined
const invalidateQueries = vi.fn()

beforeEach(() => {
  const slots: { current: unknown }[] = []
  vi.mocked(useState).mockImplementation((initial?: unknown) => {
    const state = (slots[hook++] ??= {
      current: typeof initial === 'function' ? initial() : initial,
    })
    return [state.current, (next: unknown) => void (state.current = next)]
  })
  vi.mocked(useQueryClient).mockReturnValue({ invalidateQueries } as never)
  chat = {
    messages: [],
    sendMessage: vi.fn(async () => {}),
    isLoading: false,
    error: undefined,
    stop: vi.fn(),
    reload: vi.fn(async () => {}),
  }
  chatOptions = undefined
  vi.mocked(useChat).mockImplementation((options) => {
    chatOptions = options
    return chat as Chat
  })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

type Node = ReactElement<Record<string, unknown> & { children?: ReactNode }>

function nodes(children: ReactNode): Node[] {
  return Children.toArray(children).flatMap((node) =>
    isValidElement<Node['props']>(node) ? [node, ...nodes(node.props.children)] : [],
  )
}

function text(children: ReactNode): string {
  return Children.toArray(children)
    .map((node) => (isValidElement<Node['props']>(node) ? text(node.props.children) : String(node)))
    .join('')
}

const lessonTitle = 'Present tense of "to be"'

/** Renders the available tutor, expanding its own child components. */
function render({ open = true } = {}) {
  hook = 0
  const panel = TutorPanel({
    available: true,
    courseId: 'course',
    lessonId: 'lesson',
    lessonTitle,
    open,
    onOpenChange: vi.fn(),
  })
  const expand = (node: ReactNode): ReactNode => {
    if (!isValidElement<Node['props']>(node)) return node
    const own =
      node.type === TutorWelcome || (node.type as { name?: string }).name === 'StyleToggle'
    if (own) return expand((node.type as (props: unknown) => ReactNode)(node.props))
    const { children: nested } = node.props
    // Leave render-prop children (Field) callable.
    if (typeof nested === 'function' || nested === undefined) return node
    const children = Children.map(nested, expand)
    return { ...node, props: { ...node.props, children } } as Node
  }
  const tree = expand((panel.type as (props: unknown) => ReactNode)(panel.props))
  const all = nodes(tree)
  const field = all.find((node) => node.type === Field)!.props as unknown as ComponentProps<
    typeof Field
  >
  const textarea = field.children({
    id: 'input',
    'aria-invalid': undefined,
    'aria-describedby': undefined,
  }) as Node
  const buttons = all.filter((node) => node.type === Button)
  // Starters also show their style after the label.
  const button = (label: string) =>
    buttons.find((node) => text(node.props.children).startsWith(label))
  return {
    all,
    sheet: all.find((node) => node.type === Sheet)!.props,
    content: all.find((node) => node.type === SheetContent)!.props,
    welcome: button('Explain this lesson') !== undefined,
    textarea: textarea.type === Textarea ? textarea.props : undefined,
    button,
    click: (label: string) => (button(label)!.props.onClick as () => void)(),
    style: (id: string) =>
      all.find((node) => node.props.type === 'radio' && node.props.value === id)!,
    scroll: (element: object) =>
      (
        all.find((node) => typeof node.props.onScroll === 'function')!.props.onScroll as (
          event: object,
        ) => void
      )({ currentTarget: element }),
    copy: text(tree),
  }
}

const say = (id: string, role: 'user' | 'assistant', content: string) => ({
  id,
  role,
  parts: [{ type: 'text' as const, content }],
})

function type(value: string) {
  ;(render().textarea!.onChange as (event: object) => void)({ target: { value } })
}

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
  expect(chatOptions?.forwardedProps).toEqual({ tutorStyle: 'socratic' })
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
  expect(chatOptions?.forwardedProps).toEqual({ tutorStyle: 'qa' })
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
