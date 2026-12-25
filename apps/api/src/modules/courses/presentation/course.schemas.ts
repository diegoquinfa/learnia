import { z } from '@hono/zod-openapi'
import { courseCoverColorSchema, courseRoleSchema, MAX_BRIEF, MAX_OBJECTIVE } from '@learnia/domain'

export const courseIdParamSchema = z.object({
  courseId: z.string().min(1),
})

export const moduleIdParamSchema = z.object({
  courseId: z.string().min(1),
  moduleId: z.string().min(1),
})

export const lessonIdParamSchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
})

export const createCourseBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(''),
    coverColor: courseCoverColorSchema.optional(),
    /** What the course is about, for the AI. Only editors can read it. */
    brief: z.string().trim().max(MAX_BRIEF).optional(),
  })
  .openapi('CreateCourseInput')

export const updateCourseBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(2000).optional(),
    coverColor: courseCoverColorSchema.optional(),
    brief: z.string().trim().max(MAX_BRIEF).optional(),
  })
  .openapi('UpdateCourseInput')

export const courseSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    coverColor: courseCoverColorSchema,
    programId: z.string().nullable(),
    position: z.number().int(),
    createdByUserId: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('CourseSummary')

export const listCoursesQuerySchema = z.object({
  scope: z.enum(['mine', 'all']).optional(),
})

export const myCourseItemSchema = courseSummarySchema
  .extend({
    myRole: courseRoleSchema.nullable(),
    canInvite: z.boolean(),
    /** True when access comes only from the program, not from a direct membership. */
    viaProgram: z.boolean(),
  })
  .openapi('MyCourseItem')

export const listCoursesResponseSchema = z
  .object({
    courses: z.array(myCourseItemSchema),
  })
  .openapi('ListCoursesResponse')

export const quizSummarySchema = z
  .object({
    id: z.string(),
    lessonId: z.string(),
    title: z.string(),
    questionCount: z.number().int(),
  })
  .openapi('QuizSummary')

export const lessonOutlineItemSchema = z
  .object({
    id: z.string(),
    moduleId: z.string(),
    title: z.string(),
    position: z.number().int(),
    /** Editors only. */
    objective: z.string().optional(),
    /** Editors only. */
    hasContent: z.boolean().optional(),
    quiz: quizSummarySchema.nullable(),
  })
  .openapi('LessonOutlineItem')

export const moduleOutlineItemSchema = z
  .object({
    id: z.string(),
    courseId: z.string(),
    title: z.string(),
    position: z.number().int(),
    lessons: z.array(lessonOutlineItemSchema),
  })
  .openapi('ModuleOutlineItem')

export const courseOutlineResponseSchema = z
  .object({
    course: courseSummarySchema,
    myRole: courseRoleSchema.nullable(),
    canInvite: z.boolean(),
    viaProgram: z.boolean(),
    /** Editors only. */
    brief: z.string().optional(),
    modules: z.array(moduleOutlineItemSchema),
  })
  .openapi('CourseOutlineResponse')

export const createModuleBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    position: z.number().int().min(0).default(0),
  })
  .openapi('CreateModuleInput')

export const updateModuleBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    position: z.number().int().min(0).optional(),
  })
  .openapi('UpdateModuleInput')

export const moduleResponseSchema = z
  .object({
    id: z.string(),
    courseId: z.string(),
    title: z.string(),
    position: z.number().int(),
    createdAt: z.string(),
  })
  .openapi('ModuleResponse')

export const createLessonBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    objective: z.string().trim().max(MAX_OBJECTIVE).default(''),
    contentMarkdown: z.string().default(''),
    position: z.number().int().min(0).default(0),
  })
  .openapi('CreateLessonInput')

export const updateLessonBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    objective: z.string().trim().max(MAX_OBJECTIVE).optional(),
    contentMarkdown: z.string().optional(),
    position: z.number().int().min(0).optional(),
  })
  .openapi('UpdateLessonInput')

export const quizQuestionInputSchema = z
  .object({
    prompt: z.string().trim().min(1),
    options: z.array(z.string().trim().min(1)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    explanation: z.string().optional(),
  })
  .refine((q) => q.correctIndex < q.options.length, {
    message: 'correctIndex must reference an existing option',
    path: ['correctIndex'],
  })

export const upsertQuizBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    questions: z.array(quizQuestionInputSchema).min(1).max(50),
  })
  .openapi('UpsertQuizInput')

export const quizQuestionResponseSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number().int().optional(),
  explanation: z.string().optional(),
  position: z.number().int(),
})

export const quizDetailSchema = z
  .object({
    id: z.string(),
    lessonId: z.string(),
    title: z.string(),
    questions: z.array(quizQuestionResponseSchema),
  })
  .openapi('QuizDetail')

export const lessonDetailResponseSchema = z
  .object({
    id: z.string(),
    moduleId: z.string(),
    title: z.string(),
    /** Editors only. */
    objective: z.string().optional(),
    contentMarkdown: z.string(),
    position: z.number().int(),
    createdAt: z.string(),
    updatedAt: z.string(),
    quiz: quizDetailSchema.nullable(),
  })
  .openapi('LessonDetailResponse')

export const deletedResponseSchema = z
  .object({
    deleted: z.literal(true),
  })
  .openapi('DeletedResponse')

export const reorderCourseBodySchema = z
  .object({
    modules: z.array(
      z.object({
        id: z.string().min(1),
        lessonIds: z.array(z.string().min(1)),
      }),
    ),
  })
  .openapi('ReorderCourseInput')

export const updatedResponseSchema = z
  .object({
    updated: z.literal(true),
  })
  .openapi('UpdatedResponse')

export const courseMemberParamSchema = z.object({
  courseId: z.string().min(1),
  userId: z.string().min(1),
})

export const courseMemberItemSchema = z
  .object({
    userId: z.string(),
    name: z.string(),
    email: z.string().nullable(),
    role: courseRoleSchema,
    canInvite: z.boolean(),
    viaProgram: z.boolean(),
    joinedAt: z.string(),
  })
  .openapi('CourseMemberItem')

export const listCourseMembersResponseSchema = z
  .object({
    members: z.array(courseMemberItemSchema),
  })
  .openapi('ListCourseMembersResponse')

export const updateCourseMemberBodySchema = z
  .object({
    role: z.enum(['editor', 'student']).optional(),
    canInvite: z.boolean().optional(),
  })
  .openapi('UpdateCourseMemberInput')
