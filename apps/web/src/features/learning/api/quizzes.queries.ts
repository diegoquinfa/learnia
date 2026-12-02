import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { invalidateProgress } from './courses.queries'
import { learningKeys } from './learning.keys'
import { lessonPath } from './lessons.queries'

type GradedAnswer = {
  questionId: string
  selectedIndex: number
  correctIndex: number
  correct: boolean
  explanation: string
}

export type QuizResult = {
  attemptId: string
  score: number
  maxScore: number
  results: GradedAnswer[]
}

/** An answer with its question as it was when answered. */
export type GradedQuestion = GradedAnswer & { prompt: string; options: string[] }

export type QuizAttempt = {
  id: string
  score: number
  maxScore: number
  createdAt: string
  /** Null for attempts made before results were stored. */
  results: GradedQuestion[] | null
}

export const quizAttemptsPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/quiz/attempts` as const

export const attemptsQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.attempts(courseId, lessonId),
    queryFn: () => api.get<{ attempts: QuizAttempt[] }>(quizAttemptsPath(courseId, lessonId)),
  })

export function invalidateQuizAttempt(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
) {
  return Promise.all([
    invalidateProgress(queryClient, courseId),
    queryClient.invalidateQueries({
      queryKey: learningKeys.attempts(courseId, lessonId),
      exact: true,
    }),
  ])
}
