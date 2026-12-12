import { expect, it } from 'vitest'
import {
  buildPracticeEventId,
  exerciseToNoteMarkdown,
  hasPendingExercise,
  parsePracticeExercises,
  practiceSourceEventId,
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
    { kind: 'exercise', exercise: normalizedEmitted, sourceEventId: practiceSourceEventId('a1', 0) },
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
