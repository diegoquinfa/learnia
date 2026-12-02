import { expect, it } from 'vitest'
import { correctIndexAfterRemoval } from './quiz-rules'

it('keeps the correct answer when another option is removed', () => {
  expect(correctIndexAfterRemoval(2, 0)).toBe(1)
  expect(correctIndexAfterRemoval(0, 2)).toBe(0)
  expect(correctIndexAfterRemoval(1, 1)).toBe(-1)
})
