import { expect, it } from 'vitest'
import { clampTutorWidth, TUTOR_WIDTH } from './use-tutor-width'

it('keeps the tutor width between its minimum and the room the lesson needs', () => {
  expect(clampTutorWidth(100)).toBe(TUTOR_WIDTH.min)
  expect(clampTutorWidth(5000)).toBe(TUTOR_WIDTH.max)
  expect(clampTutorWidth(520.4)).toBe(520)
  // A 1024px window leaves 480px for the lesson.
  expect(clampTutorWidth(700, 1024)).toBe(544)
  // Never below the minimum, even on a narrow window.
  expect(clampTutorWidth(700, 600)).toBe(TUTOR_WIDTH.min)
})
