import {
  DomainError,
  ERROR_CODES,
  type CourseRole,
  type InstanceRole,
} from '@learnia/domain'

export type ProgramActor = { id: string; instanceRole: InstanceRole }

export function canManageProgram(
  actor: ProgramActor,
  program: { createdByUserId: string },
): boolean {
  return actor.instanceRole === 'super_admin' || program.createdByUserId === actor.id
}

export function assertCanManageProgram(
  actor: ProgramActor,
  program: { createdByUserId: string } | null,
): asserts program is { createdByUserId: string } {
  if (!program) {
    throw new DomainError(ERROR_CODES.PROGRAM_NOT_FOUND, 404)
  }
  if (!canManageProgram(actor, program)) {
    throw new DomainError(ERROR_CODES.PROGRAM_FORBIDDEN, 403)
  }
}

/** Adding a course opens it to every program member, so only its owner decides. */
export function assertCanAddCourseToProgram(params: {
  actorRole: InstanceRole
  directCourseRole: CourseRole | null
}): void {
  if (params.actorRole !== 'super_admin' && params.directCourseRole !== 'owner') {
    throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
  }
}

export function assertCanRemoveProgramMember(
  actor: ProgramActor,
  program: { createdByUserId: string },
  targetUserId: string,
): void {
  if (actor.id !== targetUserId) assertCanManageProgram(actor, program)
}
