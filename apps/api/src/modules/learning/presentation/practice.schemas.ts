import { z } from '@hono/zod-openapi'
import { exerciseTypeSchema, practiceOutcomeSchema, tutorActivityModeSchema } from '@learnia/domain'

export const recordPracticeEvidenceBodySchema = z
  .object({
    concept: z.string().trim().min(1).max(200),
    sourceEventId: z.string().min(1).max(128),
    activityMode: tutorActivityModeSchema.default('practice'),
    exerciseType: exerciseTypeSchema,
    outcome: practiceOutcomeSchema,
    hintUsed: z.boolean().default(false),
    scored: z.boolean().optional(),
  })
  .openapi('RecordPracticeEvidenceInput')

export const practiceEvidenceResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  courseId: z.string(),
  lessonId: z.string(),
  concept: z.string(),
  sourceEventId: z.string(),
  activityMode: tutorActivityModeSchema,
  exerciseType: exerciseTypeSchema,
  outcome: practiceOutcomeSchema,
  hintUsed: z.boolean(),
  scored: z.boolean(),
  createdAt: z.string(),
})

export const conceptReviewStateResponseSchema = z.object({
  courseId: z.string(),
  lessonId: z.string(),
  concept: z.string(),
  state: z.enum(['needs_review', 'in_progress', 'mastered']),
  scoredAttempts: z.number().int(),
  correctAttempts: z.number().int(),
  incorrectAttempts: z.number().int(),
  lastOutcome: practiceOutcomeSchema,
  lastHintUsed: z.boolean(),
  updatedAt: z.string(),
})

export const recordPracticeEvidenceResponseSchema = z
  .object({
    evidence: practiceEvidenceResponseSchema,
    deduplicated: z.boolean(),
    reviewStates: z.array(conceptReviewStateResponseSchema),
  })
  .openapi('RecordPracticeEvidenceResponse')

export const flashcardResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  courseId: z.string(),
  lessonId: z.string(),
  sourceEventId: z.string(),
  front: z.string(),
  back: z.string(),
  concept: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export const practiceSummaryResponseSchema = z
  .object({
    courseId: z.string(),
    lessonId: z.string(),
    evidence: z.array(practiceEvidenceResponseSchema),
    reviewStates: z.array(conceptReviewStateResponseSchema),
    flashcards: z.array(flashcardResponseSchema),
  })
  .openapi('PracticeSummaryResponse')

export const createFlashcardBodySchema = z
  .object({
    sourceEventId: z.string().min(1).max(128),
    front: z.string().min(1).max(4000),
    back: z.string().min(1).max(4000),
    concept: z.string().trim().min(1).max(200),
  })
  .openapi('CreateFlashcardInput')

export const createFlashcardResponseSchema = z
  .object({
    flashcard: flashcardResponseSchema,
    deduplicated: z.boolean(),
  })
  .openapi('CreateFlashcardResponse')

export const deleteFlashcardResponseSchema = z
  .object({
    cardId: z.string(),
    deleted: z.literal(true),
  })
  .openapi('DeleteFlashcardResponse')

export const appendLessonNoteBodySchema = z
  .object({
    contentMarkdown: z.string().trim().min(1).max(50_000),
    sourceEventId: z.string().min(1).max(128).optional(),
  })
  .openapi('AppendLessonNoteInput')

export const appendLessonNoteResponseSchema = z
  .object({
    lessonId: z.string(),
    contentMarkdown: z.string(),
    updatedAt: z.string(),
    deduplicated: z.boolean(),
  })
  .openapi('AppendLessonNoteResponse')

export const flashcardIdParamSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  cardId: z.string().min(1),
})
