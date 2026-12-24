import { courseSteps, isSameStep, type OutlineModule, type Step } from './outline'

export type QuizScore = { lessonId: string; score: number; maxScore: number }

export type SyllabusProgress = {
  completedLessonIds: string[]
  attemptedQuizLessonIds: string[]
  quizScores: QuizScore[]
  next: Step | null
}

export type SyllabusStep = Step & {
  /** `1.1` for a lesson; quizzes are unnumbered rows. */
  number: string | null
  done: boolean
  current: boolean
  /** Latest attempt; null for lessons and quizzes not taken yet. */
  score: QuizScore | null
  /** Null for lessons. */
  questionCount: number | null
}

export type SyllabusModule = {
  id: string
  title: string
  /** Completed lessons in the module; quizzes are steps, not lessons. */
  done: number
  total: number
  steps: SyllabusStep[]
}

/** Modules with per-module progress and each step's number, state and current mark. */
export function syllabusModules(
  modules: OutlineModule[],
  progress: SyllabusProgress,
): SyllabusModule[] {
  const completed = new Set(progress.completedLessonIds)
  const attempted = new Set(progress.attemptedQuizLessonIds)
  const scores = new Map(progress.quizScores.map((score) => [score.lessonId, score]))
  const questions = new Map(
    modules.flatMap(({ lessons }) =>
      lessons.map(({ id, quiz }) => [id, quiz?.questionCount ?? null] as const),
    ),
  )
  return modules.map((module, moduleIndex) => {
    let lessonNumber = 0
    const steps = courseSteps([module]).map((step): SyllabusStep => {
      if (step.kind === 'lesson') lessonNumber += 1
      return {
        ...step,
        number: step.kind === 'lesson' ? `${moduleIndex + 1}.${lessonNumber}` : null,
        done: (step.kind === 'quiz' ? attempted : completed).has(step.lessonId),
        current: isSameStep(step, progress.next),
        score: step.kind === 'quiz' ? (scores.get(step.lessonId) ?? null) : null,
        questionCount: step.kind === 'quiz' ? (questions.get(step.lessonId) ?? null) : null,
      }
    })
    return {
      id: module.id,
      title: module.title,
      done: module.lessons.filter((lesson) => completed.has(lesson.id)).length,
      total: module.lessons.length,
      steps,
    }
  })
}
