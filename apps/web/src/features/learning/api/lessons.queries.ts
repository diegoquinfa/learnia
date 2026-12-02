import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { coursePath } from './courses.queries'
import { learningKeys } from './learning.keys'

/** The API also sends the answers to owners and editors; this slice never reads them. */
export type QuizQuestion = { id: string; prompt: string; options: string[] }

export type Lesson = {
  id: string
  title: string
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
