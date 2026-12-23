import { z } from '@hono/zod-openapi'
import {
  adaptiveReasonCodeSchema,
  adaptiveRecommendationKindSchema,
  difficultyTierSchema,
} from '@learnia/domain'

export const adaptPlanQuerySchema = z.object({
  lessonId: z.string().min(1).optional(),
})

export const skipBodySchema = z
  .object({
    concept: z.string().trim().min(1).max(200),
    lessonId: z.string().min(1).optional(),
    durationHours: z.number().int().min(1).max(720).default(24),
  })
  .openapi('SkipConceptInput')

export const deleteSkipQuerySchema = z.object({
  concept: z.string().trim().min(1).max(200),
  lessonId: z.string().min(1).optional(),
})

export const adaptiveRecommendationResponseSchema = z.object({
  concept: z.string(),
  kind: adaptiveRecommendationKindSchema,
  difficulty: difficultyTierSchema,
  reasonCode: adaptiveReasonCodeSchema,
  dueAt: z.number().int(),
  unaidedStreak: z.number().int(),
})

export const reviewSkipResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  courseId: z.string(),
  lessonId: z.string().nullable(),
  concept: z.string(),
  skippedUntil: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const adaptivePlanResponseSchema = z
  .object({
    nextRecommendation: adaptiveRecommendationResponseSchema.nullable(),
    dueItems: z.array(adaptiveRecommendationResponseSchema),
    skippedItems: z.array(reviewSkipResponseSchema),
    hasSufficientEvidence: z.boolean(),
  })
  .openapi('AdaptivePlanResponse')
