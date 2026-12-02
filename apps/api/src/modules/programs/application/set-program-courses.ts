import { DomainError, ERROR_CODES } from '@learnia/domain'
import {
  assertCanAddCourseToProgram,
  assertCanManageProgram,
  type ProgramActor,
} from '../domain/program.policy'
import type { ProgramRepository } from '../infrastructure/program.repository'

/** Shared by the REST route and the MCP tool so both enforce the same rules. */
export async function setProgramCourses(
  repo: ProgramRepository,
  actor: ProgramActor,
  programId: string,
  courseIds: string[],
) {
  assertCanManageProgram(actor, await repo.findById(programId))

  const current = new Set((await repo.listCourses(programId)).map((course) => course.id))
  const added = courseIds.filter((id) => !current.has(id))
  const found = new Map(
    (await repo.findCoursesWithDirectRole(added, actor.id)).map((row) => [row.id, row.role]),
  )
  for (const courseId of added) {
    const directCourseRole = found.get(courseId)
    if (directCourseRole === undefined) {
      throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
    }
    assertCanAddCourseToProgram({ actorRole: actor.instanceRole, directCourseRole })
  }

  await repo.setCourses(programId, courseIds)
}
