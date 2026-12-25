import { z } from '@hono/zod-openapi'

export const inviteInstanceRoleSchema = z.enum(['creator', 'learner'])
export const inviteCourseRoleSchema = z.enum(['editor', 'student'])

export const createInviteBodySchema = z
  .object({
    courseId: z.string().min(1).nullable().optional(),
    programId: z.string().min(1).nullable().optional(),
    instanceRole: inviteInstanceRoleSchema.optional(),
    courseRole: inviteCourseRoleSchema.optional(),
    canInvite: z.boolean().optional(),
    maxUses: z.number().int().min(1).max(1000).default(1),
    expiresInHours: z.number().int().min(1).max(24 * 90).default(24 * 7),
  })
  .refine(
    (body) =>
      !body.programId ||
      (!body.courseId &&
        !body.canInvite &&
        (body.courseRole ?? 'student') === 'student' &&
        (body.instanceRole ?? 'learner') === 'learner'),
    { message: 'Program invites only grant student access', path: ['programId'] },
  )
  .openapi('CreateInviteInput')

export const inviteSummarySchema = z
  .object({
    id: z.string(),
    courseId: z.string().nullable(),
    programId: z.string().nullable(),
    instanceRole: inviteInstanceRoleSchema,
    courseRole: inviteCourseRoleSchema.nullable(),
    canInvite: z.boolean(),
    createdByUserId: z.string(),
    maxUses: z.number().int(),
    usesCount: z.number().int(),
    expiresAt: z.string(),
    revokedAt: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi('InviteSummary')

export const createInviteResponseSchema = z
  .object({
    invite: inviteSummarySchema,
    token: z.string(),
  })
  .openapi('CreateInviteResponse')

export const listInvitesQuerySchema = z
  .object({
    courseId: z.string().min(1).optional(),
    programId: z.string().min(1).optional(),
  })
  .refine((query) => !(query.courseId && query.programId), {
    message: 'Filter by course or by program, not both',
  })

export const listInvitesResponseSchema = z
  .object({
    invites: z.array(inviteSummarySchema),
  })
  .openapi('ListInvitesResponse')

export const inviteIdParamSchema = z.object({
  id: z.string().min(1),
})

export const inviteTokenParamSchema = z.object({
  token: z.string().min(1),
})

export const invitePreviewResponseSchema = z
  .object({
    valid: z.literal(true),
    type: z.enum(['instance', 'course', 'program']),
    instanceRole: inviteInstanceRoleSchema,
    courseId: z.string().nullable(),
    courseTitle: z.string().nullable(),
    programId: z.string().nullable(),
    programTitle: z.string().nullable(),
    courseRole: inviteCourseRoleSchema.nullable(),
    expiresAt: z.string(),
  })
  .openapi('InvitePreviewResponse')

export const acceptInviteBodySchema = z
  .object({
    name: z.string().min(1).optional(),
    email: z.string().email().optional(),
    password: z.string().min(8).optional(),
  })
  .optional()
  .openapi('AcceptInviteInput')

export const acceptInviteResponseSchema = z
  .object({
    joined: z.literal(true),
    userId: z.string(),
    courseId: z.string().nullable(),
    programId: z.string().nullable(),
  })
  .openapi('AcceptInviteResponse')
