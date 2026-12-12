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
function render() {
  hook = 0
  const panel = TutorPanel({
    available: true,
    courseId: 'course',
    lessonId: 'lesson',
    lessonTitle,
    open: true,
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
    copy: text(tree),
  }
}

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
