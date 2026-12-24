const all = ['studio'] as const
const courses = [...all, 'courses'] as const

export const studioKeys = {
  all,
  courses,
  allCourses: [...courses, 'all'] as const,
  programs: (scope: 'mine' | 'all') => [...all, 'programs', scope] as const,
  program: (programId: string) => [...all, 'program', programId] as const,
  programMembers: (programId: string) => [...all, 'program', programId, 'members'] as const,
  members: (courseId: string) => [...all, 'members', courseId] as const,
  writing: (courseId: string) => [...all, 'writing', courseId] as const,
  draft: (courseId: string, lessonId: string) => [...all, 'writing', courseId, lessonId] as const,
}
