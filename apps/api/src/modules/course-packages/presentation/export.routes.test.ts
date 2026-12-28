import { PACKAGE_LIMITS, parsePackage } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import { courseFile, programFile, quiz, setup } from './course-package.fixture'

type Id = { id: string }

describe('POST /courses/{courseId}/export', () => {
  it('downloads a private file that can be installed again', async () => {
    const { creator, other, send, exportFile, install } = await setup('other')
    const { body: course } = await send<Id>(creator, 'POST', '/courses', {
      title: 'Pan & Café',
      brief: 'secret brief',
    })
    const modules = `/courses/${course.id}/modules`
    // Created out of order: the file follows the positions.
    await send(creator, 'POST', modules, { title: 'Second', position: 1 })
    const { body: first } = await send<Id>(creator, 'POST', modules, {
      title: 'First',
      position: 0,
    })
    const { body: lesson } = await send<Id>(creator, 'POST', `${modules}/${first.id}/lessons`, {
      title: 'Flour',
      objective: 'secret objective',
      contentMarkdown: '# Flour',
    })
    await send(creator, 'PUT', `/courses/${course.id}/lessons/${lesson.id}/quiz`, quiz)

    const { status, headers, text } = await exportFile(creator, `/courses/${course.id}`, {
      metadata: { credit: 'Ana' },
    })
    expect(status).toBe(200)
    expect(headers.get('content-type')).toMatch(/^application\/json/)
    expect(headers.get('content-disposition')).toBe('attachment; filename="pan-cafe.learnia.json"')
    expect(headers.get('cache-control')).toBe('private, no-store')
    expect(headers.get('x-content-type-options')).toBe('nosniff')
    for (const hidden of ['secret', course.id, first.id, lesson.id, creator.id]) {
      expect(text).not.toContain(hidden)
    }
    const file = JSON.parse(text)
    expect(file).toMatchObject({
      metadata: { credit: 'Ana' },
      course: {
        title: 'Pan & Café',
        modules: [{ title: 'First', lessons: [{ title: 'Flour', quiz }] }, { title: 'Second' }],
      },
    })
    expect((await install(other, file)).status).toBe(201)

    const notes = await exportFile(creator, `/courses/${course.id}`, { includeAiNotes: true })
    expect(notes.text).toContain('secret brief')
    expect(notes.text).toContain('secret objective')
  })

  it('keeps the keys and the attribution of an imported course', async () => {
    const { creator, install, exportFile } = await setup()
    const { courseId } = (await install(creator, courseFile())).body
    const { text } = await exportFile(creator, `/courses/${courseId}`, {
      includeAiNotes: true,
      metadata: { release: '2.0.0' },
    })
    expect(JSON.parse(text)).toMatchObject({
      metadata: { credit: 'Ana', license: 'CC-BY-4.0', packageId: 'original', release: '2.0.0' },
      course: { modules: [{ key: 'dough', lessons: [{ key: 'flour' }, { key: 'water' }] }] },
    })
  })

  it('keeps the attribution of a course that came inside a program', async () => {
    const { creator, install, exportFile, send } = await setup()
    const metadata = { packageId: 'baking', release: '1.0.0', credit: 'Ana', license: 'CC-BY-4.0' }
    const file = { ...programFile('A1', 'A2'), metadata }
    const { programId, courseIds } = (await install(creator, file)).body
    const own = (await install(creator, { ...courseFile('Own'), metadata: undefined })).body
    await send(creator, 'PUT', `/programs/${programId}/courses`, {
      courseIds: [courseIds[0], own.courseId],
    })
    const exported = async (id: string) =>
      JSON.parse((await exportFile(creator, `/courses/${id}`)).text).metadata
    expect((await exported(own.courseId)).credit).toBeUndefined()
    // The courses outlive their program, and so does their attribution.
    expect((await send(creator, 'DELETE', `/programs/${programId}`)).status).toBeLessThan(300)
    // The ID and the release name the whole program, not one of its courses.
    for (const id of courseIds) {
      const result = await exported(id)
      expect(result).toMatchObject({ credit: 'Ana', license: 'CC-BY-4.0' })
      expect(result.packageId).not.toBe('baking')
      expect(result.release).toBeUndefined()
    }
  })

  it('is only for its owner and admins', async () => {
    const { admin, creator, other, learner, send, exportFile, install } = await setup(
      'other',
      'learner',
    )
    const { courseId } = (await install(creator, courseFile())).body
    const { body: invite } = await send<{ token: string }>(creator, 'POST', '/invites', {
      courseId,
      courseRole: 'editor',
    })
    expect((await send(other, 'POST', `/invites/${invite.token}/accept`, {})).status).toBeLessThan(
      300,
    )
    const path = `/courses/${courseId}`
    expect((await exportFile(other, path)).status).toBe(403)
    expect((await exportFile(learner, path)).status).toBe(403)
    expect((await exportFile(admin, path)).status).toBe(200)
    expect((await exportFile(admin, '/courses/missing')).status).toBe(404)
    expect(
      (await exportFile(creator, path, { metadata: { homepage: 'http://x.com' } })).status,
    ).toBe(400)
  })

  it('says why a course cannot be exported', async () => {
    const { creator, install, exportFile, exec } = await setup()
    const { courseId } = (await install(creator, courseFile())).body
    await exec("INSERT INTO quizzes SELECT 'extra', lesson_id, title, created_at FROM quizzes")
    const { status, text } = await exportFile(creator, `/courses/${courseId}`)
    expect(status).toBe(422)
    expect(text).toContain('course.modules.0.lessons.0.quiz (multiple_quizzes)')
  })

  it('rejects a course that is too large to be installed again', async () => {
    const { creator, install, exportFile, exec } = await setup()
    const { courseId } = (await install(creator, courseFile())).body
    await exec(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${PACKAGE_LIMITS.rows}) ` +
        `INSERT INTO modules (id, course_id, title, position, created_at) ` +
        `SELECT 'extra-' || i, '${courseId}', 'Extra', i, 0 FROM n`,
    )
    const { status, text } = await exportFile(creator, `/courses/${courseId}`)
    expect(status).toBe(413)
    expect(JSON.parse(text).error).toMatchObject({
      code: 'COURSE_PACKAGE_TOO_LARGE',
      params: { kilobytes: 512, rows: 800 },
    })
  })
})

describe('POST /programs/{programId}/export', () => {
  it('downloads every course in order', async () => {
    const { creator, install, exportFile, send } = await setup()
    const { programId, courseIds } = (await install(creator, programFile('A1', 'A2'))).body
    await send(creator, 'PUT', `/programs/${programId}/courses`, {
      courseIds: courseIds.toReversed(),
    })
    const { status, headers, text } = await exportFile(creator, `/programs/${programId}`)
    expect(status).toBe(200)
    expect(headers.get('content-disposition')).toContain('baking.learnia.json')
    const result = parsePackage(text)
    expect(result).toMatchObject({
      ok: true,
      package: { program: { title: 'Baking', courses: [{ title: 'A2' }, { title: 'A1' }] } },
    })
  })

  it('needs the program and every course in it', async () => {
    const { admin, creator, other, install, exportFile, send } = await setup('other')
    const { programId, courseIds } = (await install(creator, programFile('A1'))).body
    const foreign = (await install(other, courseFile())).body.courseId
    const path = `/programs/${programId}`
    expect((await exportFile(other, path)).status).toBe(403)
    await send(admin, 'PUT', `${path}/courses`, { courseIds: [...courseIds, foreign] })
    const denied = await exportFile(creator, path)
    expect(denied.status).toBe(403)
    expect(denied.text).not.toContain('Flour')
    expect((await exportFile(admin, path)).status).toBe(200)
    expect((await exportFile(admin, '/programs/missing')).status).toBe(404)
  })

  it('tells beforehand who can export and which drafts stay out', async () => {
    const { admin, creator, other, learner, install, get, send, exec } = await setup(
      'other',
      'learner',
    )
    const { programId, courseIds } = (await install(creator, programFile('A1', 'A2'))).body
    const path = `/programs/${programId}`
    const state = async (user: typeof admin) => {
      const { body } = await get<{ canExport: boolean; drafts: number }>(user, path)
      return [body.canExport, body.drafts]
    }
    expect(await state(creator)).toEqual([true, 0])
    // Every lesson of the program gets a draft; the ones still being written do not count.
    await exec(
      `INSERT INTO lesson_drafts (lesson_id, run_id, status, updated_at) SELECT id, 'r', CASE title WHEN 'Flour' THEN 'ready' ELSE 'writing' END, 0 FROM lessons`,
    )
    expect(await state(creator)).toEqual([true, 2])

    await exec(
      `INSERT INTO program_members (program_id, user_id, joined_at) VALUES ('${programId}', '${learner.id}', 0)`,
    )
    expect(await state(learner)).toEqual([false, 0])

    const foreign = (await install(other, courseFile())).body.courseId
    await send(admin, 'PUT', `${path}/courses`, { courseIds: [...courseIds, foreign] })
    expect(await state(creator)).toEqual([false, 0])
    expect(await state(admin)).toEqual([true, 2])
  })
})
