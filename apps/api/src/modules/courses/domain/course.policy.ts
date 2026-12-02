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
