const all = ['studio'] as const
const courses = [...all, 'courses'] as const

export const studioKeys = {
  all,
  courses,
  allCourses: [...courses, 'all'] as const,
  course: (courseId: string) => [...all, 'course', courseId] as const,
  lesson: (courseId: string, lessonId: string) => [...all, 'lesson', courseId, lessonId] as const,
  members: (courseId: string) => [...all, 'members', courseId] as const,
}
