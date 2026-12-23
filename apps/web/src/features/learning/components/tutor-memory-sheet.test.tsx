import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Select } from '#/shared/ui/select'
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
  if (['Toggle', 'MemoryError'].includes((node.type as { name?: string }).name ?? '')) {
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
    all,
    select: all.find((node) => node.type === Select),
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

it('shows the memory, automatic capture and recall toggles with a hint, and sends each patch', () => {
  const h = handlers()
  const view = render(h)
  expect(view.checkboxes).toHaveLength(3)
  expect(view.checkboxes.map((node) => node.props.checked)).toEqual([true, true, true])
  expect(view.copy).toContain('When off, the tutor asks before saving.')
  const patches = [
    { memoryEnabled: false },
    { automaticCaptureEnabled: false },
    { recallEnabled: false },
  ]
  for (const [index, patch] of patches.entries()) {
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
  const rows = view.all
    .filter((node) => node.type === 'li' && textOf(node.props.children).includes('Forget'))
    .map((node) => textOf(node.props.children))
  expect(rows).toHaveLength(1)
  expect(rows[0]).toContain('Use football examples.')
  // The all-courses value appears only as the resolved preference, labelled by its source.
  expect(view.copy).toContain(
    'Explanation style: Explain in Spanish everywhere. — From all my courses',
  )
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

it('adds a free note as an independent observation whose key never carries its content', () => {
  const h = handlers()
  change(render(h).input!, '  Prefer exercises first.  ')
  render(h).click('Add memory')
  expect(h.onAdd).toHaveBeenCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'observation',
    topicKey: 'learning/note',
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

const pick = (h: ReturnType<typeof handlers>, value: string) =>
  (render(h).select!.props.onValueChange as (value: string) => void)(value)

it('saves a semantic preference under its stable key, revision-checked against the same scope', () => {
  const h = handlers()
  const view = render(h)
  expect(
    (view.select!.props.options as { value: string; label: string }[]).map((o) => o.label),
  ).toEqual([
    'Free note',
    'Name',
    'Language',
    'Explanation style',
    'Pace',
    'Study method',
    'Examples',
    'Goal',
  ])
  pick(h, 'learning/pace')
  change(render(h).input!, 'One step at a time.')
  render(h).click('Add memory')
  expect(h.onAdd).toHaveBeenLastCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'preference',
    topicKey: 'learning/pace',
    content: 'One step at a time.',
    captureMode: 'manual',
  })

  pick(h, 'learning/method')
  change(render(h).input!, 'Quiz me first.')
  render(h).click('Add memory')
  expect(h.onAdd).toHaveBeenLastCalledWith(
    expect.objectContaining({ topicKey: 'learning/method', expectedRevision: 2 }),
  )
})

it('labels semantic topics and capture source, and keeps legacy keys visible and editable', () => {
  const legacy = record({ id: 'm9', topicKey: 'manual-use-maps', content: 'Use maps.' })
  const automatic = record({ id: 'm8', topicKey: 'learning/pace', captureMode: 'automatic' })
  const h = handlers()
  const memories = { courseMemories: [legacy, courseRecord, automatic] }
  const view = render(h, memories)
  expect(view.copy).toContain('Study method · Added by you')
  expect(view.copy).toContain('Pace · Saved automatically')
  expect(view.copy).toContain('manual-use-maps · Added by you')
  expect(view.copy).toContain('Use maps.')
  view.click('Edit')
  const editing = render(h, memories)
  expect(editing.textarea!.props.value).toBe('Use maps.')
  change(editing.textarea!, 'Use city maps.')
  render(h, memories).click('Save')
  expect(h.onEdit).toHaveBeenCalledWith(legacy, 'Use city maps.')
})

it('shows the course override in effect and restores the all-courses setting by forgetting it', () => {
  const learnerStyle = record({
    ...learnerRecord,
    topicKey: 'learning/method',
    content: 'Theory first.',
  })
  const h = handlers()
  const view = render(h, { learnerMemories: [learnerStyle] })
  expect(view.copy).toContain('In effect in this course')
  expect(view.copy).toContain('Study method: Use football examples. — Set for this course')
  view.click('Use my all-courses setting')
  expect(h.onForget).toHaveBeenCalledWith(courseRecord)

  const restored = render(handlers(), { courseMemories: [], learnerMemories: [learnerStyle] })
  expect(restored.copy).toContain('Study method: Theory first. — From all my courses')
  expect(restored.button('Use my all-courses setting')).toBeUndefined()
})

it('starts a course-only override from an all-courses preference', () => {
  const h = handlers()
  const view = render(h, { courseMemories: [], learnerMemories: [learnerRecord] })
  view.click('Change for this course')
  expect(
    render(h, { courseMemories: [], learnerMemories: [learnerRecord] }).select!.props.value,
  ).toBe('learning/style')
})

it('marks an all-courses preference overridden in this course', () => {
  const learnerMethod = record({ ...learnerRecord, topicKey: 'learning/method' })
  const view = render(handlers(), { learnerMemories: [learnerMethod] })
  ;(view.tabs[1]!.props.onClick as () => void)()
  expect(render(handlers(), { learnerMemories: [learnerMethod] }).copy).toContain(
    'Overridden in this course',
  )
})

it('blocks new saves while paused but keeps edit, undo, forget and clear available', () => {
  const view = render(handlers(), {
    settings: { memoryEnabled: false, automaticCaptureEnabled: false, recallEnabled: false },
  })
  change(view.input!, 'Something new.')
  const paused = render(handlers(), {
    settings: { memoryEnabled: false, automaticCaptureEnabled: false, recallEnabled: false },
  })
  expect(paused.button('Add memory')!.props.disabled).toBe(true)
  expect(paused.copy).toContain('Turn memory on to add new memories')
  for (const label of ['Edit', 'Undo', 'Forget', 'Clear this course']) {
    expect(paused.button(label)!.props.disabled).toBeFalsy()
  }
})

it('explains provider use and that conversation history is separate', () => {
  const copy = render().copy
  expect(copy).toContain('sent with your question to the AI provider')
  expect(copy).toContain('clearing memories does not delete it')
})

it.each([
  ['revision_conflict', 'This memory changed somewhere else'],
  ['memory_disabled', 'Memory is paused, so nothing new was saved'],
  ['sensitive', 'Not saved: memories can’t hold'],
  ['trivial', 'Not saved: that note is too short'],
  ['memory_not_found', 'This memory no longer exists'],
])('shows the %s rejection as an alert', (reason, text) => {
  const view = render(handlers(), { error: { params: { reason } } })
  const alert = view.all.find((node) => node.type === InlineError)
  expect(textOf(alert!.props.children)).toContain(text)
})

it('falls back to the translated generic error for unknown failures', () => {
  const error = new Error('boom')
  const alert = render(handlers(), { error }).all.find((node) => node.type === InlineError)
  expect(alert!.props.error).toBe(error)
  expect(alert!.props.children).toBeUndefined()
})
