import { DomainError, ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import {
  computeCourseProgress,
  gradeQuizSubmission,
} from './learning.policy'

describe('learning.policy', () => {
  it('grades quiz answers deterministically and rejects mismatched answer counts', () => {
    const questions = [
      { id: 'q1', correctIndex: 1, explanation: 'Because B' },
      { id: 'q2', correctIndex: 0, explanation: 'Because A' },
    ]

    expect(
      gradeQuizSubmission({ questions, answers: [1, 2] }),
    ).toEqual({
      score: 1,
      maxScore: 2,
      percentage: 50,
      results: [
        {
          questionId: 'q1',
          selectedIndex: 1,
          correctIndex: 1,
          correct: true,
          explanation: 'Because B',
        },
        {
          questionId: 'q2',
          selectedIndex: 2,
          correctIndex: 0,
          correct: false,
          explanation: 'Because A',
        },
      ],
    })

    expect(() =>
      gradeQuizSubmission({ questions, answers: [1] }),
    ).toThrowError(new DomainError(ERROR_CODES.VALIDATION_ERROR, 400))
  })

  it('computes course progress percentage and next incomplete lesson', () => {
    expect(
      computeCourseProgress({
        orderedLessonIds: ['l1', 'l2', 'l3'],
        completedLessonIds: new Set(['l1']),
      }),
    ).toEqual({
      completedCount: 1,
      totalLessons: 3,
      percentage: 33,
      completedLessonIds: ['l1'],
      nextLessonId: 'l2',
    })

    expect(
      computeCourseProgress({
        orderedLessonIds: ['l1'],
        completedLessonIds: new Set(['l1']),
      }),
    ).toEqual({
      completedCount: 1,
      totalLessons: 1,
      percentage: 100,
      completedLessonIds: ['l1'],
      nextLessonId: null,
    })
  })
})
