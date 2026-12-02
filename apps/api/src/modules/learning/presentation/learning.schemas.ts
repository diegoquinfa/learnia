import { z } from '@hono/zod-openapi'

export const setLessonProgressBodySchema = z
  .object({
    completed: z.boolean(),
  })
  .openapi('SetLessonProgressInput')

export const lessonProgressResponseSchema = z
  .object({
    lessonId: z.string(),
    completed: z.boolean(),
    completedAt: z.string().nullable(),
    updatedAt: z.string(),
  })
  .openapi('LessonProgressResponse')

export const courseProgressResponseSchema = z
  .object({
    courseId: z.string(),
    completedCount: z.number().int(),
    totalLessons: z.number().int(),
    percentage: z.number().int(),
    completedLessonIds: z.array(z.string()),
    nextLessonId: z.string().nullable(),
  })
  .openapi('CourseProgressResponse')

export const submitQuizAttemptBodySchema = z
  .object({
    answers: z.array(z.number().int().min(0)).min(1),
  })
  .openapi('SubmitQuizAttemptInput')

export const gradedQuestionResultSchema = z.object({
  questionId: z.string(),
  selectedIndex: z.number().int(),
  correctIndex: z.number().int(),
  correct: z.boolean(),
  explanation: z.string(),
})

export const quizAttemptSubmissionResponseSchema = z
  .object({
    attemptId: z.string(),
    quizId: z.string(),
    score: z.number().int(),
    maxScore: z.number().int(),
    percentage: z.number().int(),
    results: z.array(gradedQuestionResultSchema),
    createdAt: z.string(),
  })
  .openapi('QuizAttemptSubmissionResponse')

export const quizAttemptHistoryItemSchema = z.object({
  id: z.string(),
  quizId: z.string(),
  score: z.number().int(),
  maxScore: z.number().int(),
  answers: z.array(z.number().int()),
  createdAt: z.string(),
})

export const listQuizAttemptsResponseSchema = z
  .object({
    attempts: z.array(quizAttemptHistoryItemSchema),
  })
  .openapi('ListQuizAttemptsResponse')

export const upsertLessonNoteBodySchema = z
  .object({
    contentMarkdown: z.string().max(50_000),
  })
  .openapi('UpsertLessonNoteInput')

export const lessonNoteResponseSchema = z
  .object({
    lessonId: z.string(),
    contentMarkdown: z.string(),
    updatedAt: z.string().nullable(),
  })
  .openapi('LessonNoteResponse')
