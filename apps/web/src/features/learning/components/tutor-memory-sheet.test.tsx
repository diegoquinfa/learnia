import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { Field } from '#/shared/ui/field'
import { Input, Textarea } from '#/shared/ui/input'
import type { MemoryRecordResponse } from '../api/memory.queries'
import { Toggle, TutorMemoryControls } from './tutor-memory-sheet'

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: vi.fn(),
}))
vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))

type Node = ReactElement<Record<string, unknown> & { children?: ReactNode }>

let states: { current: unknown }[] = []
let counter = 0

beforeEach(() => {
  states = []
  vi.clearAllMocks()
  vi.mocked(useState).mockImplementation((initial?: unknown) => {
    const state = (states[counter++] ??= {
      current: typeof initial === 'function' ? (initial as () => unknown)() : initial,
    })
    const set = (next: unknown) =>
      void (state.current = typeof next === 'function' ? next(state.current) : next)
    return [state.current, set]
  })
})

const record = (overrides: Partial<MemoryRecordResponse> = {}): MemoryRecordResponse => ({
  id: 'm1',
  userId: 'u1',
  scope: 'course',
  courseId: 'course',
  lessonId: null,
  kind: 'preference',
  topicKey: 'learning/method',
  content: 'Use football examples.',
  captureMode: 'manual',
  status: 'active',
  sourceEventId: null,
  revision: 2,
  expiresAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

const courseRecord = record()
const learnerRecord = record({
  id: 'm2',
  scope: 'learner',
  courseId: null,
  topicKey: 'learning/style',
  content: 'Explain in Spanish everywhere.',
  revision: 5,
})

function expand(node: ReactNode): ReactNode {
  if (!isValidElement<Node['props']>(node)) return node
  if (node.type === Field) {
    const children = (
      node.props as unknown as { children: (control: object) => ReactNode }
    ).children({
      id: 'control',
      'aria-invalid': undefined,
      'aria-describedby': undefined,
    })
    return { ...node, props: { ...node.props, children: expand(children) } } as Node
  }
  if ((node.type as { name?: string }).name === 'Toggle') {
    return expand((node.type as (props: unknown) => ReactNode)(node.props))
  }
  const { children } = node.props
  if (typeof children === 'function' || children === undefined) return node
  return { ...node, props: { ...node.props, children: Children.map(children, expand) } } as Node
}

const nodes = (tree: ReactNode): Node[] =>
  Children.toArray(tree).flatMap((node) =>
    isValidElement<Node['props']>(node) ? [node, ...nodes(node.props.children)] : [],
  )

const textOf = (tree: ReactNode): string =>
  Children.toArray(tree)
    .map((node) =>
      isValidElement<Node['props']>(node) ? textOf(node.props.children) : String(node),
    )
    .join('')

const handlers = () => ({
  onSettings: vi.fn(),
  onAdd: vi.fn(),
  onEdit: vi.fn(),
  onUndo: vi.fn(),
  onForget: vi.fn(),
  onClearCourse: vi.fn(),
})

function render(
  h = handlers(),
  overrides: Partial<Parameters<typeof TutorMemoryControls>[0]> = {},
) {
  counter = 0
  const tree = expand(
    TutorMemoryControls({
      courseId: 'course',
      settings: { memoryEnabled: true, automaticCaptureEnabled: true, recallEnabled: true },
      courseMemories: [courseRecord],
      learnerMemories: [learnerRecord],
      ...h,
      ...overrides,
    }),
  )
  const all = nodes(tree)
  const buttons = all.filter((node) => node.type === Button)
  const button = (label: string) =>
    buttons.find((node) => textOf(node.props.children).startsWith(label))
  const tabs = all.filter((node) => node.props.role === 'tab')
  return {
    copy: textOf(tree),
    button,
    click: (label: string) => (button(label)!.props.onClick as () => void)(),
    tabs,
    checkboxes: all.filter((node) => node.props.type === 'checkbox'),
    textarea: all.find((node) => node.type === Textarea),
    input: all.find((node) => node.type === Input),
  }
}

const change = (node: Node, value: string) =>
  (node.props.onChange as (event: object) => void)({ target: { value } })

it('shows the three toggles and sends each patch', () => {
  const h = handlers()
  const view = render(h)
  expect(view.checkboxes).toHaveLength(3)
  expect(view.checkboxes.map((node) => node.props.checked)).toEqual([true, true, true])
  for (const [index, patch] of [
    { memoryEnabled: false },
    { automaticCaptureEnabled: false },
    { recallEnabled: false },
  ].entries()) {
    const nodesList = render(h).checkboxes
    ;(nodesList[index]!.props.onChange as (event: object) => void)({
      target: { checked: false },
    })
    expect(h.onSettings).toHaveBeenCalledWith(patch)
  }
})

it('keeps the list visible when paused and says tutoring still works', () => {
  const view = render(handlers(), {
    settings: { memoryEnabled: false, automaticCaptureEnabled: false, recallEnabled: false },
  })
  expect(view.copy).toContain('Memory is paused. Tutoring still works')
  expect(view.copy).toContain('Use football examples.')
})

it('switches between this course and all my courses without mixing them', () => {
  const view = render()
  expect(view.copy).toContain('Use football examples.')
  expect(view.copy).not.toContain('Explain in Spanish everywhere.')
  expect(view.tabs.map((node) => textOf(node.props.children))).toEqual([
    'This course',
    'All my courses',
  ])
  expect(view.tabs[0]!.props['aria-selected']).toBe(true)
  ;(view.tabs[1]!.props.onClick as () => void)()
  const learner = render()
  expect(learner.tabs[1]!.props['aria-selected']).toBe(true)
  expect(learner.copy).toContain('Explain in Spanish everywhere.')
  expect(learner.copy).not.toContain('Use football examples.')
})

it('shows an empty state for an empty scope', () => {
  const view = render(handlers(), { courseMemories: [], learnerMemories: [] })
  expect(view.copy).toContain('No memories here yet.')
})

it('adds a manual memory in the visible scope', () => {
  const h = handlers()
  change(render(h).input!, '  Prefer exercises first.  ')
  render(h).click('Add memory')
  expect(h.onAdd).toHaveBeenCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'preference',
    topicKey: expect.stringMatching(/^manual-/),
    content: 'Prefer exercises first.',
    captureMode: 'manual',
  })

  const learnerHandlers = handlers()
  const view = render(learnerHandlers)
  ;(view.tabs[1]!.props.onClick as () => void)()
  change(render(learnerHandlers).input!, 'Always explain simply.')
  render(learnerHandlers).click('Add memory')
  expect(learnerHandlers.onAdd).toHaveBeenCalledWith(
    expect.objectContaining({ scope: 'learner', content: 'Always explain simply.' }),
  )
  expect(learnerHandlers.onAdd.mock.calls[0]![0]).not.toHaveProperty('courseId')
})

it('edits a memory inline with its current content as the draft', () => {
  const h = handlers()
  render(h).click('Edit')
  const editing = render(h)
  expect(editing.textarea!.props.value).toBe('Use football examples.')
  change(editing.textarea!, 'Use sport examples.')
  render(h).click('Save')
  expect(h.onEdit).toHaveBeenCalledWith(courseRecord, 'Use sport examples.')
})

it('undoes and forgets a memory with the whole record (revision lives on it)', () => {
  const h = handlers()
  render(h).click('Undo')
  expect(h.onUndo).toHaveBeenCalledWith(courseRecord)
  render(h).click('Forget')
  expect(h.onForget).toHaveBeenCalledWith(courseRecord)
  expect(courseRecord.revision).toBe(2)
})

it('clears this course only from the course view, leaving learner-wide memories intact', () => {
  const h = handlers()
  const view = render(h)
  expect(view.copy).toContain('Learner-wide memories stay intact.')
  view.click('Clear this course')
  expect(h.onClearCourse).toHaveBeenCalledTimes(1)
  expect(h.onForget).not.toHaveBeenCalled()

  ;(view.tabs[1]!.props.onClick as () => void)()
  expect(render(h).button('Clear this course')).toBeUndefined()
})

it('exports Toggle for labelled checkboxes', () => {
  expect(typeof Toggle).toBe('function')
})
