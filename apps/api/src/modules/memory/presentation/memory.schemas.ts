import { z } from '@hono/zod-openapi'
import {
  memoryCaptureModeSchema,
  memoryKindSchema,
  memoryScopeSchema,
  memoryStatusSchema,
} from '@learnia/domain'

export const memoryIdParamSchema = z.object({ id: z.string().min(1) })
export const memoryCourseIdParamSchema = z.object({ courseId: z.string().min(1) })

export const memorySettingsResponseSchema = z
  .object({
    memoryEnabled: z.boolean(),
    automaticCaptureEnabled: z.boolean(),
    recallEnabled: z.boolean(),
  })
  .openapi('MemorySettingsResponse')

export const updateMemorySettingsBodySchema = z
  .object({
    memoryEnabled: z.boolean().optional(),
    automaticCaptureEnabled: z.boolean().optional(),
    recallEnabled: z.boolean().optional(),
  })
  .openapi('UpdateMemorySettingsInput')

export const memoryRecordResponseSchema = z
  .object({
    id: z.string(),
    userId: z.string(),
    scope: memoryScopeSchema,
    courseId: z.string().nullable(),
    lessonId: z.string().nullable(),
    kind: memoryKindSchema,
    topicKey: z.string(),
    content: z.string(),
    captureMode: memoryCaptureModeSchema,
    status: memoryStatusSchema,
    sourceEventId: z.string().nullable(),
    revision: z.number().int(),
    expiresAt: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('MemoryRecordResponse')

export const listMemoriesResponseSchema = z
  .object({ memories: z.array(memoryRecordResponseSchema) })
  .openapi('ListMemoriesResponse')

export const listMemoriesQuerySchema = z.object({
  scope: memoryScopeSchema.optional(),
  courseId: z.string().min(1).optional(),
})

const id = z.string().min(1).max(128)
const topicKey = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9]*(?:[/._-][a-z0-9]+)*$/)
const content = z.string().trim().min(1).max(400)

export const createMemoryBodySchema = z
  .object({
    scope: memoryScopeSchema,
    courseId: id.nullable().optional(),
    lessonId: id.nullable().optional(),
    kind: memoryKindSchema.default('preference'),
    topicKey,
    content,
    captureMode: memoryCaptureModeSchema.default('manual'),
    sourceEventId: z.string().min(1).max(256).nullable().optional(),
    expectedRevision: z.number().int().min(1).optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .openapi('CreateMemoryInput')

export const editMemoryBodySchema = z
  .object({
    content,
    expectedRevision: z.number().int().min(1),
  })
  .openapi('EditMemoryInput')

export const undoMemoryBodySchema = z
  .object({ expectedRevision: z.number().int().min(1) })
  .openapi('UndoMemoryInput')

export const undoMemoryResponseSchema = z
  .object({
    undone: z.literal(true),
    record: memoryRecordResponseSchema.nullable(),
  })
  .openapi('UndoMemoryResponse')

export const deletedMemoryResponseSchema = z
  .object({ deleted: z.literal(true) })
  .openapi('DeletedMemoryResponse')

export const clearedCourseMemoriesResponseSchema = z
  .object({ deleted: z.literal(true), cleared: z.number().int() })
  .openapi('ClearedCourseMemoriesResponse')
