import { courseRings, type Ring } from './course-rings'
import type { Step } from './outline'

export type MapLesson = { id: string; number: string; title: string }

/** Lessons in course order with their rings: what a poster needs to work as a map. */
export function courseMap(
  modules: Array<{ lessons: Array<{ id: string; title: string }> }>,
  progress: { completedLessonIds: string[]; next: Step | null },
): { lessons: MapLesson[]; rings: Ring[] } {
  const lessons = modules.flatMap((module, moduleIndex) =>
    module.lessons.map(({ id, title }, index) => ({
      id,
      title,
      number: `${moduleIndex + 1}.${index + 1}`,
    })),
  )
  const done = new Set(progress.completedLessonIds)
  return {
    lessons,
    rings: courseRings(
      lessons.map(({ id }) => done.has(id)),
      progress.next,
    ),
  }
}
