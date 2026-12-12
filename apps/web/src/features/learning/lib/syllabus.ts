import { courseSteps, isSameStep, type OutlineModule, type Step } from './outline'

export type SyllabusProgress = {
  completedLessonIds: string[]
  attemptedQuizLessonIds: string[]
  next: Step | null
}

export type SyllabusStep = Step & {
  /** `1.1` for a lesson; quizzes are unnumbered rows. */
  number: string | null
  done: boolean
  current: boolean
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
  return modules.map((module, moduleIndex) => {
    let lessonNumber = 0
    const steps = courseSteps([module]).map((step): SyllabusStep => {
      if (step.kind === 'lesson') lessonNumber += 1
      return {
        ...step,
        number: step.kind === 'lesson' ? `${moduleIndex + 1}.${lessonNumber}` : null,
        done: (step.kind === 'quiz' ? attempted : completed).has(step.lessonId),
        current: isSameStep(step, progress.next),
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
