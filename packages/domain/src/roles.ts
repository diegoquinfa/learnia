import { z } from 'zod'

export const instanceRoleSchema = z.enum(['super_admin', 'creator', 'learner'])
export type InstanceRole = z.infer<typeof instanceRoleSchema>

export const courseRoleSchema = z.enum(['owner', 'editor', 'student'])
export type CourseRole = z.infer<typeof courseRoleSchema>

export const registrationModeSchema = z.enum(['invite_only', 'open'])
export type RegistrationMode = z.infer<typeof registrationModeSchema>

export const courseCoverColorSchema = z.enum([
  'ink',
  'signal',
  'sand',
  'moss',
  'clay',
  'ocean',
])
export type CourseCoverColor = z.infer<typeof courseCoverColorSchema>

export const userCapabilitiesSchema = z.object({
  canCreateCourses: z.boolean(),
  canManageInstance: z.boolean(),
  canAccessStudio: z.boolean(),
  hasInAppAi: z.boolean(),
})
export type UserCapabilities = z.infer<typeof userCapabilitiesSchema>

export function computeUserCapabilities(params: {
  instanceRole: InstanceRole
  hasInAppAi: boolean
  hasEditableCourse?: boolean
}): UserCapabilities {
  const canCreateCourses =
    params.instanceRole === 'super_admin' || params.instanceRole === 'creator'
  return {
    canCreateCourses,
    canManageInstance: params.instanceRole === 'super_admin',
    canAccessStudio: canCreateCourses || Boolean(params.hasEditableCourse),
    hasInAppAi: params.hasInAppAi,
  }
}

export function canEditCourse(courseRole: CourseRole): boolean {
  return courseRole === 'owner' || courseRole === 'editor'
}

export function canInviteToCourse(params: {
  courseRole: CourseRole
  canInviteFlag: boolean
}): boolean {
  return (
    params.courseRole === 'owner' ||
    params.courseRole === 'editor' ||
    params.canInviteFlag
  )
}
