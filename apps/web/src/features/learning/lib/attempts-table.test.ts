import { describe, expect, it } from 'vitest'
import { attemptsTable } from './attempts-table'

const result = (questionId: string, correct: boolean) => ({
  questionId,
  prompt: `Prompt ${questionId}`,
  correct,
})

describe('attemptsTable', () => {
  it('orders attempts oldest first, drops results-less attempts, and takes questions from the latest', () => {
    const table = attemptsTable([
      { id: 'newest', score: 1, maxScore: 2, results: [result('q2', true), result('q1', false)] },
      { id: 'no-results', score: 2, maxScore: 2, results: null },
      { id: 'oldest', score: 2, maxScore: 2, results: [result('q1', true), result('q2', true)] },
    ])

    expect(table.attempts.map(({ id }) => id)).toEqual(['oldest', 'newest'])
    expect(table.questions.map(({ questionId }) => questionId)).toEqual(['q2', 'q1'])
    expect(table.questions[0]?.cells).toEqual(['correct', 'correct'])
    expect(table.questions[1]?.cells).toEqual(['correct', 'incorrect'])
    expect(table.latestResults?.map(({ questionId }) => questionId)).toEqual(['q2', 'q1'])
  })

  it('marks a question missing from an older attempt as missing, not incorrect', () => {
    const table = attemptsTable([
      { id: 'newest', score: 1, maxScore: 2, results: [result('q1', true), result('q2', false)] },
      { id: 'oldest', score: 1, maxScore: 1, results: [result('q1', true)] },
    ])

    expect(table.questions[1]).toMatchObject({
      questionId: 'q2',
      prompt: 'Prompt q2',
      cells: ['missing', 'incorrect'],
    })
  })

  it('returns no attempts and no latest results when every attempt lacks results', () => {
    expect(attemptsTable([{ id: 'a', score: 0, maxScore: 1, results: null }])).toEqual({
      attempts: [],
      questions: [],
      latestResults: null,
    })
    expect(attemptsTable([])).toEqual({ attempts: [], questions: [], latestResults: null })
  })
})
