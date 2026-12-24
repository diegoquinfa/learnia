import { z } from '@hono/zod-openapi'
import { courseCoverColorSchema, courseRoleSchema } from '@learnia/domain'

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

export const nextLearningItemSchema = z
  .object({
    kind: z.enum(['lesson', 'quiz']),
    lessonId: z.string(),
    title: z.string(),
  })
  .openapi('NextLearningItem')

export const courseProgressResponseSchema = z
  .object({
    courseId: z.string(),
    completedCount: z.number().int(),
    totalLessons: z.number().int(),
    percentage: z.number().int(),
    completedLessonIds: z.array(z.string()),
    attemptedQuizLessonIds: z.array(z.string()),
    quizScores: z
      .array(
        z.object({ lessonId: z.string(), score: z.number().int(), maxScore: z.number().int() }),
      )
      .describe('Latest attempt of each quiz'),
    nextLessonId: z.string().nullable(),
    next: nextLearningItemSchema.nullable(),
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

export const storedGradedQuestionResultSchema = gradedQuestionResultSchema.extend({
  prompt: z.string(),
  options: z.array(z.string()),
})

export const quizAttemptHistoryItemSchema = z.object({
  id: z.string(),
  quizId: z.string(),
  score: z.number().int(),
  maxScore: z.number().int(),
  answers: z.array(z.number().int()),
  results: z.array(storedGradedQuestionResultSchema).nullable(),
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

export const learningOverviewCourseSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    coverColor: courseCoverColorSchema,
    programId: z.string().nullable(),
    programTitle: z.string().nullable(),
    programDescription: z.string().nullable(),
    position: z.number().int(),
    myRole: courseRoleSchema,
    completedCount: z.number().int(),
    totalLessons: z.number().int(),
    lessonsDone: z.array(z.boolean()).describe('One flag per lesson, in course order'),
    next: nextLearningItemSchema.nullable(),
    lastActivityAt: z.string().nullable(),
  })
  .openapi('LearningOverviewCourse')

export const learningOverviewResponseSchema = z
  .object({
    courses: z.array(learningOverviewCourseSchema),
    activity: z
      .array(z.object({ kind: z.enum(['lesson', 'quiz']), at: z.string() }))
      .describe('Lessons completed and quizzes taken in the last 12 weeks'),
    review: z
      .array(
        z.object({
          courseId: z.string(),
          lessonId: z.string(),
          title: z.string(),
          score: z.number().int(),
          maxScore: z.number().int(),
        }),
      )
      .describe('Quizzes whose latest attempt has a mistake, weakest first'),
  })
  .openapi('LearningOverviewResponse')
