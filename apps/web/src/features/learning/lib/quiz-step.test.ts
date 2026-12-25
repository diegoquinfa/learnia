import { describe, expect, it } from 'vitest'
import { quizStep } from './quiz-step'

describe('quizStep', () => {
  const questions = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }]

  it('blocks advancing from an unanswered question and counts only answered ones', () => {
    expect(quizStep(questions, { q1: 0 }, 1)).toEqual({
      answered: 1,
      currentAnswered: false,
      isFirst: false,
      isLast: false,
      canAdvance: false,
    })
  })

  it('allows advancing once the current question is answered, option 0 included', () => {
    expect(quizStep(questions, { q1: 2, q2: 0 }, 1)).toEqual({
      answered: 2,
      currentAnswered: true,
      isFirst: false,
      isLast: false,
      canAdvance: true,
    })
  })

  it('marks the first and last steps', () => {
    expect(quizStep(questions, {}, 0).isFirst).toBe(true)
    expect(quizStep(questions, { q3: 1 }, 2)).toEqual({
      answered: 1,
      currentAnswered: true,
      isFirst: false,
      isLast: true,
      canAdvance: true,
    })
  })
})
