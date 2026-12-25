import type { CourseRole } from '@learnia/domain'
import { queryOptions, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { courseQuery } from '#/features/learning/api/courses.queries'
import { learningKeys } from '#/features/learning/api/learning.keys'
import { lessonQuery } from '#/features/learning/api/lessons.queries'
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

export const myCoursesQuery = queryOptions({
  queryKey: studioKeys.courses,
  queryFn: () => api.get<{ courses: ListedCourse[] }>('/courses'),
})

/** Every course of the instance. Super admins only. */
export const allCoursesQuery = queryOptions({
  queryKey: studioKeys.allCourses,
  queryFn: () => api.get<{ courses: ListedCourse[] }>('/courses?scope=all'),
})

/** Loader for the lesson and quiz editors. Always a fresh lesson: saving over an old copy undoes the work of others. */
export function loadLessonEditor(queryClient: QueryClient, courseId: string, lessonId: string) {
  return Promise.all([
    queryClient.ensureQueryData(courseQuery(courseId)),
    queryClient.fetchQuery({ ...lessonQuery(courseId, lessonId), staleTime: 0 }),
  ])
}

/** Edits can affect Learning views and the capabilities returned by `/me`. */
export function useRefresh() {
  const queryClient = useQueryClient()
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: studioKeys.all }),
      queryClient.invalidateQueries({ queryKey: learningKeys.all }),
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
    ])
  }
}
