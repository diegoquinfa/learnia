import { projectLesson } from '@learnia/domain'
import { expect, it } from 'vitest'
import { focusLabel, sameFocus } from './tutor-focus'

const lesson = projectLesson(
  'Intro text.\n\n## The three forms\n\nI am a student. She is a doctor.\n\n## The three forms\n\nThey are friends.',
)
const { revision } = lesson

it('names a selection by its exact text and a section by its heading', () => {
  expect(
    focusLabel(lesson, { kind: 'selection', revision, section: 1, block: 0, start: 16, end: 32 }),
  ).toBe('She is a doctor.')
  expect(focusLabel(lesson, { kind: 'section', revision, section: 2 })).toBe('The three forms')
  expect(focusLabel(lesson, { kind: 'viewport', revision, section: 0 })).toBe('Introduction')
})

it('returns null for a focus the current lesson can no longer resolve', () => {
  const stale = [
    { kind: 'section', revision: 'v1-old', section: 1 },
    { kind: 'section', revision, section: 3 },
    { kind: 'selection', revision, section: 1, block: 1, start: 0, end: 2 },
    { kind: 'selection', revision, section: 1, block: 0, start: 0, end: 99 },
  ] as const
  for (const focus of stale) expect(focusLabel(lesson, focus)).toBeNull()
  expect(focusLabel(undefined, { kind: 'section', revision, section: 1 })).toBeNull()
})

it('matches the same passage regardless of key order, and nothing else', () => {
  const a = { kind: 'selection', revision, section: 1, block: 0, start: 16, end: 32 } as const
  const reordered = {
    end: 32,
    start: 16,
    block: 0,
    section: 1,
    revision,
    kind: 'selection',
  } as const
  expect(sameFocus(a, reordered)).toBe(true)
  expect(sameFocus(a, { ...a, end: 31 })).toBe(false)
  expect(sameFocus(a, { kind: 'section', revision, section: 1 })).toBe(false)
})
