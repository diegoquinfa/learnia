import { beforeEach, describe, expect, it } from 'vitest'
import {
  call,
  registerThroughInvite,
  signUpAdmin,
  type TestEnv,
  type TestUser,
} from '../../../test-utils/api-client'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Id = { id: string }
type Detail = { canManage: boolean; courses: Array<{ id: string; title: string }> }

describe('programs', () => {
  let env: TestEnv
  let admin: TestUser
  let creator: TestUser
  let otherCreator: TestUser
  let learner: TestUser
  let programId: string

  const createCourse = async (user: TestUser, title: string) =>
    (await call<Id>(env, user, 'POST', '/courses', { title })).body.id
  const setCourses = (user: TestUser, courseIds: string[], id = programId) =>
    call<Detail>(env, user, 'PUT', `/programs/${id}/courses`, { courseIds })
  const detail = (user: TestUser) => call<Detail>(env, user, 'GET', `/programs/${programId}`)
  const invite = (user: TestUser, body: Record<string, unknown>) =>
    call<{ token: string; invite: Id }>(env, user, 'POST', '/invites', body)
  const accept = (user: TestUser, token: string) =>
    call(env, user, 'POST', `/invites/${token}/accept`, {})

  beforeEach(async () => {
    env = createTestEnv()
    admin = await signUpAdmin(env)
    creator = await registerThroughInvite(env, admin, 'creator', { instanceRole: 'creator' })
    otherCreator = await registerThroughInvite(env, admin, 'other', { instanceRole: 'creator' })
    learner = await registerThroughInvite(env, admin, 'learner')
    const created = await call<Id>(env, creator, 'POST', '/programs', { title: 'English' })
    expect(created.status).toBe(201)
    programId = created.body.id
  })

  it('only lets its creator or a super admin manage a program', async () => {
    const path = `/programs/${programId}`
    expect((await call(env, learner, 'POST', '/programs', { title: 'Nope' })).status).toBe(403)
    for (const outsider of [otherCreator, learner]) {
      const attempts = [
        call(env, outsider, 'GET', path),
        call(env, outsider, 'PATCH', path, { title: 'Nope' }),
        call(env, outsider, 'DELETE', path),
        call(env, outsider, 'GET', `${path}/members`),
        call(env, outsider, 'PUT', `${path}/courses`, { courseIds: [] }),
        call(env, outsider, 'POST', '/invites', { programId }),
        call(env, outsider, 'GET', `/invites?programId=${programId}`),
      ]
      for (const { status } of await Promise.all(attempts)) expect(status).toBe(403)
      expect((await call(env, outsider, 'GET', '/programs')).body).toEqual({ programs: [] })
    }
    expect((await call(env, otherCreator, 'GET', '/programs?scope=all')).status).toBe(403)
    expect((await call(env, admin, 'GET', '/programs?scope=all')).body).toMatchObject({
      programs: [{ id: programId, canManage: true }],
    })
    expect((await call(env, admin, 'PATCH', path, { title: 'English B' })).body).toMatchObject({
      title: 'English B',
    })
    expect((await call(env, creator, 'GET', '/programs/missing')).status).toBe(404)
    expect((await call(env, creator, 'DELETE', path)).status).toBe(200)
    expect((await call(env, creator, 'GET', path)).status).toBe(404)
  })

  it('orders courses and only accepts new courses from their owner', async () => {
    const a1 = await createCourse(creator, 'A1')
    const a2 = await createCourse(creator, 'A2')
    const foreign = await createCourse(otherCreator, 'Foreign')

    expect((await setCourses(creator, [a2, a1])).body.courses.map((c) => c.id)).toEqual([a2, a1])
    expect((await setCourses(creator, [a1, a2])).body.courses.map((c) => c.id)).toEqual([a1, a2])
    expect((await setCourses(creator, [a1, a1])).status).toBe(400)
    expect((await setCourses(creator, [a1, 'missing'])).status).toBe(404)
    expect((await setCourses(creator, [a1, foreign])).status).toBe(403)
    // An editor is not enough: the program opens the course to all its members.
    const editorInvite = await invite(otherCreator, { courseId: foreign, courseRole: 'editor' })
    await accept(creator, editorInvite.body.token)
    expect((await setCourses(creator, [a1, foreign])).status).toBe(403)
    // A rejected change leaves the program as it was.
    expect((await detail(creator)).body.courses.map((c) => c.id)).toEqual([a1, a2])

    // Once a super admin added it, the creator can keep ordering the program.
    expect((await setCourses(admin, [a1, a2, foreign])).status).toBe(200)
    expect((await setCourses(creator, [foreign, a1])).status).toBe(200)
    const a2Outline = await call(env, creator, 'GET', `/courses/${a2}`)
    expect(a2Outline.body).toMatchObject({ course: { programId: null } })
  })

  it('invites to every course of the program, present and future', async () => {
    const a1 = await createCourse(creator, 'A1')
    await setCourses(creator, [a1])
    const created = await invite(creator, { programId, maxUses: 2 })
    expect(created.status).toBe(201)
    expect(created.body.invite).toMatchObject({
      programId,
      courseId: null,
      courseRole: 'student',
      instanceRole: 'learner',
    })
    const { token } = created.body
    expect((await call(env, null, 'GET', `/invites/${token}`)).body).toMatchObject({
      type: 'program',
      programId,
      programTitle: 'English',
      courseId: null,
    })

    expect((await accept(learner, token)).body).toMatchObject({ programId, courseId: null })
    // The creator opening their own link does not spend a use.
    expect((await accept(creator, token)).status).toBe(200)
    // Accepting twice does not spend another use.
    expect((await accept(learner, token)).status).toBe(200)
    const list = await call<{ invites: Array<{ usesCount: number }> }>(
      env,
      creator,
      'GET',
      `/invites?programId=${programId}`,
    )
    expect(list.body.invites).toMatchObject([{ usesCount: 1 }])
    const instanceInvites = await call<{ invites: Array<{ programId: string | null }> }>(
      env,
      admin,
      'GET',
      '/invites',
    )
    expect(instanceInvites.body.invites.every((i) => i.programId === null)).toBe(true)

    const a2 = await createCourse(creator, 'A2')
    expect((await call(env, learner, 'GET', `/courses/${a2}`)).status).toBe(403)
    await setCourses(creator, [a1, a2])
    expect((await call(env, learner, 'GET', `/courses/${a2}`)).status).toBe(200)
    expect((await detail(learner)).body).toMatchObject({
      canManage: false,
      courses: [{ id: a1 }, { id: a2 }],
    })
  })

  it('registers new accounts as learners and removes them only from the program', async () => {
    const a1 = await createCourse(creator, 'A1')
    const a2 = await createCourse(creator, 'A2')
    await setCourses(creator, [a1, a2])
    const joined = await registerThroughInvite(env, creator, 'joined', { programId })
    expect((await call(env, joined, 'GET', '/me')).body).toMatchObject({
      user: { instanceRole: 'learner' },
      capabilities: { canAccessStudio: false },
    })
    const direct = await invite(creator, { courseId: a1 })
    await accept(joined, direct.body.token)

    const membersPath = `/programs/${programId}/members`
    expect((await call(env, creator, 'GET', membersPath)).body).toMatchObject({
      members: [{ userId: joined.id, name: 'joined' }],
    })
    expect((await call(env, joined, 'GET', membersPath)).status).toBe(403)
    expect((await call(env, learner, 'DELETE', `${membersPath}/${joined.id}`)).status).toBe(403)
    expect((await call(env, creator, 'DELETE', `${membersPath}/${joined.id}`)).status).toBe(200)
    expect((await call(env, creator, 'DELETE', `${membersPath}/${joined.id}`)).status).toBe(404)
    expect((await call(env, joined, 'GET', `/courses/${a1}`)).status).toBe(200)
    expect((await call(env, joined, 'GET', `/courses/${a2}`)).status).toBe(403)
    // A direct student sees the program, but only with the courses they can access.
    expect((await detail(joined)).body.courses).toMatchObject([{ id: a1 }])
  })

  it('lets a member leave the program without managing it', async () => {
    const a1 = await createCourse(creator, 'A1')
    await setCourses(creator, [a1])
    const member = await registerThroughInvite(env, creator, 'member', { programId })
    const listed = (user: TestUser) =>
      call<{ courses: unknown[] }>(env, user, 'GET', '/courses')
    expect((await listed(member)).body.courses).toMatchObject([{ id: a1, viaProgram: true }])
    expect((await listed(creator)).body.courses).toMatchObject([{ id: a1, viaProgram: false }])

    const leave = `/programs/${programId}/members/${member.id}`
    expect((await call(env, member, 'DELETE', leave)).status).toBe(200)
    expect((await listed(member)).body.courses).toEqual([])
  })

  it('rejects invites that mix targets or grant more than student access', async () => {
    const courseId = await createCourse(creator, 'A1')
    for (const extra of [
      { courseId },
      { courseRole: 'editor' },
      { canInvite: true },
      { instanceRole: 'creator' },
    ]) {
      expect((await invite(creator, { programId, ...extra })).status).toBe(400)
    }
    expect((await invite(creator, { programId: 'missing' })).status).toBe(404)
    const both = `/invites?programId=${programId}&courseId=${courseId}`
    expect((await call(env, creator, 'GET', both)).status).toBe(400)
  })

  it('lets the program manager revoke invites and drops them with the program', async () => {
    const byAdmin = await invite(admin, { programId })
    const path = `/invites/${byAdmin.body.invite.id}`
    expect((await call(env, otherCreator, 'DELETE', path)).status).toBe(403)
    expect((await call(env, creator, 'DELETE', path)).status).toBe(200)
    expect((await accept(learner, byAdmin.body.token)).status).toBe(410)

    const live = await invite(creator, { programId })
    await call(env, creator, 'DELETE', `/programs/${programId}`)
    expect((await accept(learner, live.body.token)).status).toBe(404)
  })
})
