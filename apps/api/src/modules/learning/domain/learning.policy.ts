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

export type StoredGradedQuestionResult = GradedQuestionResult & {
  prompt: string
  options: string[]
}

export function buildStoredAttemptResults(
  questions: Array<{ id: string; prompt: string; optionsJson: string }>,
  results: GradedQuestionResult[],
): StoredGradedQuestionResult[] {
  const questionById = new Map(questions.map((q) => [q.id, q]))
  return results.map((result) => {
    const question = questionById.get(result.questionId)
    return {
      ...result,
      prompt: question?.prompt ?? '',
      options: question ? (JSON.parse(question.optionsJson) as string[]) : [],
    }
  })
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

export type OutlineLessonProgressItem = {
  id: string
  title: string
  quiz: { id: string; title: string } | null
}

export type NextLearningItem = {
  kind: 'lesson' | 'quiz'
  lessonId: string
  title: string
}

export function orderOutlineLessons<
  T extends { moduleId: string; position: number },
>(modules: Array<{ id: string; position: number }>, lessons: T[]): T[] {
  const sortedModules = modules.toSorted((a, b) => a.position - b.position)
  const moduleOrder = new Map(sortedModules.map((m, idx) => [m.id, idx]))

  return lessons.toSorted(
    (a, b) =>
      (moduleOrder.get(a.moduleId) ?? 0) - (moduleOrder.get(b.moduleId) ?? 0) ||
      a.position - b.position,
  )
}

export function computeCourseProgress(params: {
  orderedLessons: OutlineLessonProgressItem[]
  completedLessonIds: Set<string>
  attemptedQuizLessonIds: Set<string>
}): {
  completedCount: number
  totalLessons: number
  percentage: number
  completedLessonIds: string[]
  attemptedQuizLessonIds: string[]
  nextLessonId: string | null
  next: NextLearningItem | null
} {
  const completedOrdered = params.orderedLessons
    .filter((lesson) => params.completedLessonIds.has(lesson.id))
    .map((lesson) => lesson.id)
  const attemptedOrdered = params.orderedLessons
    .filter(
      (lesson) =>
        lesson.quiz !== null && params.attemptedQuizLessonIds.has(lesson.id),
    )
    .map((lesson) => lesson.id)

  const totalLessons = params.orderedLessons.length
  const completedCount = completedOrdered.length
  const percentage =
    totalLessons === 0 ? 0 : Math.round((completedCount / totalLessons) * 100)
  const nextLessonId =
    params.orderedLessons.find(
      (lesson) => !params.completedLessonIds.has(lesson.id),
    )?.id ?? null

  let next: NextLearningItem | null = null
  for (const lesson of params.orderedLessons) {
    if (!params.completedLessonIds.has(lesson.id)) {
      next = { kind: 'lesson', lessonId: lesson.id, title: lesson.title }
      break
    }
    if (lesson.quiz !== null && !params.attemptedQuizLessonIds.has(lesson.id)) {
      next = { kind: 'quiz', lessonId: lesson.id, title: lesson.quiz.title }
      break
    }
  }

  return {
    completedCount,
    totalLessons,
    percentage,
    completedLessonIds: completedOrdered,
    attemptedQuizLessonIds: attemptedOrdered,
    nextLessonId,
    next,
  }
}

export function sortLearningOverviewCourses<
  T extends { lastActivityAt: Date | null; updatedAt: Date },
>(items: T[]): T[] {
  return items.toSorted((a, b) => {
    if (a.lastActivityAt && b.lastActivityAt) {
      return b.lastActivityAt.getTime() - a.lastActivityAt.getTime()
    }
    if (a.lastActivityAt) return -1
    if (b.lastActivityAt) return 1
    return b.updatedAt.getTime() - a.updatedAt.getTime()
  })
}

/** How far back the overview reports study activity: 12 weeks. */
export const ACTIVITY_DAYS = 84

export type QuizAttemptSummary = {
  courseId: string
  lessonId: string
  title: string
  score: number
  maxScore: number
  createdAt: Date
}

/** Completions and quiz attempts of the last weeks, one event each. */
export function recentActivity(
  completions: Array<{ completed: boolean; completedAt: Date | null }>,
  attempts: Array<{ createdAt: Date }>,
  now: Date,
): Array<{ kind: 'lesson' | 'quiz'; at: Date }> {
  // One spare day, so the first local day is whole in every time zone.
  const since = now.getTime() - (ACTIVITY_DAYS + 1) * 24 * 60 * 60 * 1000
  return [
    ...completions.flatMap(({ completed, completedAt }) =>
      completed && completedAt ? [{ kind: 'lesson' as const, at: completedAt }] : [],
    ),
    ...attempts.map(({ createdAt }) => ({ kind: 'quiz' as const, at: createdAt })),
  ].filter(({ at }) => at.getTime() >= since)
}

/** The newest attempt of each quiz. */
export function latestAttempts<T extends { lessonId: string; createdAt: Date }>(
  attempts: T[],
): T[] {
  // A lesson has one quiz.
  const latest = new Map<string, T>()
  for (const attempt of attempts) {
    const known = latest.get(attempt.lessonId)
    if (!known || attempt.createdAt > known.createdAt) latest.set(attempt.lessonId, attempt)
  }
  return [...latest.values()]
}

/** Quizzes whose latest attempt still has a mistake, weakest first. */
export function quizzesToReview(attempts: QuizAttemptSummary[]) {
  return latestAttempts(attempts)
    .filter(({ score, maxScore }) => score < maxScore)
    .toSorted((a, b) => a.score / a.maxScore - b.score / b.maxScore)
    .map(({ createdAt: _createdAt, ...quiz }) => quiz)
}
