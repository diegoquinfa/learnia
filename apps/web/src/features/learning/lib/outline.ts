export type Step = { kind: 'lesson' | 'quiz'; lessonId: string; title: string }

export type OutlineModule = {
  id: string
  title: string
  lessons: Array<{
    id: string
    title: string
    quiz: { title: string; questionCount: number } | null
  }>
}

/** Every lesson, each followed by its quiz, in the order they are studied. */
export function courseSteps(modules: OutlineModule[]): Step[] {
  return modules.flatMap((module) =>
    module.lessons.flatMap((lesson): Step[] => [
      { kind: 'lesson', lessonId: lesson.id, title: lesson.title },
      ...(lesson.quiz
        ? [{ kind: 'quiz' as const, lessonId: lesson.id, title: lesson.quiz.title }]
        : []),
    ]),
  )
}

export function isSameStep(
  a: Pick<Step, 'kind' | 'lessonId'> | null,
  b: Pick<Step, 'kind' | 'lessonId'> | null,
): boolean {
  return a !== null && b !== null && a.kind === b.kind && a.lessonId === b.lessonId
}

/** 1-based position of a lesson counting lessons only (quizzes excluded), or null when absent. */
export function lessonPosition(
  modules: OutlineModule[],
  lessonId: string,
): { moduleTitle: string; number: number; total: number } | null {
  const total = modules.reduce((sum, module) => sum + module.lessons.length, 0)
  let counted = 0
  for (const module of modules) {
    for (const lesson of module.lessons) {
      counted += 1
      if (lesson.id === lessonId) return { moduleTitle: module.title, number: counted, total }
    }
  }
  return null
}

/**
 * What the reading breadcrumb needs for the step on screen: every module with its
 * first step, the current module and its steps, and the lesson position.
 */
export function readingContext(modules: OutlineModule[], current: Pick<Step, 'kind' | 'lessonId'>) {
  const module =
    modules.find(({ lessons }) => lessons.some(({ id }) => id === current.lessonId)) ?? null
  return {
    module,
    steps: module ? courseSteps([module]) : [],
    position: lessonPosition(modules, current.lessonId),
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      firstStep: courseSteps([m])[0] ?? null,
      isCurrent: m.id === module?.id,
    })),
  }
}

export function adjacentSteps(
  modules: OutlineModule[],
  current: Pick<Step, 'kind' | 'lessonId'>,
): { previous: Step | null; next: Step | null } {
  const steps = courseSteps(modules)
  const index = steps.findIndex((step) => isSameStep(step, current))
  if (index === -1) return { previous: null, next: null }
  return { previous: steps[index - 1] ?? null, next: steps[index + 1] ?? null }
}
