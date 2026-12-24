export type CourseState = 'completed' | 'started' | 'notStarted'

/**
 * Completed needs lessons to finish; started means any lesson done or any recorded activity.
 */
export function courseState(course: {
  completedCount: number
  totalLessons: number
  lastActivityAt: string | null
}): CourseState {
  if (course.totalLessons > 0 && course.completedCount >= course.totalLessons) {
    return 'completed'
  }
  if (course.completedCount > 0 || course.lastActivityAt !== null) return 'started'
  return 'notStarted'
}

/** The latest course still in progress, else the first with something left; none when all are done. */
export function currentCourse<T extends { next: unknown; lastActivityAt: string | null }>(
  courses: T[],
): T | undefined {
  const pending = courses.filter((course) => course.next !== null)
  const [latest] = pending
    .filter((course) => course.lastActivityAt !== null)
    .toSorted((a, b) => (a.lastActivityAt! < b.lastActivityAt! ? 1 : -1))
  return latest ?? pending[0]
}
