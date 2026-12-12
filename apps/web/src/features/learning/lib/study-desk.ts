import type { Step } from './outline'

/** The study desk shows at most this many queued courses beside the main card. */
export const QUEUE_LIMIT = 4

export type StudyDeskCourse<T> = T & { next: Step }

/**
 * `courses` arrives sorted by latest activity first. The first course with a
 * next step gets the framed card; the following active ones fill the queue.
 */
export function studyDesk<T extends { next: Step | null; totalLessons: number }>(courses: T[]) {
  const active = courses.filter((course): course is StudyDeskCourse<T> => course.next !== null)
  const [main, ...rest] = active
  return {
    main: main ?? null,
    queue: rest.slice(0, QUEUE_LIMIT),
    hasLessons: courses.some((course) => course.totalLessons > 0),
  }
}
