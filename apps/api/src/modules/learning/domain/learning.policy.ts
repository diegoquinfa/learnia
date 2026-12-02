import { DomainError, ERROR_CODES } from '@learnia/domain'

export type GradableQuestion = {
  id: string
  correctIndex: number
  explanation: string
}

export type GradedQuestionResult = {
  questionId: string
  selectedIndex: number
  correctIndex: number
  correct: boolean
  explanation: string
}

export function gradeQuizSubmission(params: {
  questions: GradableQuestion[]
  answers: number[]
}): {
  score: number
  maxScore: number
  percentage: number
  results: GradedQuestionResult[]
} {
  if (params.answers.length !== params.questions.length) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }

  let score = 0
  const results = params.questions.map((question, index) => {
    const selectedIndex = params.answers[index]!
    const correct = selectedIndex === question.correctIndex
    if (correct) score += 1
    return {
      questionId: question.id,
      selectedIndex,
      correctIndex: question.correctIndex,
      correct,
      explanation: question.explanation,
    }
  })

  const maxScore = params.questions.length
  const percentage = maxScore === 0 ? 0 : Math.round((score / maxScore) * 100)

  return { score, maxScore, percentage, results }
}

export function computeCourseProgress(params: {
  orderedLessonIds: string[]
  completedLessonIds: Set<string>
}): {
  completedCount: number
  totalLessons: number
  percentage: number
  completedLessonIds: string[]
  nextLessonId: string | null
} {
  const completedOrdered = params.orderedLessonIds.filter((id) =>
    params.completedLessonIds.has(id),
  )
  const totalLessons = params.orderedLessonIds.length
  const completedCount = completedOrdered.length
  const percentage =
    totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100)
  const nextLessonId =
    params.orderedLessonIds.find((id) => !params.completedLessonIds.has(id)) ??
    null

  return {
    completedCount,
    totalLessons,
    percentage,
    completedLessonIds: completedOrdered,
    nextLessonId,
  }
}
