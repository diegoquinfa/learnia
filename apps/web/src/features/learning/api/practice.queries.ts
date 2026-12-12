import type { ExerciseType, PracticeOutcome, TutorActivityMode } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { invalidateAdaptPlan } from './adapt.queries'
import { learningKeys } from './learning.keys'
import { lessonPath } from './lessons.queries'

export type PracticeEvidenceRecord = {
  id: string
  userId: string
  courseId: string
  lessonId: string
  concept: string
  sourceEventId: string
  activityMode: TutorActivityMode
  exerciseType: ExerciseType
  outcome: PracticeOutcome
  hintUsed: boolean
  scored: boolean
  createdAt: string
}

export type ConceptReviewStateRecord = {
  courseId: string
  lessonId: string
  concept: string
  state: 'needs_review' | 'in_progress' | 'mastered'
  scoredAttempts: number
  correctAttempts: number
  incorrectAttempts: number
  lastOutcome: Exclude<PracticeOutcome, 'unverified'>
  lastHintUsed: boolean
  updatedAt: string
}

export type FlashcardRecord = {
  id: string
  userId: string
  courseId: string
  lessonId: string
  sourceEventId: string
  front: string
  back: string
  concept: string
  createdAt: string
  updatedAt: string
}

export type PracticeSummary = {
  courseId: string
  lessonId: string
  evidence: PracticeEvidenceRecord[]
  reviewStates: ConceptReviewStateRecord[]
  flashcards: FlashcardRecord[]
}

export type RecordEvidenceInput = {
  concept: string
  sourceEventId: string
  activityMode: TutorActivityMode
  exerciseType: ExerciseType
  outcome: PracticeOutcome
  hintUsed: boolean
  scored: boolean
}

export type CreateFlashcardInput = {
  sourceEventId: string
  front: string
  back: string
  concept: string
}

export const practicePath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/practice` as const

export const flashcardsPath = (courseId: string, lessonId: string) =>
  `${lessonPath(courseId, lessonId)}/flashcards` as const

export const practiceSummaryQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.practiceSummary(courseId, lessonId),
    queryFn: () => api.get<PracticeSummary>(`${practicePath(courseId, lessonId)}/summary`),
  })

export function invalidatePracticeSummary(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
) {
  return queryClient.invalidateQueries({
    queryKey: learningKeys.practiceSummary(courseId, lessonId),
    exact: true,
  })
}

/** Records one graded attempt; the stable sourceEventId makes a retry harmless. */
export async function recordPracticeEvidence(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  input: RecordEvidenceInput,
) {
  const result = await api.post<{ evidence: PracticeEvidenceRecord; deduplicated: boolean }>(
    `${practicePath(courseId, lessonId)}/evidence`,
    input,
  )
  // A later unaided success must refresh the next recommendation right away.
  await Promise.all([
    invalidatePracticeSummary(queryClient, courseId, lessonId),
    invalidateAdaptPlan(queryClient, courseId, lessonId),
  ])
  return result
}

export async function createFlashcard(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  input: CreateFlashcardInput,
) {
  const result = await api.post<{ flashcard: FlashcardRecord; deduplicated: boolean }>(
    flashcardsPath(courseId, lessonId),
    input,
  )
  await invalidatePracticeSummary(queryClient, courseId, lessonId)
  return result
}

export async function deleteFlashcard(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  cardId: string,
) {
  const result = await api.delete<{ cardId: string; deleted: true }>(
    `${flashcardsPath(courseId, lessonId)}/${encodeURIComponent(cardId)}`,
  )
  await invalidatePracticeSummary(queryClient, courseId, lessonId)
  return result
}

/** Explicit append only: nothing reaches the lesson note without this call. */
export async function appendLessonNote(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  input: { contentMarkdown: string; sourceEventId: string },
) {
  const result = await api.post<{
    lessonId: string
    contentMarkdown: string
    updatedAt: string
    deduplicated: boolean
  }>(`${lessonPath(courseId, lessonId)}/notes/append`, input)
  await queryClient.invalidateQueries({
    queryKey: learningKeys.note(courseId, lessonId),
    exact: true,
  })
  return result
}
