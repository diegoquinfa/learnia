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

  it('computes course progress percentage, attempted quizzes, and next item in outline order', () => {
    expect(
      computeCourseProgress({
        orderedLessons: [
          { id: 'l1', title: 'Lesson 1', quiz: { id: 'q1', title: 'Quiz 1' } },
          { id: 'l2', title: 'Lesson 2', quiz: null },
          { id: 'l3', title: 'Lesson 3', quiz: null },
        ],
        completedLessonIds: new Set(['l1']),
        attemptedQuizLessonIds: new Set(),
      }),
    ).toEqual({
      completedCount: 1,
      totalLessons: 3,
      percentage: 33,
      completedLessonIds: ['l1'],
      attemptedQuizLessonIds: [],
      nextLessonId: 'l2',
      next: { kind: 'quiz', lessonId: 'l1', title: 'Quiz 1' },
    })

    expect(
      computeCourseProgress({
        orderedLessons: [
          { id: 'l1', title: 'Lesson 1', quiz: { id: 'q1', title: 'Quiz 1' } },
        ],
        completedLessonIds: new Set(['l1']),
        attemptedQuizLessonIds: new Set(['l1']),
      }),
    ).toEqual({
      completedCount: 1,
      totalLessons: 1,
      percentage: 100,
      completedLessonIds: ['l1'],
      attemptedQuizLessonIds: ['l1'],
      nextLessonId: null,
      next: null,
    })
  })
})
