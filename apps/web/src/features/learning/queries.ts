import type { CourseCoverColor, CourseRole } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import type { OutlineModule, Step } from './course/outline'

export type OverviewCourse = {
  id: string
  title: string
  description: string
  coverColor: CourseCoverColor
  myRole: CourseRole
  completedCount: number
  totalLessons: number
  next: Step | null
  lastActivityAt: string | null
}

export type CourseOutline = {
  course: {
    id: string
    title: string
    description: string
    coverColor: CourseCoverColor
  }
  /** Null for a super admin who is not a member. */
  myRole: CourseRole | null
  canInvite: boolean
  modules: OutlineModule[]
}

export type CourseProgress = {
  completedCount: number
  totalLessons: number
  completedLessonIds: string[]
  attemptedQuizLessonIds: string[]
  next: Step | null
}

/** The API also sends the answers to owners and editors; this slice never reads them. */
export type QuizQuestion = { id: string; prompt: string; options: string[] }

export type Lesson = {
  id: string
  title: string
  contentMarkdown: string
  quiz: { id: string; title: string; questions: QuizQuestion[] } | null
}

type GradedAnswer = {
  questionId: string
  selectedIndex: number
  correctIndex: number
  correct: boolean
  explanation: string
}

export type QuizResult = {
  attemptId: string
  score: number
  maxScore: number
  results: GradedAnswer[]
}

/** An answer with its question as it was when answered. */
export type GradedQuestion = GradedAnswer & { prompt: string; options: string[] }

export type QuizAttempt = {
  id: string
  score: number
  maxScore: number
  createdAt: string
  /** Null for attempts made before results were stored. */
  results: GradedQuestion[] | null
}

// Every learning query lives under one key: a completed lesson or a tutor action can touch any of them.
const learningKey = ['learning']

export function invalidateLearning(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: learningKey })
}

export const overviewQuery = queryOptions({
  queryKey: [...learningKey, 'overview'],
  queryFn: () => api.get<{ courses: OverviewCourse[] }>('/learning/overview'),
})

export const courseQuery = (courseId: string) =>
  queryOptions({
    queryKey: [...learningKey, 'course', courseId],
    queryFn: () => api.get<CourseOutline>(`/courses/${encodeURIComponent(courseId)}`),
  })

export const progressQuery = (courseId: string) =>
  queryOptions({
    queryKey: [...learningKey, 'progress', courseId],
    queryFn: () =>
      api.get<CourseProgress>(`/courses/${encodeURIComponent(courseId)}/progress`),
  })

export const lessonPath = (courseId: string, lessonId: string) =>
  `/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}` as const

export const lessonQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: [...learningKey, 'lesson', courseId, lessonId],
    queryFn: () => api.get<Lesson>(lessonPath(courseId, lessonId)),
  })

export const noteQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: [...learningKey, 'note', courseId, lessonId],
    queryFn: () =>
      api.get<{ contentMarkdown: string; updatedAt: string | null }>(
        `${lessonPath(courseId, lessonId)}/note`,
      ),
  })

export const attemptsQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: [...learningKey, 'attempts', courseId, lessonId],
    queryFn: () =>
      api.get<{ attempts: QuizAttempt[] }>(
        `${lessonPath(courseId, lessonId)}/quiz/attempts`,
      ),
  })

/** Loader for the course page and everything below it. */
export function loadCourse(queryClient: QueryClient, courseId: string) {
  return Promise.all([
    queryClient.ensureQueryData(courseQuery(courseId)),
    queryClient.ensureQueryData(progressQuery(courseId)),
  ])
}
