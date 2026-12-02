export type Step = { kind: 'lesson' | 'quiz'; lessonId: string; title: string }

export type OutlineModule = {
  id: string
  title: string
  lessons: Array<{ id: string; title: string; quiz: { title: string } | null }>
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

export function adjacentSteps(
  modules: OutlineModule[],
  current: Pick<Step, 'kind' | 'lessonId'>,
): { previous: Step | null; next: Step | null } {
  const steps = courseSteps(modules)
  const index = steps.findIndex((step) => isSameStep(step, current))
  if (index === -1) return { previous: null, next: null }
  return { previous: steps[index - 1] ?? null, next: steps[index + 1] ?? null }
}
