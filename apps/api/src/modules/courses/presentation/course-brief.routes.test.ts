import { describe, expect, it } from 'vitest'
import { api } from '../../../index'
import { createTestEnv } from '../../../test-utils/memory-d1'

type Outline = {
  brief?: string
  modules: Array<{
    lessons: Array<{ id: string; title: string; objective?: string; hasContent?: boolean }>
  }>
}

async function setup() {
  const env = createTestEnv()
  const send = (path: string, method: string, body?: unknown, cookie?: string) =>
    api.request(
      `/api${path}`,
      {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      env,
    )
  const signUp = await send('/auth/sign-up/email', 'POST', {
    name: 'Admin',
    email: 'admin@learnia.dev',
    password: 'password-123456',
  })
  const admin = signUp.headers.get('set-cookie')!.split(';')[0]!
  const create = async (path: string, body: unknown) =>
    (await (await send(path, 'POST', body, admin)).json()) as { id: string }

  const course = await create('/courses', { title: 'Bread', brief: 'For beginners at home' })
  const mod = await create(`/courses/${course.id}/modules`, { title: 'Dough' })
  const lessons = `/courses/${course.id}/modules/${mod.id}/lessons`
  const flour = await create(lessons, { title: 'Flour', objective: 'Pick a flour' })
  await create(lessons, { title: 'Water', contentMarkdown: 'Text', position: 1 })
  await create(lessons, { title: 'Salt', contentMarkdown: ' \n\t', position: 2 })

  const invite = (await (
    await send(
      '/invites',
      'POST',
      { type: 'course', courseId: course.id, courseRole: 'student' },
      admin,
    )
  ).json()) as { token: string }
  const accepted = await send(`/invites/${invite.token}/accept`, 'POST', {
    name: 'Student',
    email: 'student@learnia.dev',
    password: 'password-123456',
  })
  expect(accepted.status).toBe(201)
  const student = accepted.headers.get('set-cookie')!.split(';')[0]!
  const outline = async (cookie: string) =>
    (await (await send(`/courses/${course.id}`, 'GET', undefined, cookie)).json()) as Outline
  return { send, admin, student, course, flour, outline }
}

describe('course brief and lesson objectives', () => {
  it('gives editors the brief, the objectives and which lessons are still empty', async () => {
    const { admin, outline } = await setup()
    const { brief, modules } = await outline(admin)
    expect(brief).toBe('For beginners at home')
    expect(
      modules[0]!.lessons.map(({ title, objective, hasContent }) => [title, objective, hasContent]),
    ).toEqual([
      ['Flour', 'Pick a flour', false],
      ['Water', '', true],
      ['Salt', '', false],
    ])
  })

  it('never shows them to students', async () => {
    const { send, student, course, flour, outline } = await setup()
    const lesson = await send(
      `/courses/${course.id}/lessons/${flour.id}`,
      'GET',
      undefined,
      student,
    )
    const seen = JSON.stringify([
      await outline(student),
      await lesson.json(),
      await (await send('/courses', 'GET', undefined, student)).json(),
    ])
    expect(seen).toContain('Flour')
    expect(seen).not.toContain('For beginners at home')
    expect(seen).not.toMatch(/objective|hasContent/)
  })

  it('updates each one without touching the rest', async () => {
    const { send, admin, course, flour, outline } = await setup()
    const patch = (path: string, body: unknown) =>
      send(`/courses/${course.id}${path}`, 'PATCH', body, admin)
    expect((await patch('', { brief: 'For bakers' })).status).toBe(200)
    expect((await patch('', { title: 'Better bread' })).status).toBe(200)
    expect((await patch(`/lessons/${flour.id}`, { objective: 'Mill it' })).status).toBe(200)
    const { brief, modules } = await outline(admin)
    expect(brief).toBe('For bakers')
    expect(modules[0]!.lessons[0]).toMatchObject({ title: 'Flour', objective: 'Mill it' })
    expect((await patch('', { brief: 'x'.repeat(5001) })).status).toBe(400)
  })
})
