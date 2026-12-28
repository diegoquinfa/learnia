import { PACKAGE_LIMITS } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import { courseFile, programFile, setup } from './course-package.fixture'

type Outline = {
  course: Record<string, unknown>
  brief: string
  myRole: string
  canInvite: boolean
  modules: Array<{
    id: string
    title: string
    lessons: Array<{ id: string; title: string; objective: string; quiz: unknown }>
  }>
}

const TABLES = ['programs', 'courses', 'course_members', 'modules', 'lessons', 'quizzes']

describe('POST /course-packages/preview', () => {
  it('summarizes a file and writes nothing', async () => {
    const { creator, preview, count } = await setup()
    expect(await preview(creator, programFile('A1', 'A2'))).toEqual({
      kind: 'program',
      title: 'Baking',
      metadata: {},
      counts: { courses: 2, modules: 2, lessons: 4, quizzes: 2, questions: 4 },
      emptyLessons: 2,
      hasAiNotes: true,
      contentDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
      previewDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
      duplicate: null,
    })
    expect(await Promise.all(TABLES.map(count))).toEqual([0, 0, 0, 0, 0, 0])
  })

  it('only accepts creators, before reading the file', async () => {
    const { learner, admin, post } = await setup('learner')
    const file = JSON.stringify(courseFile())
    expect((await post(null, '/course-packages/preview', '{')).status).toBe(401)
    expect((await post(learner, '/course-packages/preview', '{')).status).toBe(403)
    expect((await post(admin, '/course-packages/preview', file)).status).toBe(200)
  })

  it('explains what is wrong with a file, in the language of the user', async () => {
    const { creator, post } = await setup()
    const fail = async (body: string, headers = {}) => {
      const res = await post(creator, '/course-packages/preview', body, headers)
      const { error } = (await res.json()) as { error: { code: string; message: string } }
      return [res.status, error.code, error.message] as const
    }
    const send = (file: object) => fail(JSON.stringify(file), { 'Accept-Language': 'es' })

    expect(await fail('{}', { 'Content-Type': 'text/plain' })).toMatchObject({ 0: 415 })
    expect(await fail('{')).toMatchObject({ 0: 422, 1: 'COURSE_PACKAGE_UNREADABLE' })
    const [status, code, message] = await send({ ...courseFile(), schemaVersion: 2 })
    expect([status, code]).toEqual([422, 'COURSE_PACKAGE_UNSUPPORTED_VERSION'])
    expect(message).toMatch(/versión.*1/)
    const invalid = await send(courseFile('Bread', { 'ana@example.com': 1 }))
    expect(invalid.slice(0, 2)).toEqual([422, 'COURSE_PACKAGE_INVALID'])
    expect(invalid[2]).toContain('course (unrecognized_keys)')
    expect(invalid[2]).not.toContain('ana@example.com')
  })

  it('stops reading a file over the limit', async () => {
    const { creator, env } = await setup()
    const { api } = await import('../../../index')
    let sent = 0
    const body = new ReadableStream({
      pull(controller) {
        sent += 64 * 1024
        controller.enqueue(new Uint8Array(64 * 1024))
      },
    })
    const res = await api.request(
      '/api/course-packages/preview',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: creator.cookie },
        body,
        duplex: 'half',
      } as RequestInit,
      env,
    )
    expect(res.status).toBe(413)
    expect(await res.json()).toMatchObject({ error: { code: 'COURSE_PACKAGE_TOO_LARGE' } })
    expect(sent).toBeLessThan(PACKAGE_LIMITS.bytes + 5 * 64 * 1024)
  })
})

describe('POST /course-packages/install', () => {
  it('installs a course that belongs only to the importer', async () => {
    const { creator, other, install, get } = await setup('other')
    const { status, body } = await install(creator, courseFile())
    expect(status).toBe(201)
    expect(body).toEqual({ kind: 'course', courseId: expect.any(String) })

    const { body: outline } = await get<Outline>(creator, `/courses/${body.courseId}`)
    expect(outline).toMatchObject({
      course: {
        title: 'Bread',
        description: 'All about bread',
        coverColor: 'clay',
        programId: null,
      },
      brief: 'For beginners',
      myRole: 'owner',
      canInvite: true,
      modules: [
        {
          title: 'Dough',
          lessons: [
            { title: 'Flour', objective: 'Pick', quiz: { title: 'Check', questionCount: 2 } },
            { title: 'Water', objective: '', quiz: null },
          ],
        },
      ],
    })
    const lesson = `/courses/${body.courseId}/lessons/${outline.modules[0]!.lessons[0]!.id}`
    expect((await get(creator, lesson)).body).toMatchObject({
      contentMarkdown: '# Flour',
      quiz: {
        questions: [
          { prompt: 'p1', options: ['a', 'b'], correctIndex: 1, explanation: 'why' },
          { prompt: 'p2' },
        ],
      },
    })
    expect((await get(other, `/courses/${body.courseId}`)).status).toBe(403)
    const { body: list } = await get<{ courses: unknown[] }>(creator, '/courses')
    expect(list.courses).toMatchObject([{ myRole: 'owner', canInvite: true }])
  })

  it('installs a program without members, with its courses in order', async () => {
    const { creator, install, get } = await setup()
    const { status, body } = await install(creator, programFile('A1', 'A2'))
    expect(status).toBe(201)
    expect(body).toMatchObject({ kind: 'program', programId: expect.any(String) })
    const program = await get(creator, `/programs/${body.programId}`)
    expect(program.body).toMatchObject({
      title: 'Baking',
      canManage: true,
      courses: [
        { id: body.courseIds[0], title: 'A1', position: 0 },
        { id: body.courseIds[1], title: 'A2', position: 1 },
      ],
    })
    expect((await get(creator, `/programs/${body.programId}/members`)).body).toEqual({
      members: [],
    })
  })

  it('writes the largest package', async () => {
    const { creator, install, count } = await setup()
    const lessons = Array.from({ length: PACKAGE_LIMITS.rows - 2 }, (_, i) => ({ title: `L${i}` }))
    const file = courseFile('Big', { modules: [{ title: 'M', lessons }] })
    expect((await install(creator, file)).status).toBe(201)
    expect(await count('lessons')).toBe(PACKAGE_LIMITS.rows - 2)
  })

  it('leaves nothing behind when a write fails', async () => {
    const { creator, install, count, exec } = await setup()
    await exec(
      "CREATE TRIGGER broken BEFORE INSERT ON quiz_questions BEGIN SELECT RAISE(ABORT, 'broken'); END",
    )
    expect((await install(creator, programFile('A1'))).status).toBe(500)
    expect(await Promise.all([...TABLES, 'package_installations'].map(count))).toEqual([
      0, 0, 0, 0, 0, 0, 0,
    ])
  })

  it('answers a retry with the first install', async () => {
    const { creator, install, count } = await setup()
    for (const file of [courseFile(), programFile('A1', 'A2')]) {
      const installId = crypto.randomUUID()
      const first = await install(creator, file, { installId })
      const { status, body } = await install(creator, file, { installId })
      expect(status).toBe(200)
      expect(body).toEqual({ ...first.body, existing: true })
    }
    expect(await count('courses')).toBe(3)
  })

  it('answers a retry with the first install after the program changes', async () => {
    const { creator, install, send } = await setup()
    const file = programFile('A1', 'A2')
    const installId = crypto.randomUUID()
    const { body: first } = await install(creator, file, { installId })
    const other = (await install(creator, courseFile('Other'))).body.courseId
    const changed = await send(creator, 'PUT', `/programs/${first.programId}/courses`, {
      courseIds: [other, first.courseIds[1]],
    })
    expect(changed.status).toBe(200)
    const { status, body } = await install(creator, file, { installId })
    expect(status).toBe(200)
    expect(body).toEqual({ ...first, existing: true })
  })

  it('rejects a retry that asks for something else', async () => {
    const { creator, install, count } = await setup()
    const installId = crypto.randomUUID()
    await install(creator, courseFile(), { installId })
    const attempts = [
      await install(creator, courseFile('Cake'), { installId }),
      await install(creator, programFile('Bread'), { installId }),
      await install(creator, courseFile(), { installId, allowDuplicate: true }),
    ]
    for (const { status, body } of attempts) {
      expect([status, body.error.code]).toEqual([409, 'COURSE_PACKAGE_INSTALL_CONFLICT'])
      expect(body.error.params).toBeUndefined()
    }
    expect(await count('courses')).toBe(1)
  })

  it('does not reveal an install the user can no longer open', async () => {
    const { creator, install, preview, exec } = await setup()
    const installId = crypto.randomUUID()
    const { body } = await install(creator, courseFile(), { installId })
    await exec('DELETE FROM course_members')
    expect(await preview(creator, courseFile())).toMatchObject({ duplicate: null })
    const retry = await install(creator, courseFile(), { installId })
    expect(retry.status).toBe(409)
    expect(retry.body.error.code).toBe('COURSE_PACKAGE_INSTALL_CONFLICT')
    expect(JSON.stringify(retry.body)).not.toContain(body.courseId)
    // It cannot be opened, so it does not get in the way of a new install.
    expect((await install(creator, courseFile())).status).toBe(201)
  })

  it('asks before a duplicate even when the first copy lands during the install', async () => {
    const { env, creator, install, count } = await setup()
    const db = env.DB as unknown as { batch(statements: unknown[]): Promise<unknown> }
    const batch = db.batch.bind(db)
    let copied = false
    db.batch = async (statements) => {
      if (!copied) {
        copied = true
        const copy = await install(creator, courseFile(), { allowDuplicate: true })
        expect(copy.status).toBe(201)
      }
      return batch(statements)
    }
    const { status, body } = await install(creator, courseFile())
    expect([status, body.error?.code]).toEqual([409, 'COURSE_PACKAGE_DUPLICATE'])
    expect(await count('courses')).toBe(1)
  })

  it('installs one course when two identical requests race', async () => {
    const { creator, install, preview, count } = await setup()
    const digest = (await preview(creator, courseFile())).previewDigest
    const installId = crypto.randomUUID()
    const same = await Promise.all(
      [0, 1].map(() => install(creator, courseFile(), { installId, digest })),
    )
    expect(same.map(({ status }) => status).toSorted()).toEqual([200, 201])
    expect(same[0]!.body.courseId).toBe(same[1]!.body.courseId)

    const cake = courseFile('Cake')
    const cakeDigest = (await preview(creator, cake)).previewDigest
    const different = await Promise.all(
      [0, 1].map(() => install(creator, cake, { digest: cakeDigest })),
    )
    expect(different.map(({ status }) => status).toSorted()).toEqual([201, 409])
    expect(await count('courses')).toBe(2)
  })

  it('installs one file when a course and a program race with the same id', async () => {
    const { env, creator, install, preview, count } = await setup()
    const files = [courseFile('Unit'), programFile('Unit')]
    const digests = await Promise.all(files.map((file) => preview(creator, file)))
    // Both requests pass their checks before either one writes.
    const db = env.DB as unknown as { batch(statements: unknown[]): Promise<unknown> }
    const batch = db.batch.bind(db)
    const bothReady = Promise.withResolvers<void>()
    let ready = 0
    db.batch = async (statements) => {
      if (++ready === 2) bothReady.resolve()
      await bothReady.promise
      return batch(statements)
    }
    const installId = crypto.randomUUID()
    const results = await Promise.all(
      files.map((file, i) =>
        install(creator, file, { installId, digest: digests[i]!.previewDigest }),
      ),
    )
    expect(results.map(({ status }) => status).toSorted()).toEqual([201, 409])
    expect(results.find(({ status }) => status === 409)!.body.error.code).toBe(
      'COURSE_PACKAGE_INSTALL_CONFLICT',
    )
    expect(await count('courses')).toBe(1)
  })

  it('asks before installing the same content twice', async () => {
    const { creator, other, install, preview } = await setup('other')
    const { body } = await install(creator, courseFile())
    const duplicate = { kind: 'course', id: body.courseId }
    const recredited = { ...courseFile(), metadata: { credit: 'Someone else' } }
    expect(await preview(creator, recredited)).toMatchObject({ duplicate })
    const again = await install(creator, recredited)
    expect([again.status, again.body.error.code]).toEqual([409, 'COURSE_PACKAGE_DUPLICATE'])
    expect(again.body.error.params).toEqual(duplicate)
    expect((await install(creator, courseFile(), { allowDuplicate: true })).status).toBe(201)

    expect(await preview(other, courseFile())).toMatchObject({ duplicate: null })
    expect((await install(other, courseFile())).status).toBe(201)
  })

  it('refuses a file that is not the one previewed', async () => {
    const { creator, install, preview, post, count } = await setup()
    const digest = (await preview(creator, courseFile())).previewDigest
    const changed = await install(creator, courseFile('Cake'), { digest })
    expect([changed.status, changed.body.error.code]).toEqual([409, 'COURSE_PACKAGE_CHANGED'])
    const body = JSON.stringify(courseFile())
    expect((await post(creator, '/course-packages/install', body)).status).toBe(400)
    expect(await count('courses')).toBe(0)
  })

  it('only lets creators install', async () => {
    const { creator, learner, install, preview } = await setup('learner')
    const digest = (await preview(creator, courseFile())).previewDigest
    expect((await install(learner, courseFile(), { digest })).status).toBe(403)
  })
})

it('keeps the package keys out of the course responses', async () => {
  const { creator, install, get, send } = await setup()
  const { courseId } = (await install(creator, courseFile())).body
  const outline = await get<Outline>(creator, `/courses/${courseId}`)
  const [mod] = outline.body.modules
  const lesson = `/courses/${courseId}/lessons/${mod!.lessons[0]!.id}`
  const responses = [
    outline,
    await get(creator, '/courses'),
    await get(creator, lesson),
    await get(creator, '/learning/overview'),
    await send(creator, 'PATCH', `/courses/${courseId}`, { title: 'T' }),
    await send(creator, 'PATCH', `/courses/${courseId}/modules/${mod!.id}`, { title: 'T' }),
    await send(creator, 'PATCH', lesson, { title: 'T' }),
  ]
  expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 200, 200])
  expect(JSON.stringify(responses)).not.toMatch(/source_?key/i)
})

it('shows the credits of the file to editors and learners', async () => {
  const { creator, install, get, send } = await setup()
  type Credited = { attribution: unknown }
  const metadata = {
    credit: 'Ana',
    license: 'CC-BY-4.0',
    release: '1.0.0',
    homepage: 'https://example.org/bread',
  }
  const file = { ...programFile('A1'), metadata: { ...metadata, packageId: 'baking' } }
  const { programId, courseIds } = (await install(creator, file)).body
  const program = () => get<Credited>(creator, `/programs/${programId}`)
  const inside = () => get<Credited>(creator, `/courses/${courseIds[0]}`)
  expect((await program()).body.attribution).toEqual(metadata)
  // The release names the program, not the course.
  const { release: _, ...credits } = metadata
  expect((await inside()).body.attribution).toEqual(credits)

  await send(creator, 'DELETE', `/programs/${programId}`)
  expect((await inside()).body.attribution).toEqual(credits)

  const own = (await send<{ id: string }>(creator, 'POST', '/courses', { title: 'Mine' })).body
  expect((await get<Credited>(creator, `/courses/${own.id}`)).body.attribution).toBeNull()
})

it('shows the credits to a student of the course', async () => {
  const { creator, learner, install, get, exec } = await setup('learner')
  const { courseId } = (await install(creator, courseFile())).body
  await exec(
    `INSERT INTO course_members (course_id, user_id, role, can_invite, joined_at) VALUES ('${courseId}', '${learner.id}', 'student', 0, 0)`,
  )
  const { status, body } = await get<{ attribution: unknown }>(learner, `/courses/${courseId}`)
  expect(status).toBe(200)
  expect(body.attribution).toEqual({ credit: 'Ana', license: 'CC-BY-4.0' })
})
