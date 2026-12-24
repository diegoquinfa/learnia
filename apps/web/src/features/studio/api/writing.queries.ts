import type { QuizDraft } from '@learnia/domain'
import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { isPending } from '../lib/writing'
import { studioKeys } from './studio.keys'

export type DraftStatus = 'queued' | 'writing' | 'ready' | 'failed'

export type Writing = {
  /** False when this instance cannot write in the background. */
  available: boolean
  lessons: Array<{ lessonId: string; status: DraftStatus; hasQuiz: boolean }>
}

export type LessonDraft = {
  /** Tells this draft from a later one of the same lesson. */
  runId: string
  status: DraftStatus
  contentMarkdown: string
  quiz: QuizDraft | null
}

const POLL_MS = 5_000

export const writingPath = (courseId: string) => `/courses/${courseId}/writing` as const
export const draftPath = (courseId: string, lessonId: string) =>
  `/courses/${courseId}/lessons/${lessonId}/draft` as const

export const writingQuery = (courseId: string) =>
  queryOptions({
    queryKey: studioKeys.writing(courseId),
    queryFn: () => api.get<Writing>(writingPath(courseId)),
    refetchInterval: ({ state }) =>
      state.data?.lessons.some(({ status }) => isPending(status)) ? POLL_MS : false,
  })

export const lessonDraftQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: studioKeys.draft(courseId, lessonId),
    queryFn: () => api.get<{ draft: LessonDraft | null }>(draftPath(courseId, lessonId)),
    refetchInterval: ({ state }) => {
      const draft = state.data?.draft
      return draft && isPending(draft.status) ? POLL_MS : false
    },
  })
