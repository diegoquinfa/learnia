import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { studioKeys } from './studio.keys'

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

export const lessonQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: studioKeys.lesson(courseId, lessonId),
    queryFn: () =>
      api.get<LessonDetail>(
        `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`,
      ),
  })
