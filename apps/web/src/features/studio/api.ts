import type { CourseRole } from '@learnia/domain'
import { queryOptions, useQueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import type { CoverColor } from '#/shared/ui/course-cover'

export type Course = {
  id: string
  title: string
  description: string
  coverColor: CoverColor
  updatedAt: string
}

/** `myRole` is null only in the list of every course. */
export type ListedCourse = Course & { myRole: CourseRole | null }

export type OutlineLesson = {
  id: string
  title: string
  position: number
  quiz: { id: string; title: string } | null
}

export type OutlineModule = {
  id: string
  title: string
  position: number
  lessons: OutlineLesson[]
}

export type CourseOutline = {
  course: Course
  myRole: CourseRole | null
  canInvite: boolean
  modules: OutlineModule[]
}

export type Quiz = {
  id: string
  title: string
  questions: Array<{
    id: string
    prompt: string
    options: string[]
    correctIndex?: number
    explanation?: string
  }>
}

export type LessonDetail = {
  id: string
  title: string
  contentMarkdown: string
  quiz: Quiz | null
}

export type Member = {
  userId: string
  name: string
  email: string | null
  role: CourseRole
  canInvite: boolean
  joinedAt: string
}

export type Invite = {
  id: string
  courseRole: 'editor' | 'student' | null
  canInvite: boolean
  maxUses: number
  usesCount: number
  expiresAt: string
  revokedAt: string | null
}

export const myCoursesQuery = queryOptions({
  queryKey: ['studio', 'courses'],
  queryFn: () =>
    api.get<{ courses: ListedCourse[] }>('/courses'),
})

/** Every course of the instance. Super admins only. */
export const allCoursesQuery = queryOptions({
  queryKey: ['studio', 'courses', 'all'],
  queryFn: () => api.get<{ courses: ListedCourse[] }>('/courses?scope=all'),
})

export const courseQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['studio', 'course', courseId],
    queryFn: () => api.get<CourseOutline>(`/courses/${courseId}`),
  })

export const lessonQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: ['studio', 'lesson', courseId, lessonId],
    queryFn: () =>
      api.get<LessonDetail>(`/courses/${courseId}/lessons/${lessonId}`),
  })

export const membersQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['studio', 'members', courseId],
    queryFn: () => api.get<{ members: Member[] }>(`/courses/${courseId}/members`),
  })

export const invitesQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['studio', 'invites', courseId],
    queryFn: () =>
      api.get<{ invites: Invite[] }>(
        `/invites?courseId=${encodeURIComponent(courseId)}`,
      ),
  })

/** Studio edits also show up in My Learning, the course pages and `/me`: everything goes stale. */
export function useRefresh() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries()
}
