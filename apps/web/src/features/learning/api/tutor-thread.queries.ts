import type { TutorActivityMode } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { learningKeys } from './learning.keys'
import { lessonPath } from './lessons.queries'

export type TutorThreadMessage = {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  style: string | null
  activityMode: TutorActivityMode | null
  position: number
  createdAt: string
}

export type TutorThread = {
  id: string
  courseId: string
  lessonId: string
  title: string
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
  messages: TutorThreadMessage[]
}

export type AppendThreadMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
  style?: string
  activityMode?: TutorActivityMode
  metadata?: Record<string, unknown>
}

export type AppendTutorThreadInput = {
  title?: string
  messages: AppendThreadMessage[]
}

export const tutorThreadPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/tutor/thread` as const

export const fetchTutorThread = (courseId: string, lessonId: string) =>
  api.get<{ thread: TutorThread | null }>(tutorThreadPath(courseId, lessonId))

export const tutorThreadQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.tutorThread(courseId, lessonId),
    queryFn: () => fetchTutorThread(courseId, lessonId),
  })

export function invalidateTutorThread(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
) {
  return queryClient.invalidateQueries({
    queryKey: learningKeys.tutorThread(courseId, lessonId),
    exact: true,
  })
}

export async function appendTutorThreadMessages(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  input: AppendTutorThreadInput,
) {
  const result = await api.post<{ thread: TutorThread | null }>(
    `${tutorThreadPath(courseId, lessonId)}/messages`,
    input,
  )
  await invalidateTutorThread(queryClient, courseId, lessonId)
  return result
}

export async function resetTutorThread(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
) {
  const result = await api.post<{ archived: true; thread: TutorThread | null }>(
    `${tutorThreadPath(courseId, lessonId)}/reset`,
  )
  await invalidateTutorThread(queryClient, courseId, lessonId)
  return result
}
