import type { Exercise, TutorActivityMode } from '@learnia/domain'
import { useQueryClient } from '@tanstack/react-query'
import { Children, isValidElement, useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { Textarea } from '#/shared/ui/input'
import {
  appendLessonNote,
  createFlashcard,
  recordPracticeEvidence,
  type PracticeEvidenceRecord,
} from '../api/practice.queries'
import { TutorPracticeExercise } from './tutor-practice-exercise'

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: vi.fn(),
}))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
}))
vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))
vi.mock('../api/practice.queries', () => ({
  appendLessonNote: vi.fn(async () => ({})),
  createFlashcard: vi.fn(async () => ({})),
  recordPracticeEvidence: vi.fn(async () => ({})),
}))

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
  vi.mocked(useQueryClient).mockReturnValue({ invalidateQueries: vi.fn() } as never)
  vi.mocked(recordPracticeEvidence).mockResolvedValue({} as never)
  vi.mocked(createFlashcard).mockResolvedValue({} as never)
  vi.mocked(appendLessonNote).mockResolvedValue({} as never)
})

function expand(node: ReactNode): ReactNode {
  if (!isValidElement<Node['props']>(node)) return node
  if ((node.type as { name?: string }).name === 'SaveToNotesButton') {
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

const sourceEventId = 'a1:0'

type Extra = {
  onSubmitted?: (message: string) => void
  disabled?: boolean
  recordedEvidence?: PracticeEvidenceRecord
  savedAsCard?: boolean
}

function render(
  exercise: Exercise,
  activityMode: TutorActivityMode = 'practice',
  extra: Extra = {},
) {
  counter = 0
  const tree = expand(
    TutorPracticeExercise({
      courseId: 'course',
      lessonId: 'lesson',
      exercise,
      sourceEventId,
      activityMode,
      ...extra,
    }),
  )
  const all = nodes(tree)
  const buttons = all.filter((node) => node.type === Button)
  const button = (label: string) =>
    buttons.find((node) => textOf(node.props.children).startsWith(label))
  const click = (label: string) => (button(label)!.props.onClick as () => void)()
  const radios = all.filter((node) => node.props.type === 'radio')
  const textarea = all.find((node) => node.type === Textarea)
  return { all, copy: textOf(tree), button, click, radios, textarea }
}

const settle = () => new Promise((resolve) => setImmediate(resolve))

const multipleChoice: Exercise = {
  id: 'ex-mc',
  type: 'multiple_choice',
  concept: 'agreement',
  prompt: 'She ___ a doctor.',
  options: ['are', 'is'],
  correctIndex: 1,
  hint: 'Singular subjects take a singular verb.',
  explanation: 'She takes "is".',
}

it('grades multiple choice deterministically, persists evidence, then explains', async () => {
  const view = render(multipleChoice)
  expect(view.copy).toContain('She ___ a doctor.')
  ;(view.radios[1]!.props.onChange as () => void)()
  render(multipleChoice).click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'course',
    'lesson',
    {
      concept: 'agreement',
      sourceEventId,
      activityMode: 'practice',
      exerciseType: 'multiple_choice',
      outcome: 'correct',
      hintUsed: false,
      scored: true,
    },
  )
  const after = render(multipleChoice)
  expect(after.copy).toContain('Correct')
  expect(after.copy).toContain('She takes "is".')
  expect(after.button('Submit answer')).toBeUndefined()
})

it('shows the hint before submission in practice and tracks its use', async () => {
  const view = render(multipleChoice, 'practice')
  view.click('Show hint')
  const withHint = render(multipleChoice, 'practice')
  expect(withHint.copy).toContain('Singular subjects take a singular verb.')
  ;(withHint.radios[0]!.props.onChange as () => void)()
  render(multipleChoice, 'practice').click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({ outcome: 'incorrect', hintUsed: true }),
  )
})

it('never shows the hint before submission in assess, only after', async () => {
  const before = render(multipleChoice, 'assess')
  expect(before.button('Show hint')).toBeUndefined()
  expect(before.copy).not.toContain('Singular subjects take a singular verb.')
  ;(before.radios[1]!.props.onChange as () => void)()
  render(multipleChoice, 'assess').click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({ outcome: 'correct', hintUsed: false }),
  )
  const after = render(multipleChoice, 'assess')
  after.click('Show hint')
  expect(render(multipleChoice, 'assess').copy).toContain('Singular subjects take a singular verb.')
})

it('grades gap fill against the accepted answers', async () => {
  const exercise: Exercise = {
    id: 'ex-gap',
    type: 'gap_fill',
    concept: 'agreement',
    prompt: 'She ___ a doctor.',
    acceptedAnswers: ['is'],
  }
  const view = render(exercise)
  ;(view.textarea!.props.onChange as (event: object) => void)({ target: { value: ' is ' } })
  render(exercise).click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({ exerciseType: 'gap_fill', outcome: 'correct', scored: true }),
  )
  expect(render(exercise).copy).toContain('Correct')
})

it('grades true/false deterministically', async () => {
  const exercise: Exercise = {
    id: 'ex-tf',
    type: 'true_false',
    concept: 'agreement',
    prompt: '“She are a doctor” is correct.',
    correctAnswer: false,
  }
  const view = render(exercise)
  // Options are True then False; pick False.
  ;(view.radios[1]!.props.onChange as () => void)()
  render(exercise).click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({ exerciseType: 'true_false', outcome: 'correct', scored: true }),
  )
})

it('flips a flashcard, self-checks unverified, and creates a card only on click', async () => {
  const exercise: Exercise = {
    id: 'ex-fc',
    type: 'flashcard',
    concept: 'agreement',
    front: 'She ___ a doctor.',
    back: 'is',
  }
  const view = render(exercise)
  expect(view.copy).toContain('She ___ a doctor.')
  expect(view.copy).not.toContain('is')
  expect(createFlashcard).not.toHaveBeenCalled()
  view.click('Create card')
  await settle()
  expect(createFlashcard).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'course', 'lesson', {
    sourceEventId,
    front: 'She ___ a doctor.',
    back: 'is',
    concept: 'agreement',
  })
  expect(render(exercise).copy).toContain('Card created')

  render(exercise).click('Show answer')
  const flipped = render(exercise)
  expect(flipped.copy).toContain('is')
  flipped.click('I knew this')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({
      exerciseType: 'flashcard',
      outcome: 'unverified',
      scored: false,
    }),
  )
})

it('collects an open response as unscored and unverified', async () => {
  const exercise: Exercise = {
    id: 'ex-open',
    type: 'open_response',
    concept: 'agreement',
    prompt: 'Write about a doctor you know.',
  }
  const view = render(exercise)
  ;(view.textarea!.props.onChange as (event: object) => void)({
    target: { value: 'My aunt is a doctor.' },
  })
  render(exercise).click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({
      exerciseType: 'open_response',
      outcome: 'unverified',
      scored: false,
    }),
  )
  expect(render(exercise).copy).toContain('Not scored')
})

it('collects code without executing it and reveals the starter reference after submit', async () => {
  const exercise: Exercise = {
    id: 'ex-code',
    type: 'code_exercise',
    concept: 'functions',
    prompt: 'Write a greeting function.',
    language: 'ts',
    starterCode: 'const greet = () => {}',
  }
  const view = render(exercise)
  expect(view.textarea!.props.value).toBe('const greet = () => {}')
  view.click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledWith(
    expect.anything(),
    'course',
    'lesson',
    expect.objectContaining({
      exerciseType: 'code_exercise',
      outcome: 'unverified',
      scored: false,
    }),
  )
  const after = render(exercise)
  expect(after.copy).toContain('Not scored')
  expect(after.copy).toContain('Starter code reference')
})

it('saves an exercise to notes only on the explicit click, with its answer key', async () => {
  const view = render(multipleChoice)
  expect(appendLessonNote).not.toHaveBeenCalled()
  view.click('Save to notes')
  await settle()
  expect(appendLessonNote).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'course', 'lesson', {
    contentMarkdown: expect.stringContaining('She ___ a doctor.'),
    sourceEventId: `${sourceEventId}:note`,
  })
  expect(render(multipleChoice).copy).toContain('Saved to notes')
})

const openResponse: Exercise = {
  id: 'ex-open',
  type: 'open_response',
  concept: 'agreement',
  prompt: 'Write about a doctor you know.',
}

it('hands the answer to the tutor once, only after its evidence settles', async () => {
  const onSubmitted = vi.fn()
  let save: ((result: unknown) => void) | undefined
  vi.mocked(recordPracticeEvidence).mockReturnValue(
    new Promise((resolve) => {
      save = resolve
    }) as never,
  )
  const view = render(multipleChoice, 'practice', { onSubmitted })
  ;(view.radios[1]!.props.onChange as () => void)()
  render(multipleChoice, 'practice', { onSubmitted }).click('Submit answer')
  await settle()
  // The next tutor turn must read this attempt from the database, so it waits.
  expect(onSubmitted).not.toHaveBeenCalled()
  save!({})
  await settle()
  expect(onSubmitted).toHaveBeenCalledExactlyOnceWith('I answered “is” — correct.')
  expect(recordPracticeEvidence).toHaveBeenCalledOnce()
})

it('still hands the answer over when persisting the evidence fails', async () => {
  const onSubmitted = vi.fn()
  vi.mocked(recordPracticeEvidence).mockRejectedValue(new Error('offline'))
  const view = render(openResponse, 'practice', { onSubmitted })
  ;(view.textarea!.props.onChange as (event: object) => void)({
    target: { value: 'My aunt is a doctor.' },
  })
  render(openResponse, 'practice', { onSubmitted }).click('Submit answer')
  await settle()
  expect(onSubmitted).toHaveBeenCalledExactlyOnceWith('My response:\n\nMy aunt is a doctor.')
  // The learner still sees the failed save.
  const failed = render(openResponse, 'practice', { onSubmitted }).all
  expect(failed.some((node) => node.props.error instanceof Error)).toBe(true)
})

it('takes no attempt while the tutor is answering', async () => {
  const onSubmitted = vi.fn()
  const view = render(multipleChoice, 'practice', { onSubmitted, disabled: true })
  ;(view.radios[1]!.props.onChange as () => void)()
  const busy = render(multipleChoice, 'practice', { onSubmitted, disabled: true })
  expect(busy.button('Submit answer')!.props.disabled).toBe(true)
  busy.click('Submit answer')
  await settle()
  expect(recordPracticeEvidence).not.toHaveBeenCalled()
  expect(onSubmitted).not.toHaveBeenCalled()
})

it('hands over a flashcard self-check and an answered exercise only once', async () => {
  const onSubmitted = vi.fn()
  const flashcard: Exercise = {
    id: 'ex-fc',
    type: 'flashcard',
    concept: 'agreement',
    front: 'She ___ a doctor.',
    back: 'is',
  }
  render(flashcard, 'practice', { onSubmitted }).click('Show answer')
  render(flashcard, 'practice', { onSubmitted }).click('Still learning')
  await settle()
  expect(onSubmitted).toHaveBeenCalledExactlyOnceWith(
    'Flashcard “She ___ a doctor.”: I need to review it.',
  )
  // The card is answered: its self-check is gone, so no second turn can start.
  expect(render(flashcard, 'practice', { onSubmitted }).button('Still learning')).toBeUndefined()
})

it('hides Save to notes before submission in assess mode so the answer key never leaks', async () => {
  const before = render(multipleChoice, 'assess')
  expect(before.button('Save to notes')).toBeUndefined()
  ;(before.radios[1]!.props.onChange as () => void)()
  render(multipleChoice, 'assess').click('Submit answer')
  await settle()
  expect(render(multipleChoice, 'assess').button('Save to notes')).toBeDefined()
})

it('hydrates submitted and savedAsCard states from persisted summary after reload', () => {
  const recordedEvidence: PracticeEvidenceRecord = {
    id: 'ev-1',
    userId: 'u1',
    courseId: 'course',
    lessonId: 'lesson',
    concept: 'agreement',
    sourceEventId,
    activityMode: 'practice',
    exerciseType: 'multiple_choice',
    outcome: 'correct',
    hintUsed: false,
    scored: true,
    createdAt: '2026-12-12T00:00:00.000Z',
  }
  const hydrated = render(multipleChoice, 'practice', { recordedEvidence })
  expect(hydrated.button('Submit answer')).toBeUndefined()
  expect(hydrated.copy).toContain('Correct')

  states = []
  const flashcard: Exercise = {
    id: 'ex-fc',
    type: 'flashcard',
    concept: 'agreement',
    front: 'She ___ a doctor.',
    back: 'is',
  }
  const savedCard = render(flashcard, 'practice', { savedAsCard: true })
  expect(savedCard.button('Create card')!.props.disabled).toBe(true)
  expect(savedCard.copy).toContain('Card created')
})

it('exposes onRetry on the save error so a failed evidence write can be retried', async () => {
  vi.mocked(recordPracticeEvidence).mockRejectedValueOnce(new Error('offline'))
  const view = render(openResponse, 'practice')
  ;(view.textarea!.props.onChange as (event: object) => void)({
    target: { value: 'My aunt is a doctor.' },
  })
  render(openResponse, 'practice').click('Submit answer')
  await settle()
  const errorNode = render(openResponse, 'practice').all.find(
    (node) => node.props.error instanceof Error,
  )
  expect(errorNode?.props.onRetry).toBeTypeOf('function')
  vi.mocked(recordPracticeEvidence).mockResolvedValueOnce({} as never)
  ;(errorNode!.props.onRetry as () => void)()
  await settle()
  expect(recordPracticeEvidence).toHaveBeenCalledTimes(2)
})
