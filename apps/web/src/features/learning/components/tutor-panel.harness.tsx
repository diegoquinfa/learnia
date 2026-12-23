import { useChat } from '@tanstack/ai-react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'
import { afterEach, beforeEach, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent } from '#/shared/ui/dialog'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import { TutorPanel } from './tutor-panel'

// The workspace runs Vitest in Node: test files mock react's state, effect and ref hooks,
// useQueryClient and useChat; this harness calls the components and drives their bindings.

type Chat = ReturnType<typeof useChat>
type ChatOptions = Parameters<typeof useChat>[0]
export type Node = ReactElement<Record<string, unknown> & { children?: ReactNode }>

export let chat: Partial<Chat>
export let chatOptions: ChatOptions | undefined
export const invalidateQueries = vi.fn()

const counters = { state: 0, effect: 0, ref: 0 }
let states: { current: unknown }[] = []
let effectDeps: (readonly unknown[] | undefined)[] = []
let refs: { current: unknown }[] = []
let pending: (() => void)[] = []

/** Forget all hook state, as if React mounted the panel again. */
export function remount() {
  states = []
  effectDeps = []
  refs = []
}

beforeEach(() => {
  remount()
  vi.mocked(useState).mockImplementation((initial?: unknown) => {
    const state = (states[counters.state++] ??= {
      current: typeof initial === 'function' ? initial() : initial,
    })
    const set = (next: unknown) =>
      void (state.current = typeof next === 'function' ? next(state.current) : next)
    return [state.current, set]
  })
  // Effects run after the render, again only when a dependency changes.
  vi.mocked(useEffect).mockImplementation((effect, deps) => {
    const index = counters.effect++
    const previous = effectDeps[index]
    if (!deps || !previous || deps.some((value, i) => !Object.is(value, previous[i]))) {
      effectDeps[index] = deps
      pending.push(effect as () => void)
    }
  })
  vi.mocked(useRef).mockImplementation(
    (initial?: unknown) => (refs[counters.ref++] ??= { current: initial }) as never,
  )
  vi.mocked(useQueryClient).mockReturnValue({ invalidateQueries } as never)
  chat = {
    messages: [],
    sendMessage: vi.fn(async () => {}),
    setMessages: vi.fn(),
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

export function nodes(children: ReactNode): Node[] {
  return Children.toArray(children).flatMap((node) =>
    isValidElement<Node['props']>(node)
      ? [
          node,
          ...nodes(node.props.children),
          ...nodes(node.props.actions as ReactNode),
          ...nodes(node.props.footer as ReactNode),
        ]
      : [],
  )
}

export function text(children: ReactNode): string {
  return Children.toArray(children)
    .map((node) => (isValidElement<Node['props']>(node) ? text(node.props.children) : String(node)))
    .join('')
}

export const lessonTitle = 'Present tense of "to be"'

// The panel's own child components, expanded so their bindings can be driven.
const OWN = new Set([
  'TutorComposer',
  'ContinuedConversation',
  'TutorWelcome',
  'StyleToggle',
  'TutorActivityBar',
  'TutorPracticeExercise',
  'SaveToNotesButton',
  'FocusChip',
  'PassageUsed',
  'TutorEarlierMessages',
  'TutorThreadControls',
  'TutorThreadAlerts',
  'TutorTurnStatus',
])

const offers = (node: Node, id: string) =>
  (node.props.options as { value: string }[] | undefined)?.some(({ value }) => value === id)

type PanelProps = Parameters<typeof TutorPanel>[0]

/** Renders the available tutor, expanding its own child components, then runs effects. */
export function render(props: Partial<PanelProps> = {}) {
  counters.state = counters.effect = counters.ref = 0
  pending = []
  const panel = TutorPanel({
    available: true,
    courseId: 'course',
    lessonId: 'lesson',
    lessonTitle,
    open: true,
    onOpenChange: vi.fn(),
    ...props,
  })
  const expand = (node: ReactNode): ReactNode => {
    if (!isValidElement<Node['props']>(node)) return node
    if (OWN.has((node.type as { name?: string }).name ?? '')) {
      return expand((node.type as (props: unknown) => ReactNode)(node.props))
    }
    const { children: nested, actions } = node.props
    // Panel header controls (SheetContent `actions`) are part of the panel too.
    const header = {
      ...(actions === undefined ? {} : { actions: expand(actions as ReactNode) }),
      ...(node.props.footer === undefined
        ? {}
        : { footer: expand(node.props.footer as ReactNode) }),
    }
    // Leave render-prop children (Field) callable.
    if (typeof nested === 'function' || nested === undefined) {
      return { ...node, props: { ...node.props, ...header } } as Node
    }
    const children = Children.map(nested, expand)
    return { ...node, props: { ...node.props, ...header, children } } as Node
  }
  const tree = expand((panel.type as (props: unknown) => ReactNode)(panel.props))
  for (const effect of pending.splice(0)) effect()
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
    /** Confirms the dialog whose confirm button reads `label`, as the learner would. */
    confirm: (label: string) =>
      (
        all.find(
          (node) =>
            (node.type as { name?: string }).name === 'ConfirmDialog' &&
            (node.props.copy as { confirm: string }).confirm === label,
        )!.props.onConfirm as () => Promise<unknown>
      )(),
    // A mode or style choice, read from the select that offers it.
    style: (id: string) => {
      const select = all.find((node) => offers(node, id))!.props
      return {
        props: {
          checked: select.value === id,
          onChange: () => (select.onValueChange as (value: string) => void)(id),
        },
      }
    },
    choices: all.flatMap((node) =>
      ((node.props.options as { label: string }[] | undefined) ?? []).map(({ label }) => label),
    ),
    scroll: (element: object) =>
      (
        all.find((node) => typeof node.props.onScroll === 'function')!.props.onScroll as (
          event: object,
        ) => void
      )({ currentTarget: element }),
    copy: text(tree),
  }
}

export const say = (id: string, role: 'user' | 'assistant', content: string) => ({
  id,
  role,
  parts: [{ type: 'text' as const, content }],
})

export function type(value: string) {
  ;(render().textarea!.onChange as (event: object) => void)({ target: { value } })
}

export const settle = () => new Promise((resolve) => setImmediate(resolve))

/** A persisted lesson thread as the API returns it. */
export const restoredThread = (
  messages: [string, 'user' | 'assistant', string, number][],
  hasMore = false,
) =>
  ({
    thread: {
      id: 'thread-1',
      courseId: 'course',
      lessonId: 'lesson',
      title: 'New conversation',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      hasMore,
      messages: messages.map(([id, role, content, position]) => ({
        id,
        role,
        content,
        style: null,
        activityMode: null,
        position,
        createdAt: '2026-01-01T00:00:00.000Z',
      })),
    },
  }) as never
