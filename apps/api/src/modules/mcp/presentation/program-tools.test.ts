import { describe, expect, it } from 'vitest'
import { createTestEnv } from '../../../test-utils/memory-d1'
import { createLearniaTools, type McpActor } from './learnia-tools'

function toolsFor(env: ReturnType<typeof createTestEnv>, actor: McpActor) {
  const tools = createLearniaTools({ binding: env.DB, actor })
  return async (name: string, input: unknown = {}) => {
    const tool = tools.find((candidate) => candidate.name === name)
    if (!tool) throw new Error(`Missing tool ${name}`)
    const execute = tool.execute as (args: unknown) => Promise<Record<string, unknown>>
    return execute(input)
  }
}

describe('MCP program tools', () => {
  it('builds an ordered program and enforces the REST permissions', async () => {
    const env = createTestEnv()
    const creator = toolsFor(env, { id: 'creator', instanceRole: 'creator' })
    const other = toolsFor(env, { id: 'other', instanceRole: 'creator' })
    const learner = toolsFor(env, { id: 'learner', instanceRole: 'learner' })

    await expect(learner('upsert_program', { title: 'No' })).rejects.toThrow('AUTH_FORBIDDEN')
    const { id: programId } = await creator('upsert_program', { title: 'English' })
    const { id: a1 } = await creator('create_course', { title: 'A1' })
    const { id: a2 } = await creator('create_course', { title: 'A2' })
    const { id: foreign } = await other('create_course', { title: 'Foreign' })

    await creator('add_course_to_program', { programId, courseId: a2 })
    expect(await creator('add_course_to_program', { programId, courseId: a1, position: 0 })).toEqual(
      { programId, courseIds: [a1, a2] },
    )
    // Adding it again moves it instead of duplicating it.
    expect(await creator('add_course_to_program', { programId, courseId: a1 })).toEqual({
      programId,
      courseIds: [a2, a1],
    })
    await expect(
      creator('add_course_to_program', { programId, courseId: foreign }),
    ).rejects.toThrow('COURSE_FORBIDDEN')
    await expect(
      other('add_course_to_program', { programId, courseId: foreign }),
    ).rejects.toThrow('PROGRAM_FORBIDDEN')
    await expect(other('upsert_program', { programId, title: 'Mine' })).rejects.toThrow(
      'PROGRAM_FORBIDDEN',
    )

    // Renaming without a description keeps the stored one.
    await creator('upsert_program', { programId, title: 'English', description: 'A1 to C2' })
    await creator('upsert_program', { programId, title: 'English B' })
    expect(await creator('list_my_programs')).toEqual({
      programs: [
        {
          id: programId,
          title: 'English B',
          description: 'A1 to C2',
          canManage: true,
          courses: [
            { id: a2, title: 'A2' },
            { id: a1, title: 'A1' },
          ],
        },
      ],
    })
    expect(await other('list_my_programs')).toEqual({ programs: [] })
  })
})
