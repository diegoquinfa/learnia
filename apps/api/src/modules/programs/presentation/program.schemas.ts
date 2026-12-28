import { z } from '@hono/zod-openapi'
import { courseCoverColorSchema, MAX_PROGRAM_COURSES } from '@learnia/domain'
import { attributionSchema } from '../../course-packages/presentation/course-package.schemas'

export const programIdParamSchema = z.object({
  programId: z.string().min(1),
})

export const programMemberParamSchema = programIdParamSchema.extend({
  userId: z.string().min(1),
})

export const listProgramsQuerySchema = z.object({
  scope: z.enum(['mine', 'all']).optional(),
})

export const createProgramBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(''),
  })
  .openapi('CreateProgramInput')

export const updateProgramBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(2000).optional(),
  })
  .openapi('UpdateProgramInput')

export const setProgramCoursesBodySchema = z
  .object({
    courseIds: z
      .array(z.string().min(1))
      .max(MAX_PROGRAM_COURSES)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'courseIds must be unique',
      }),
  })
  .openapi('SetProgramCoursesInput')

export const programSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    canManage: z.boolean(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('ProgramSummary')

export const listProgramsResponseSchema = z
  .object({ programs: z.array(programSummarySchema) })
  .openapi('ListProgramsResponse')

export const programDetailSchema = programSummarySchema
  .extend({
    /** Its manager, when every course is theirs too. */
    canExport: z.boolean(),
    /** AI drafts that an export leaves out; 0 when the caller cannot export. */
    drafts: z.number().int(),
    /** Null unless the program was imported with credits. */
    attribution: attributionSchema,
    courses: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        description: z.string(),
        coverColor: courseCoverColorSchema,
        position: z.number().int(),
      }),
    ),
  })
  .openapi('ProgramDetail')

export const listProgramMembersResponseSchema = z
  .object({
    members: z.array(
      z.object({
        userId: z.string(),
        name: z.string(),
        email: z.string(),
        joinedAt: z.string(),
      }),
    ),
  })
  .openapi('ListProgramMembersResponse')
