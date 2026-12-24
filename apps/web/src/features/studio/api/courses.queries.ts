import type { CourseRole } from '@learnia/domain'
import { queryOptions, useQueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import type { CoverColor } from '#/shared/ui/course-cover'
import { studioKeys } from './studio.keys'

export type Course = {
  id: string
  title: string
  description: string
  coverColor: CoverColor
  updatedAt: string
}

/** `myRole` is null only in the list of every course. */
export type ListedCourse = Course & {
  myRole: CourseRole | null
  programId: string | null
  position: number
}

export type OutlineLesson = {
  id: string
  title: string
  position: number
  quiz: { id: string; title: string; questionCount: number } | null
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

export const myCoursesQuery = queryOptions({
  queryKey: studioKeys.courses,
  queryFn: () => api.get<{ courses: ListedCourse[] }>('/courses'),
})

/** Every course of the instance. Super admins only. */
export const allCoursesQuery = queryOptions({
  queryKey: studioKeys.allCourses,
  queryFn: () => api.get<{ courses: ListedCourse[] }>('/courses?scope=all'),
})

export const courseQuery = (courseId: string) =>
  queryOptions({
    queryKey: studioKeys.course(courseId),
    queryFn: () => api.get<CourseOutline>(`/courses/${encodeURIComponent(courseId)}`),
  })

/** Studio edits can affect Learning views and the capabilities returned by `/me`. */
export function useRefresh() {
  const queryClient = useQueryClient()
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: studioKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['learning'] }),
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
    ])
  }
}
