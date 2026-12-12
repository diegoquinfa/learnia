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
  /** The latest page of messages, oldest first. */
  messages: TutorThreadMessage[]
  /** Older messages exist before the first one returned. */
  hasMore: boolean
}

export type AppendThreadMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
  style?: string
  activityMode?: TutorActivityMode
  metadata?: Record<string, unknown>
  /** The turn's question id; a retried append stores the turn once. */
  turnId?: string
}

export type AppendTutorThreadInput = {
  /** The conversation this turn belongs to; the server rejects it once reset or deleted. */
  threadId?: string
  title?: string
  messages: AppendThreadMessage[]
}

export const tutorThreadPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/tutor/thread` as const

const withThreadId = (threadId?: string) =>
  threadId ? `?threadId=${encodeURIComponent(threadId)}` : ''

/** The active thread with its latest messages, or the page before a position. */
export const fetchTutorThread = (courseId: string, lessonId: string, before?: number) =>
  api.get<{ thread: TutorThread | null }>(
    `${tutorThreadPath(courseId, lessonId)}${before === undefined ? '' : `?before=${before}`}`,
  )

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

/** Archives the active thread and retires `threadId`, so its late turns are rejected. */
export async function resetTutorThread(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  threadId?: string,
) {
  const result = await api.post<{ archived: true; thread: TutorThread | null }>(
    `${tutorThreadPath(courseId, lessonId)}/reset${withThreadId(threadId)}`,
  )
  await invalidateTutorThread(queryClient, courseId, lessonId)
  return result
}

/** Deletes every conversation in this lesson; personal memories are a separate store. */
export async function deleteTutorHistory(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  threadId?: string,
) {
  const result = await api.delete<{ deleted: number }>(
    `${tutorThreadPath(courseId, lessonId)}/history${withThreadId(threadId)}`,
  )
  await invalidateTutorThread(queryClient, courseId, lessonId)
  return result
}
