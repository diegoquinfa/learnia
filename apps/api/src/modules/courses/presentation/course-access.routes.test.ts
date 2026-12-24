import { createDb, eq, schema } from '@learnia/db'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  call,
  registerThroughInvite,
  signUpAdmin,
  type TestEnv,
  type TestUser,
} from '../../../test-utils/api-client'
import { createTestEnv } from '../../../test-utils/memory-d1'

describe('course access through a program', () => {
  let env: TestEnv
  let admin: TestUser
  let student: TestUser
  let courseId: string
  let lessonId: string

  const db = () => createDb(env.DB)
  const setProgram = (programId: string | null) =>
    db().update(schema.courses).set({ programId }).where(eq(schema.courses.id, courseId))

  beforeEach(async () => {
    env = createTestEnv()
    admin = await signUpAdmin(env)
    student = await registerThroughInvite(env, admin, 'student')
    const course = await call<{ id: string }>(env, admin, 'POST', '/courses', { title: 'A1' })
    courseId = course.body.id
    const mod = await call<{ id: string }>(env, admin, 'POST', `/courses/${courseId}/modules`, {
      title: 'Basics',
    })
    const lesson = await call<{ id: string }>(
      env,
      admin,
      'POST',
      `/courses/${courseId}/modules/${mod.body.id}/lessons`,
      { title: 'Alphabet' },
    )
    lessonId = lesson.body.id
    const now = new Date()
    await db().insert(schema.programs).values({
      id: 'english',
      title: 'English',
      description: 'From A1 to C1',
      createdByUserId: admin.id,
      createdAt: now,
      updatedAt: now,
    })
    await db()
      .insert(schema.programMembers)
      .values({ programId: 'english', userId: student.id, joinedAt: now })
  })

  it('follows the course in and out of the program and keeps progress', async () => {
    const progressPath = `/courses/${courseId}/lessons/${lessonId}/progress`
    const complete = () => call(env, student, 'PUT', progressPath, { completed: true })
    const overview = () =>
      call<{ courses: unknown[] }>(env, student, 'GET', '/learning/overview')

    expect((await complete()).status).toBe(403)
    expect((await overview()).body.courses).toEqual([])

    await setProgram('english')
    expect((await complete()).status).toBe(200)
    expect((await overview()).body.courses).toMatchObject([
      {
        id: courseId,
        title: 'A1',
        programId: 'english',
        programTitle: 'English',
        programDescription: 'From A1 to C1',
        position: 0,
        myRole: 'student',
        completedCount: 1,
        totalLessons: 1,
      },
    ])
    const listed = await call<{ courses: unknown[] }>(env, student, 'GET', '/courses')
    expect(listed.body.courses).toMatchObject([
      { id: courseId, myRole: 'student', canInvite: false, viaProgram: true, programId: 'english' },
    ])
    expect((await call(env, student, 'GET', `/courses/${courseId}`)).body).toMatchObject({
      myRole: 'student',
      canInvite: false,
      viaProgram: true,
    })
    expect(
      (await call(env, student, 'PATCH', `/courses/${courseId}`, { title: 'Hacked' })).status,
    ).toBe(403)

    await setProgram(null)
    expect((await call(env, student, 'GET', `/courses/${courseId}`)).status).toBe(403)
    expect((await overview()).body.courses).toEqual([])

    await setProgram('english')
    expect((await overview()).body.courses).toMatchObject([{ completedCount: 1 }])
  })

  it('prefers the direct role, counts the course once, and marks program members', async () => {
    await setProgram('english')
    const membersPath = `/courses/${courseId}/members`
    const members = async () =>
      (await call<{ members: Array<{ userId: string }> }>(env, admin, 'GET', membersPath)).body
        .members.find((member) => member.userId === student.id)

    expect(await members()).toMatchObject({ role: 'student', viaProgram: true })
    // Program access is managed from the program, not from the course.
    const memberPath = `${membersPath}/${student.id}`
    expect((await call(env, admin, 'DELETE', memberPath)).status).toBe(404)
    expect((await call(env, admin, 'PATCH', memberPath, { role: 'editor' })).status).toBe(404)

    // A direct course invite still upgrades a program student.
    const invite = await call<{ token: string }>(env, admin, 'POST', '/invites', {
      courseId,
      courseRole: 'editor',
    })
    expect(
      (await call(env, student, 'POST', `/invites/${invite.body.token}/accept`, {})).status,
    ).toBe(200)
    expect(await members()).toMatchObject({ role: 'editor', viaProgram: false })
    const overview = await call<{ courses: unknown[] }>(env, student, 'GET', '/learning/overview')
    expect(overview.body.courses).toHaveLength(1)
    expect(overview.body.courses).toMatchObject([{ myRole: 'editor', totalLessons: 1 }])

    // Dropping the direct membership falls back to program access.
    expect((await call(env, admin, 'DELETE', memberPath)).status).toBe(200)
    expect(await members()).toMatchObject({ role: 'student', viaProgram: true })
  })

  it('keeps the course when its program is deleted', async () => {
    await setProgram('english')
    await db().delete(schema.programs).where(eq(schema.programs.id, 'english'))
    expect((await call(env, admin, 'GET', `/courses/${courseId}`)).body).toMatchObject({
      course: { id: courseId, programId: null },
    })
    expect((await call(env, student, 'GET', `/courses/${courseId}`)).status).toBe(403)
  })
})
