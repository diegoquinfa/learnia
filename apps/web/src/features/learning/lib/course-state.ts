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
