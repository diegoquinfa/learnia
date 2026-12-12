import type { Exercise } from '@learnia/domain'
import { expect, it } from 'vitest'
import {
  buildPracticeEventId,
  exerciseToNoteMarkdown,
  formatExerciseSubmission,
  hasPendingExercise,
  parsePracticeExercises,
  practiceSourceEventId,
  segmentsText,
} from './tutor-practice'

const multipleChoice = {
  id: 'ex-1',
  type: 'multiple_choice',
  concept: 'third-person agreement',
  prompt: 'She ___ a doctor.',
  options: ['are', 'is'],
  correctIndex: 1,
  hint: 'Singular subject.',
  explanation: 'She takes "is".',
}

const block = (value: unknown) => `\`\`\`practice-exercise\n${JSON.stringify(value)}\n\`\`\``

it('extracts a valid fenced exercise and keeps the surrounding text', () => {
  const segments = parsePracticeExercises(
    `Try this.\n\n${block(multipleChoice)}\n\nGood luck.`,
    'a1',
  )
  expect(segments).toEqual([
    { kind: 'text', text: 'Try this.' },
    {
      kind: 'exercise',
      exercise: multipleChoice,
      sourceEventId: practiceSourceEventId('a1', 0),
    },
    { kind: 'text', text: 'Good luck.' },
  ])
})

it('gives each exercise in a message a stable, distinct source event', () => {
  const segments = parsePracticeExercises(
    `${block(multipleChoice)}\n${block({ ...multipleChoice, id: 'ex-2' })}`,
    'msg-9',
  )
  const ids = segments.flatMap((s) => (s.kind === 'exercise' ? [s.sourceEventId] : []))
  expect(ids).toEqual([practiceSourceEventId('msg-9', 0), practiceSourceEventId('msg-9', 1)])
  expect(practiceSourceEventId('msg-9', 0)).toBe(practiceSourceEventId('msg-9', 0))
})

it('drops malformed exercise blocks instead of leaking their raw answer keys', () => {
  const brokenJson = '```practice-exercise\n{not json}\n```'
  const invalid = block({ ...multipleChoice, correctIndex: 9 })
  const segments = parsePracticeExercises(`Before ${brokenJson} ${invalid} after`, 'a1')
  expect(segments).toEqual([
    { kind: 'text', text: 'Before' },
    { kind: 'text', text: 'after' },
  ])
  const rendered = JSON.stringify(segments)
  for (const key of ['hint', 'correctIndex', 'correctAnswer', 'acceptedAnswers', 'Singular']) {
    expect(rendered, key).not.toContain(key)
  }
})

it('leaves text without exercise blocks untouched', () => {
  expect(parsePracticeExercises('Plain answer.', 'a1')).toEqual([
    { kind: 'text', text: 'Plain answer.' },
  ])
  expect(parsePracticeExercises('```js\nconst x = 1\n```', 'a1')).toEqual([
    { kind: 'text', text: '```js\nconst x = 1\n```' },
  ])
})

const emitted = {
  id: 'diagnostico-to-be-1',
  type: 'multiple_choice',
  concept: 'El verbo to be en presente',
  question: 'She ___ a teacher.',
  options: ['am', 'is', 'are'],
  correctIndex: 1,
}
const normalizedEmitted = {
  id: 'diagnostico-to-be-1',
  type: 'multiple_choice',
  concept: 'El verbo to be en presente',
  prompt: 'She ___ a teacher.',
  options: ['am', 'is', 'are'],
  correctIndex: 1,
}

it('normalizes a tutor payload that uses "question" instead of "prompt"', () => {
  expect(parsePracticeExercises(block(emitted), 'a1')).toEqual([
    {
      kind: 'exercise',
      exercise: normalizedEmitted,
      sourceEventId: practiceSourceEventId('a1', 0),
    },
  ])
})

it('renders an exercise emitted in a json or bare fence instead of raw JSON', () => {
  for (const fence of ['json', '']) {
    const segments = parsePracticeExercises(
      `Here:\n\n\`\`\`${fence}\n${JSON.stringify(emitted)}\n\`\`\``,
      'a1',
    )
    expect(segments, fence).toEqual([
      { kind: 'text', text: 'Here:' },
      {
        kind: 'exercise',
        exercise: normalizedEmitted,
        sourceEventId: practiceSourceEventId('a1', 0),
      },
    ])
  }
})

it('leaves non-exercise json code blocks as plain text', () => {
  for (const payload of [
    { name: 'learnia', version: 2 },
    { type: 'module', main: 'index.js' },
    ['a', 'b'],
  ]) {
    const text = `\`\`\`json\n${JSON.stringify(payload)}\n\`\`\``
    expect(parsePracticeExercises(text, 'a1'), text).toEqual([{ kind: 'text', text }])
  }
})

it('strips an unclosed exercise block so hint and answer keys never leak while streaming', () => {
  const unclosed = `\`\`\`practice-exercise\n${JSON.stringify(multipleChoice)}`
  const segments = parsePracticeExercises(`Try this.\n\n${unclosed}`, 'a1')
  expect(segments).toEqual([{ kind: 'text', text: 'Try this.\n\n' }])
  const rendered = JSON.stringify(segments)
  expect(rendered).not.toContain('practice-exercise')
  expect(rendered).not.toContain('Singular subject.')
  expect(rendered).not.toContain('correctIndex')
  expect(rendered).not.toContain('hint')
  expect(hasPendingExercise(`Try this.\n\n${unclosed}`)).toBe(true)
  expect(hasPendingExercise(`Try this.\n\n${block(multipleChoice)}`)).toBe(false)
  expect(hasPendingExercise('Plain answer.')).toBe(false)
})

it('strips only the trailing unclosed block, keeping a closed exercise before it', () => {
  const unclosed = `\`\`\`practice-exercise\n${JSON.stringify({ ...multipleChoice, id: 'ex-2' })}`
  const segments = parsePracticeExercises(`${block(multipleChoice)}\n\n${unclosed}`, 'a1')
  expect(segments).toEqual([
    {
      kind: 'exercise',
      exercise: multipleChoice,
      sourceEventId: practiceSourceEventId('a1', 0),
    },
  ])
})

it('keeps practice event ids within 128 chars even with suffixes like :note', () => {
  const longId = 'm'.repeat(500)
  expect(buildPracticeEventId(longId, ':note').length).toBeLessThanOrEqual(128)
  expect(buildPracticeEventId(longId, ':note')).toMatch(/:note$/)
  expect(practiceSourceEventId(longId, 0).length).toBeLessThanOrEqual(128)
  expect(`${practiceSourceEventId(longId, 0)}:note`.length).toBeLessThanOrEqual(128)
  expect(practiceSourceEventId('a1', 0)).toBe('a1:0')
  expect(buildPracticeEventId('a1', ':note')).toBe('a1:note')
})

it('turns an exercise into note markdown with its answer key', () => {
  const note = exerciseToNoteMarkdown(multipleChoice as never)
  expect(note).toContain('She ___ a doctor.')
  expect(note).toContain('is')
  expect(note).toContain('She takes "is".')
})

it('keeps only the prose of a parsed answer', () => {
  const segments = parsePracticeExercises(
    `Try this.\n\n${block(multipleChoice)}\n\nGood luck.`,
    'a1',
  )
  expect(segmentsText(segments)).toBe('Try this.\n\nGood luck.')
  expect(segmentsText(parsePracticeExercises(block(multipleChoice), 'a1'))).toBe('')
})

const gapFill: Exercise = {
  id: 'ex-gap',
  type: 'gap_fill',
  concept: 'agreement',
  prompt: 'She ___ a doctor.',
  acceptedAnswers: ['is'],
}

const trueFalse: Exercise = {
  id: 'ex-tf',
  type: 'true_false',
  concept: 'agreement',
  prompt: '“She are a doctor” is correct.',
  correctAnswer: false,
}

const flashcard: Exercise = {
  id: 'ex-fc',
  type: 'flashcard',
  concept: 'agreement',
  front: 'She ___ a doctor.',
  back: 'is',
}

const openResponse: Exercise = {
  id: 'ex-open',
  type: 'open_response',
  concept: 'agreement',
  prompt: 'Write about a doctor you know.',
}

const codeExercise: Exercise = {
  id: 'ex-code',
  type: 'code_exercise',
  concept: 'functions',
  prompt: 'Write a greeting function.',
  language: 'ts',
  starterCode: 'const greet = () => {}',
}

it('reports a multiple-choice attempt as the option chosen and its outcome', () => {
  expect(
    formatExerciseSubmission(multipleChoice as never, {
      outcome: 'correct',
      hintUsed: false,
      selectedIndex: 1,
    }),
  ).toBe('I answered “is” — correct.')
  expect(
    formatExerciseSubmission(multipleChoice as never, {
      outcome: 'incorrect',
      hintUsed: true,
      selectedIndex: 0,
    }),
  ).toBe('I answered “are” — incorrect. I used the hint.')
})

it('reports a gap fill and a true/false attempt with its outcome', () => {
  expect(
    formatExerciseSubmission(gapFill, { outcome: 'correct', hintUsed: false, text: 'is' }),
  ).toBe('I answered “is” — correct.')
  expect(
    formatExerciseSubmission(gapFill, { outcome: 'incorrect', hintUsed: true, text: 'are' }),
  ).toBe('I answered “are” — incorrect. I used the hint.')
  expect(
    formatExerciseSubmission(trueFalse, { outcome: 'correct', hintUsed: false, value: false }),
  ).toBe('I answered False — correct.')
  expect(
    formatExerciseSubmission(trueFalse, { outcome: 'incorrect', hintUsed: false, value: true }),
  ).toBe('I answered True — incorrect.')
  // Only grading says correct or incorrect; an ungraded attempt never claims either.
  expect(
    formatExerciseSubmission(trueFalse, { outcome: 'unverified', hintUsed: false, value: true }),
  ).toBe('I answered True — not graded.')
})

it('reports a flashcard self-check against its front', () => {
  expect(
    formatExerciseSubmission(flashcard, { outcome: 'unverified', hintUsed: false, known: true }),
  ).toBe('Flashcard “She ___ a doctor.”: I knew it.')
  expect(
    formatExerciseSubmission(flashcard, { outcome: 'unverified', hintUsed: false, known: false }),
  ).toBe('Flashcard “She ___ a doctor.”: I need to review it.')
})

it('hands a written response and code back for feedback, never a verdict', () => {
  expect(
    formatExerciseSubmission(openResponse, {
      outcome: 'unverified',
      hintUsed: false,
      text: 'My aunt is a doctor.',
    }),
  ).toBe('My response:\n\nMy aunt is a doctor.')
  expect(
    formatExerciseSubmission(openResponse, {
      outcome: 'unverified',
      hintUsed: true,
      text: 'My aunt is a doctor.',
    }),
  ).toBe('My response:\n\nMy aunt is a doctor.\n\nI used the hint.')
  expect(
    formatExerciseSubmission(codeExercise, {
      outcome: 'unverified',
      hintUsed: false,
      text: 'const greet = () => "hi"',
    }),
  ).toBe('My ts solution:\n\n```ts\nconst greet = () => "hi"\n```')
})

it('bounds a long answer so one attempt cannot fill the turn', () => {
  const message = formatExerciseSubmission(openResponse, {
    outcome: 'unverified',
    hintUsed: false,
    text: 'a'.repeat(9000),
  })
  expect(message.length).toBeLessThan(2100)
  expect(message.endsWith('…')).toBe(true)
  const quoted = formatExerciseSubmission(gapFill, {
    outcome: 'incorrect',
    hintUsed: false,
    text: 'a'.repeat(9000),
  })
  expect(quoted.length).toBeLessThan(600)
})

it('hides unclosed json or unlabelled exercise fences while streaming so answers never leak', () => {
  const streamingJson =
    'Try this:\n\n```json\n{"type":"multiple_choice","prompt":"She ___ a doctor.","options":["are","is"],"correctIndex":1'
  expect(hasPendingExercise(streamingJson)).toBe(true)
  expect(parsePracticeExercises(streamingJson, 'msg-stream')).toEqual([
    { kind: 'text', text: 'Try this:\n\n' },
  ])

  const streamingUnlabelled =
    'Try this:\n\n```\n{"type":"gap_fill","prompt":"She ___","acceptedAnswers":["is"]'
  expect(hasPendingExercise(streamingUnlabelled)).toBe(true)
  expect(parsePracticeExercises(streamingUnlabelled, 'msg-stream')).toEqual([
    { kind: 'text', text: 'Try this:\n\n' },
  ])

  // Ordinary unclosed json block with unrelated keys is not hidden.
  const regularJson = 'Config:\n\n```json\n{"name":"learnia","port":3000'
  expect(hasPendingExercise(regularJson)).toBe(false)
})
