import {
  DomainError,
  ERROR_CODES,
  exportPackage,
  type InstanceRole,
  type PackageMetadata,
} from '@learnia/domain'
import { assertCanExportCourse } from '../../courses/domain/course.policy'
import type { CourseRepository } from '../../courses/infrastructure/course.repository'
import { assertCanManageProgram } from '../../programs/domain/program.policy'
import type { ProgramRepository } from '../../programs/infrastructure/program.repository'
import type { CoursePackageRepository } from '../infrastructure/course-package.repository'
import { packageError } from './package-error'

type Actor = { id: string; instanceRole: InstanceRole }
type Options = { includeAiNotes: boolean; metadata?: PackageMetadata }

export async function exportCourse(
  repos: { packages: CoursePackageRepository; courses: CourseRepository },
  actor: Actor,
  courseId: string,
  options: Options,
) {
  assertCanExportCourse({
    actorRole: actor.instanceRole,
    directCourseRole: await repos.courses.getCourseRole(courseId, actor.id),
  })
  const { courses, metadata } = await repos.packages.loadSource('course', courseId)
  const [course] = courses
  if (!course) throw new DomainError(ERROR_CODES.COURSE_NOT_FOUND, 404)
  return write({ course }, course.title, metadata, options)
}

export async function exportProgram(
  repos: { packages: CoursePackageRepository; programs: ProgramRepository },
  actor: Actor,
  programId: string,
  options: Options,
) {
  const program = await repos.programs.findById(programId)
  assertCanManageProgram(actor, program)
  const { courses, metadata } = await repos.packages.loadSource('program', programId)
  // Checked on the courses that were read, so one added meanwhile cannot slip into the file.
  const roles = new Map(
    (
      await repos.programs.findCoursesWithDirectRole(
        courses.map((course) => course.id),
        actor.id,
      )
    ).map((row) => [row.id, row.role]),
  )
  for (const course of courses) {
    assertCanExportCourse({
      actorRole: actor.instanceRole,
      directCourseRole: roles.get(course.id) ?? null,
    })
  }
  const { id, title, description } = program
  return write({ program: { id, title, description, courses } }, title, metadata, options)
}

/** An imported course keeps its credits unless the author gives new ones. */
async function write(
  source: Parameters<typeof exportPackage>[0],
  title: string,
  imported: PackageMetadata,
  { includeAiNotes, metadata }: Options,
) {
  const result = await exportPackage(source, {
    includeAiNotes,
    metadata: { ...imported, ...metadata },
  })
  if (!result.ok) throw packageError(result.problem)
  return { text: result.text, filename: `${slug(title)}.learnia.json` }
}

const slug = (title: string) =>
  title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-|-$/g, '') || 'course'
