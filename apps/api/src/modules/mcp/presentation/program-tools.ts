import type { D1Binding } from '@learnia/db'
import { DomainError, ERROR_CODES } from '@learnia/domain'
import { toolDefinition } from '@tanstack/ai'
import { z } from 'zod'
import { assertCanCreateCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { setProgramCourses } from '../../programs/application/set-program-courses'
import {
  assertCanManageProgram,
  canManageProgram,
  type ProgramActor,
} from '../../programs/domain/program.policy'
import { createProgramRepository } from '../../programs/infrastructure/program.repository'
import {
  programIdParamSchema,
  setProgramCoursesBodySchema,
  updateProgramBodySchema,
} from '../../programs/presentation/program.schemas'
import { parseToolInput } from './tool-input'

const emptyInputSchema = z.object({})
const upsertProgramInputSchema = z.object({
  programId: programIdParamSchema.shape.programId.optional(),
  title: updateProgramBodySchema.shape.title.unwrap(),
  description: updateProgramBodySchema.shape.description,
})
const addCourseToProgramInputSchema = programIdParamSchema.extend({
  courseId: z.string().min(1),
  position: z.number().int().min(0).optional(),
})

export function createProgramTools(params: { binding: D1Binding; actor: ProgramActor }) {
  const { actor } = params
  const courseRepo = createCourseRepository(params.binding)
  const programRepo = createProgramRepository(params.binding)

  const listMyPrograms = toolDefinition({
    name: 'list_my_programs',
    description:
      'List the programs the authenticated user can see, each with its ordered courses.',
    inputSchema: emptyInputSchema,
  }).server(async () => {
    const [programs, courses] = await Promise.all([
      programRepo.listForUser(actor.id),
      courseRepo.listCoursesForUser(actor.id),
    ])
    return {
      programs: programs.map((program) => ({
        id: program.id,
        title: program.title,
        description: program.description,
        canManage: canManageProgram(actor, program),
        courses: courses
          .filter((course) => course.programId === program.id)
          .toSorted((a, b) => a.position - b.position)
          .map((course) => ({ id: course.id, title: course.title })),
      })),
    }
  })

  const upsertProgram = toolDefinition({
    name: 'upsert_program',
    description:
      'Create a program that groups courses (creator/super_admin), or update one you manage by passing programId.',
    inputSchema: upsertProgramInputSchema,
  }).server(async (rawInput) => {
    const { programId, title, description } = parseToolInput(
      upsertProgramInputSchema,
      rawInput,
    )
    if (programId) {
      assertCanManageProgram(actor, await programRepo.findById(programId))
      const updated = await programRepo.update(programId, { title, description }, new Date())
      if (!updated) throw new DomainError(ERROR_CODES.PROGRAM_NOT_FOUND, 404)
      return { id: updated.id, title: updated.title }
    }
    assertCanCreateCourse(actor.instanceRole)
    const created = await programRepo.create({
      title,
      description: description ?? '',
      userId: actor.id,
      now: new Date(),
    })
    return { id: created.id, title: created.title }
  })

  const addCourseToProgram = toolDefinition({
    name: 'add_course_to_program',
    description:
      'Add a course you own to a program you manage, or move it inside the program. Every program member gets access to it. Position is zero-based and defaults to the end.',
    inputSchema: addCourseToProgramInputSchema,
  }).server(async (rawInput) => {
    const { programId, courseId, position } = parseToolInput(
      addCourseToProgramInputSchema,
      rawInput,
    )
    const current = await programRepo.listCourses(programId)
    const next = current.map((course) => course.id).filter((id) => id !== courseId)
    next.splice(position ?? next.length, 0, courseId)
    const { courseIds } = parseToolInput(setProgramCoursesBodySchema, { courseIds: next })
    await setProgramCourses(programRepo, actor, programId, courseIds)
    return { programId, courseIds }
  })

  return [listMyPrograms, upsertProgram, addCourseToProgram] as const
}
