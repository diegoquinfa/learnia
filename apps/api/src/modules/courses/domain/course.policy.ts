import {
  canEditCourse,
  DomainError,
  ERROR_CODES,
  type CourseRole,
  type InstanceRole,
} from '@learnia/domain'

export function assertCanCreateCourse(actorRole: InstanceRole): void {
  if (actorRole !== 'super_admin' && actorRole !== 'creator') {
    throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
  }
}

export function assertCanReadCourse(params: {
  actorRole: InstanceRole
  courseRole: CourseRole | null
}): void {
  if (params.actorRole === 'super_admin' || params.courseRole !== null) {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

export function assertCanEditCourse(params: {
  actorRole: InstanceRole
  courseRole: CourseRole | null
}): void {
  if (
    params.actorRole === 'super_admin' ||
    (params.courseRole !== null && canEditCourse(params.courseRole))
  ) {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

export function assertCanDeleteCourse(params: {
  actorRole: InstanceRole
  courseRole: CourseRole | null
}): void {
  if (params.actorRole === 'super_admin' || params.courseRole === 'owner') {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

/** The file holds the quiz answers and can be installed anywhere, so only the owner decides. */
export function canExportCourse(params: {
  actorRole: InstanceRole
  directCourseRole: CourseRole | null
}): boolean {
  return params.actorRole === 'super_admin' || params.directCourseRole === 'owner'
}

export function assertCanExportCourse(params: Parameters<typeof canExportCourse>[0]): void {
  if (!canExportCourse(params)) {
    throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
  }
}

export function canViewMemberEmails(params: {
  actorRole: InstanceRole
  courseRole: CourseRole | null
}): boolean {
  return (
    params.actorRole === 'super_admin' ||
    (params.courseRole !== null && canEditCourse(params.courseRole))
  )
}

export function assertCanManageCourseMembers(params: {
  actorRole: InstanceRole
  courseRole: CourseRole | null
}): void {
  if (params.actorRole === 'super_admin' || params.courseRole === 'owner') {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

export function assertCanRemoveCourseMember(params: {
  actorRole: InstanceRole
  actorUserId: string
  courseRole: CourseRole | null
  targetUserId: string
}): void {
  if (
    params.actorRole === 'super_admin' ||
    params.courseRole === 'owner' ||
    (params.courseRole !== null && params.actorUserId === params.targetUserId)
  ) {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

export function assertTargetMemberMutable(targetRole: CourseRole): void {
  if (targetRole === 'owner') {
    throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
  }
}

export function assertValidCourseOrder(params: {
  currentModuleIds: string[]
  currentLessonIds: string[]
  requestedModules: Array<{ id: string; lessonIds: string[] }>
}): void {
  const currentModules = new Set(params.currentModuleIds)
  const seenModules = new Set<string>()
  const currentLessons = new Set(params.currentLessonIds)
  const seenLessons = new Set<string>()

  if (params.requestedModules.length !== currentModules.size) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }

  for (const mod of params.requestedModules) {
    if (!currentModules.has(mod.id) || seenModules.has(mod.id)) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
    }
    seenModules.add(mod.id)

    for (const lessonId of mod.lessonIds) {
      if (!currentLessons.has(lessonId) || seenLessons.has(lessonId)) {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
      }
      seenLessons.add(lessonId)
    }
  }

  if (seenLessons.size !== currentLessons.size) {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 400)
  }
}
