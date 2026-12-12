const all = ['learning'] as const
const course = (courseId: string) => [...all, 'course', courseId] as const
const lesson = (courseId: string, lessonId: string) =>
  [...course(courseId), 'lesson', lessonId] as const
const memory = [...all, 'memory'] as const

export const learningKeys = {
  all,
  overview: [...all, 'overview'] as const,
  course,
  progress: (courseId: string) => [...course(courseId), 'progress'] as const,
  lesson,
  note: (courseId: string, lessonId: string) => [...lesson(courseId, lessonId), 'note'] as const,
  attempts: (courseId: string, lessonId: string) =>
    [...lesson(courseId, lessonId), 'attempts'] as const,
  practiceSummary: (courseId: string, lessonId: string) =>
    [...lesson(courseId, lessonId), 'practice', 'summary'] as const,
  adaptPlans: (courseId: string) => [...course(courseId), 'adapt', 'plan'] as const,
  adaptPlan: (courseId: string, lessonId?: string) =>
    [...course(courseId), 'adapt', 'plan', lessonId ?? 'all'] as const,
  memory,
  memorySettings: [...memory, 'settings'] as const,
  memories: (scope: string | undefined, courseId: string | undefined) =>
    [...memory, 'list', scope ?? 'all', courseId ?? 'all'] as const,
  tutorThread: (courseId: string, lessonId: string) =>
    [...lesson(courseId, lessonId), 'tutor-thread'] as const,
  /** Earlier conversations of a lesson; an opened one nests under it by id. */
  tutorHistory: (courseId: string, lessonId: string) =>
    [...lesson(courseId, lessonId), 'tutor-thread', 'history'] as const,
}
