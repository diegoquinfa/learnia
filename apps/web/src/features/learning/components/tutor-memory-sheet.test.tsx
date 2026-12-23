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
  return {
    all,
    select: (option: string) =>
      all.find(
        (node) =>
          node.type === Select &&
          (node.props.options as { value: string }[]).some(({ value }) => value === option),
      ),
    rows: all.filter((node) => node.type === 'li').map((node) => textOf(node.props.children)),
    copy: textOf(tree),
    button,
    click: (label: string) => (button(label)!.props.onClick as () => void)(),
    checkboxes: all.filter((node) => node.props.type === 'checkbox'),
    textarea: all.find((node) => node.type === Textarea),
    input: all.find((node) => node.type === Input),
  }
}

const change = (node: Node, value: string) =>
  (node.props.onChange as (event: object) => void)({ target: { value } })

const off = {
  settings: { memoryEnabled: false, automaticCaptureEnabled: false, recallEnabled: true },
}

it('shows the memory, automatic capture and recall toggles with a hint, and sends each patch', () => {
  const h = handlers()
  const view = render(h)
  expect(view.checkboxes.map((node) => node.props.checked)).toEqual([true, true, true])
  expect(view.copy).toContain('When off, the tutor asks before saving.')
  const patches = [
    { memoryEnabled: false },
    { automaticCaptureEnabled: false },
    { recallEnabled: false },
  ]
  for (const [index, patch] of patches.entries()) {
    ;(render(h).checkboxes[index]!.props.onChange as (event: object) => void)({
      target: { checked: false },
    })
    expect(h.onSettings).toHaveBeenCalledWith(patch)
  }
})

it('shows only the memory switch while off, says nothing is used or saved, and keeps the list', () => {
  const view = render(handlers(), off)
  expect(view.checkboxes).toHaveLength(1)
  expect(view.copy).toContain('Off: the tutor does not use or save anything.')
  expect(view.copy).toContain('Use football examples.')
})

it('lists every memory once, each saying where it applies', () => {
  const view = render()
  expect(view.rows).toHaveLength(2)
  expect(view.rows[0]).toContain('Use football examples.Study method · This course only')
  expect(view.rows[1]).toContain('Explain in Spanish everywhere.Explanation style · All courses')
})

it('shows an empty state when nothing is saved', () => {
  const view = render(handlers(), { courseMemories: [], learnerMemories: [] })
  expect(view.copy).toContain('No memories here yet.')
})

const pick = (h: ReturnType<typeof handlers>, option: string, value = option) =>
  (render(h).select(option)!.props.onValueChange as (value: string) => void)(value)

it('keeps the add form closed until asked for', () => {
  expect(render().input).toBeUndefined()
  render().click('Add memory')
  expect(render().input).toBeDefined()
  render().click('Cancel')
  expect(render().input).toBeUndefined()
})

it('adds a free note as an independent observation whose key never carries its content', () => {
  const h = handlers()
  render(h).click('Add memory')
  change(render(h).input!, '  Prefer exercises first.  ')
  render(h).click('Save')
  expect(h.onAdd).toHaveBeenCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'observation',
    topicKey: 'learning/note',
    content: 'Prefer exercises first.',
    captureMode: 'manual',
  })

  render(h).click('Add memory')
  pick(h, 'learner')
  change(render(h).input!, 'Always explain simply.')
  render(h).click('Save')
  expect(h.onAdd).toHaveBeenLastCalledWith(
    expect.objectContaining({ scope: 'learner', content: 'Always explain simply.' }),
  )
  expect(h.onAdd.mock.lastCall![0]).not.toHaveProperty('courseId')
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

it('forgets a memory with the whole record', () => {
  const h = handlers()
  render(h).click('Forget')
  expect(h.onForget).toHaveBeenCalledWith(courseRecord)
})

it('goes back to the previous version from the editor, only when there is one', () => {
  const h = handlers()
  expect(render(h).button('Previous version')).toBeUndefined()
  render(h).click('Edit')
  render(h).click('Previous version')
  expect(h.onUndo).toHaveBeenCalledWith(courseRecord)
  expect(render(h).textarea).toBeUndefined()

  const first = { courseMemories: [record({ revision: 1 })] }
  render(h, first).click('Edit')
  expect(render(h, first).button('Previous version')).toBeUndefined()
})

it('clears this course only when it has its own memories', () => {
  const h = handlers()
  const view = render(h)
  expect(view.copy).toContain('Memories for all courses are kept.')
  view.click('Delete this course')
  expect(h.onClearCourse).toHaveBeenCalledTimes(1)
  expect(h.onForget).not.toHaveBeenCalled()
  expect(render(h, { courseMemories: [] }).button('Delete this course')).toBeUndefined()
})

it('exports Toggle for labelled checkboxes', () => {
  expect(typeof Toggle).toBe('function')
})

it('saves a semantic preference under its stable key, revision-checked against the same scope', () => {
  const h = handlers()
  render(h).click('Add memory')
  expect(
    (render(h).select('learning/note')!.props.options as { label: string }[]).map((o) => o.label),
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
  render(h).click('Save')
  expect(h.onAdd).toHaveBeenLastCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'preference',
    topicKey: 'learning/pace',
    content: 'One step at a time.',
    captureMode: 'manual',
  })

  render(h).click('Add memory')
  pick(h, 'learning/note', 'learning/method')
  change(render(h).input!, 'Quiz me first.')
  render(h).click('Save')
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
  expect(view.copy).toContain('Pace · This course only · Saved automatically')
  expect(view.copy).toContain('manual-use-maps · This course only')
  expect(view.copy).toContain('Use maps.')
  view.click('Edit')
  const editing = render(h, memories)
  expect(editing.textarea!.props.value).toBe('Use maps.')
  change(editing.textarea!, 'Use city maps.')
  render(h, memories).click('Save')
  expect(h.onEdit).toHaveBeenCalledWith(legacy, 'Use city maps.')
})

it('replaces Forget on a course override with going back to the all-courses one', () => {
  const learnerMethod = record({
    ...learnerRecord,
    topicKey: 'learning/method',
    content: 'Theory first.',
  })
  const h = handlers()
  const view = render(h, { learnerMemories: [learnerMethod] })
  expect(view.rows[1]).toContain('Study method · All courses · Replaced in this course')
  expect(view.rows[0]).not.toContain('Forget')
  view.click('Use the all-courses one')
  expect(h.onForget).toHaveBeenCalledWith(courseRecord)
})

it('changes an all-courses preference for this course only, from its own editor', () => {
  const h = handlers()
  const memories = { courseMemories: [], learnerMemories: [learnerRecord] }
  render(h, memories).click('Edit')
  ;(render(h, memories).select('course')!.props.onValueChange as (value: string) => void)('course')
  change(render(h, memories).textarea!, 'Explain in English here.')
  render(h, memories).click('Save')
  expect(h.onEdit).not.toHaveBeenCalled()
  expect(h.onAdd).toHaveBeenCalledWith({
    scope: 'course',
    courseId: 'course',
    kind: 'preference',
    topicKey: 'learning/style',
    content: 'Explain in English here.',
    captureMode: 'manual',
  })

  render(h, memories).click('Edit')
  change(render(h, memories).textarea!, 'Explain in Spanish.')
  render(h, memories).click('Save')
  expect(h.onEdit).toHaveBeenCalledWith(learnerRecord, 'Explain in Spanish.')
})

it('offers no course choice for notes, course memories or while memory is off', () => {
  for (const memories of [
    { courseMemories: [courseRecord], learnerMemories: [] },
    {
      courseMemories: [],
      learnerMemories: [record({ ...learnerRecord, topicKey: 'learning/note' })],
    },
    { courseMemories: [], learnerMemories: [learnerRecord], ...off },
  ]) {
    states = []
    render(handlers(), memories).click('Edit')
    expect(render(handlers(), memories).select('course')).toBeUndefined()
  }
})

it('blocks new saves while off but keeps edit, forget and clear available', () => {
  const view = render(handlers(), off)
  expect(view.button('Add memory')!.props.disabled).toBe(true)
  expect(view.copy).toContain('Turn memory on to add new memories')
  for (const label of ['Edit', 'Forget', 'Delete this course']) {
    expect(view.button(label)!.props.disabled).toBeFalsy()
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
