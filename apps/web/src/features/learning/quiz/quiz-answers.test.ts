import { describe, expect, it } from 'vitest'
import { collectAnswers } from './quiz-answers'

describe('collectAnswers', () => {
  const questions = [{ id: 'q1' }, { id: 'q2' }]

  it('keeps question order, including option 0', () => {
    expect(collectAnswers(questions, { q2: 2, q1: 0 })).toEqual({ answers: [0, 2] })
  })

  it('points at the first unanswered question', () => {
    expect(collectAnswers(questions, { q1: 0 })).toEqual({ missing: 1 })
  })
})
