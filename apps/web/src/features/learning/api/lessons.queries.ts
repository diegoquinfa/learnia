import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { coursePath } from './courses.queries'
import { learningKeys } from './learning.keys'

export type QuizQuestion = {
  id: string
  prompt: string
  options: string[]
  /** Only sent to owners and editors, for the quiz editor. */
  correctIndex?: number
  explanation?: string
}

export type Lesson = {
  id: string
  title: string
  /** Only sent to owners and editors, like the rest of what guides the AI. */
  objective?: string
  contentMarkdown: string
  quiz: { id: string; title: string; questions: QuizQuestion[] } | null
}

export const lessonPath = (courseId: string, lessonId: string) =>
  `${coursePath(courseId)}/lessons/${encodeURIComponent(lessonId)}` as const

export const lessonQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.lesson(courseId, lessonId),
    queryFn: () => api.get<Lesson>(lessonPath(courseId, lessonId)),
  })

export const noteQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.note(courseId, lessonId),
    queryFn: () =>
      api.get<{ contentMarkdown: string; updatedAt: string | null }>(
        `${lessonPath(courseId, lessonId)}/note`,
      ),
  })
