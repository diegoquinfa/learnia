import type { CourseCoverColor, CourseRole, PackageMetadata } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import type { Step } from '../lib/outline'
import type { QuizScore } from '../lib/syllabus'
import type { StudyEvent } from '../lib/study-rhythm'
import { learningKeys } from './learning.keys'

export type OverviewCourse = {
  id: string
  title: string
  description: string
  coverColor: CourseCoverColor
  programId: string | null
  programTitle: string | null
  programDescription: string | null
  /** Order inside the program. */
  position: number
  myRole: CourseRole
  completedCount: number
  totalLessons: number
  /** One flag per lesson, in course order. */
  lessonsDone: boolean[]
  next: Step | null
  lastActivityAt: string | null
}

export type Overview = {
  courses: OverviewCourse[]
  /** Last 12 weeks. */
  activity: StudyEvent[]
  /** Quizzes whose latest attempt has a mistake, weakest first. */
  review: Array<{
    courseId: string
    lessonId: string
    title: string
    score: number
    maxScore: number
  }>
}

export type CourseModule = {
  id: string
  title: string
  position: number
  lessons: Array<{
    id: string
    title: string
    position: number
    /** Only sent to owners and editors. */
    objective?: string
    hasContent?: boolean
    quiz: { id: string; title: string; questionCount: number } | null
  }>
}

/** What the file of an imported course or program says about its origin; nobody verified it. */
export type Attribution = Pick<PackageMetadata, 'credit' | 'license' | 'release' | 'homepage'>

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
  viaProgram: boolean
  attribution: Attribution | null
  /** What the author told the AI about the course. Only sent to owners and editors. */
  brief?: string
  modules: CourseModule[]
}

export type CourseProgress = {
  completedCount: number
  totalLessons: number
  completedLessonIds: string[]
  attemptedQuizLessonIds: string[]
  /** Latest attempt of each quiz. */
  quizScores: QuizScore[]
  next: Step | null
}

export const coursePath = (courseId: string) => `/courses/${encodeURIComponent(courseId)}` as const

export const overviewQuery = queryOptions({
  queryKey: learningKeys.overview,
  queryFn: () => api.get<Overview>('/learning/overview'),
})

export const courseQuery = (courseId: string) =>
  queryOptions({
    queryKey: learningKeys.course(courseId),
    queryFn: () => api.get<CourseOutline>(coursePath(courseId)),
  })

export const progressQuery = (courseId: string) =>
  queryOptions({
    queryKey: learningKeys.progress(courseId),
    queryFn: () => api.get<CourseProgress>(`${coursePath(courseId)}/progress`),
  })

/** Loader for the course page and everything below it. */
export function loadCourse(queryClient: QueryClient, courseId: string) {
  return Promise.all([
    queryClient.ensureQueryData(courseQuery(courseId)),
    queryClient.ensureQueryData(progressQuery(courseId)),
  ])
}

export function invalidateOverview(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: learningKeys.overview, exact: true })
}

export function invalidateProgress(queryClient: QueryClient, courseId: string) {
  return Promise.all([
    invalidateOverview(queryClient),
    queryClient.invalidateQueries({ queryKey: learningKeys.progress(courseId), exact: true }),
  ])
}

export function forgetCourse(queryClient: QueryClient, courseId: string) {
  queryClient.removeQueries({ queryKey: learningKeys.course(courseId) })
  return invalidateOverview(queryClient)
}
