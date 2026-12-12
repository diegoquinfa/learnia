const all = ['learning'] as const
const course = (courseId: string) => [...all, 'course', courseId] as const
const lesson = (courseId: string, lessonId: string) =>
  [...course(courseId), 'lesson', lessonId] as const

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
}
