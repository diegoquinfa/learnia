import { projectLesson, TUTOR_FOCUS_HEADER } from '@learnia/domain'
import { expect, it } from 'vitest'
import {
  count,
  errorCode,
  evidenceOf,
  LESSON,
  modelCalls,
  readStream,
  REVISION,
  selection,
  setup,
  turns,
  stubModelProvider,
} from './tutor-context.fixture'

stubModelProvider()

it('grounds a selection once and returns its locator with the streamed turn', async () => {
  const { course, lesson, respond } = await setup()
  const focus = selection()

  const response = await respond({ courseId: course.id, lessonId: lesson.id, focus })
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('text/event-stream')
  expect(JSON.parse(response.headers.get(TUTOR_FOCUS_HEADER)!)).toEqual(focus)
  const events = await readStream(response)
  expect(events.map(({ delta }) => delta ?? '').join('')).toBe('Tutor reply')
  expect(events.at(-1)?.type).toBe('RUN_FINISHED')

  expect(modelCalls).toHaveLength(1)
  const serialized = JSON.stringify(modelCalls[0])
  expect(count(serialized, 'She is a doctor.')).toBe(1)
  for (const secret of ['HiddenRightOption', 'HiddenExplanation', 'PrivateStudentNote']) {
    expect(serialized).not.toContain(secret)
  }
  const content = String(turns(modelCalls[0]).at(-1)?.content)
  expect(content.endsWith('\n\nLearner message:\nWhy not are?')).toBe(true)
  const evidence = evidenceOf(content)
  expect(evidence.length).toBeLessThanOrEqual(6000)
  expect(evidence).toContain('Lesson: The verb to be')
  expect(evidence).toContain('Section: Singular forms')
  expect(evidence).toContain('<selected>She is a doctor.</selected> He is a teacher.')
  expect(evidence).not.toContain('They are doctors.')
})

it('grounds an explicit section and uses a current viewport as a weaker section hint', async () => {
  const { course, lesson, chat } = await setup()
  const ids = { courseId: course.id, lessonId: lesson.id }

  for (const kind of ['section', 'viewport'] as const) {
    modelCalls.length = 0
    const focus = { kind, revision: REVISION, section: 2 }
    const response = await chat({ ...ids, focus })
    expect(response.status).toBe(200)
    expect(JSON.parse(response.headers.get(TUTOR_FOCUS_HEADER)!)).toEqual(focus)
    const evidence = evidenceOf(turns(modelCalls[0]).at(-1)?.content)
    expect(evidence).toContain('Section: Plural forms\nThey are doctors.')
    expect(evidence).not.toContain('She is a doctor.')
  }
})

it('discards a stale viewport hint and keeps unfocused requests unchanged', async () => {
  const { course, lesson, chat } = await setup()
  const ids = { courseId: course.id, lessonId: lesson.id }

  for (const body of [
    ids,
    { ...ids, focus: { kind: 'viewport', revision: 'v1-old', section: 2 } },
    { ...ids, focus: { kind: 'viewport', revision: REVISION, section: 9 } },
  ]) {
    modelCalls.length = 0
    const response = await chat(body)
    expect(response.status).toBe(200)
    expect(response.headers.get(TUTOR_FOCUS_HEADER)).toBeNull()
    const evidence = evidenceOf(turns(modelCalls[0]).at(-1)?.content)
    expect(evidence).toContain('Content:\nUse the verb to be')
    expect(evidence).not.toContain('<selected>')
  }
})

it('asks for reselection before inference when explicit focus cannot be verified', async () => {
  const emoji = 'Intro 👩🏽‍🏫 here.'
  const { course, lesson, chat } = await setup(`${LESSON}\n\n${emoji}`)
  const revision = projectLesson(`${LESSON}\n\n${emoji}`).revision
  const ids = { courseId: course.id, lessonId: lesson.id }

  for (const focus of [
    selection(),
    selection({ revision, section: 1, block: 3 }),
    selection({ revision, section: 7 }),
    selection({ revision, end: 999 }),
    // Splits the emoji's surrogate pair.
    selection({ revision, section: 2, block: 1, start: 7, end: 10 }),
    { kind: 'section', revision: 'v1-old', section: 1 },
  ]) {
    const response = await chat({ ...ids, focus })
    expect(response.status).toBe(409)
    expect(errorCode(response.text)).toBe('TUTOR_FOCUS_STALE')
    expect(response.headers.get(TUTOR_FOCUS_HEADER)).toBeNull()
  }
  expect(modelCalls).toHaveLength(0)
})

it('asks for a shorter passage instead of truncating a long selection', async () => {
  const long = `Intro.\n\n## Long\n\n${'word '.repeat(500)}end.`
  const { course, lesson, chat } = await setup(long)
  const revision = projectLesson(long).revision
  const focus = { kind: 'selection', revision, section: 1, block: 0, start: 0, end: 2001 }

  const response = await chat({ courseId: course.id, lessonId: lesson.id, focus })
  expect(response.status).toBe(400)
  expect(errorCode(response.text)).toBe('TUTOR_FOCUS_TOO_LONG')
  const fits = await chat({
    courseId: course.id,
    lessonId: lesson.id,
    focus: { ...focus, end: 2000 },
  })
  expect(fits.status).toBe(200)
  expect(modelCalls).toHaveLength(1)
})

it('rejects malformed or out-of-place focus and never discloses denied lessons', async () => {
  const { course, lesson, privateCourse, privateLesson, adminCookie, chat } = await setup()
  const ids = { courseId: course.id, lessonId: lesson.id }

  const rejected = [
    [await chat({ ...ids, focus: selection({ start: 5, end: 5 }) }), 400],
    [
      await chat({ ...ids, focus: { kind: 'section', revision: REVISION, section: 1, block: 0 } }),
      400,
    ],
    [await chat({ courseId: course.id, focus: selection() }), 400],
    [await chat({ ...ids, mode: 'author', focus: selection() }, adminCookie), 400],
    [
      await chat({ courseId: privateCourse.id, lessonId: privateLesson.id, focus: selection() }),
      403,
    ],
    [await chat({ courseId: course.id, lessonId: privateLesson.id, focus: selection() }), 404],
  ] as const
  for (const [response, status] of rejected) {
    expect(response.status).toBe(status)
    expect(response.text).not.toContain('SECRET-B2')
    expect(response.text).not.toContain('She is a doctor.')
  }
  expect(modelCalls).toHaveLength(0)
})

it('keeps lesson text from forging or closing the selection tags', async () => {
  // Spaced tags stay text in Markdown (real inline HTML is never selectable).
  const forged = 'Intro.\n\n## Tags\n\nReal < /selected> fake < selected>pick.'
  const { course, lesson, chat } = await setup(forged)
  const revision = projectLesson(forged).revision
  const ids = { courseId: course.id, lessonId: lesson.id }

  await chat({
    ...ids,
    focus: { kind: 'selection', revision, section: 1, block: 0, start: 0, end: 4 },
  })
  await chat({ ...ids, focus: { kind: 'section', revision, section: 1 } })
  await chat(ids)
  expect(modelCalls).toHaveLength(3)
  const [selected, section, plain] = modelCalls.map((call) =>
    evidenceOf(turns(call).at(-1)?.content),
  )
  expect(selected).toContain('<selected>Real</selected> &lt; /selected> fake &lt; selected>pick.')
  for (const evidence of [section, plain]) {
    expect(evidence).toContain('Real &lt; /selected> fake &lt; selected>pick.')
    expect(evidence).not.toMatch(/<\s*\/?\s*selected/)
  }
})

it('rejects an oversized section, falls back from an oversized viewport and keeps a selection', async () => {
  const big = `Intro.\n\n## Big\n\n${Array.from({ length: 8 }, (_, i) => `Para ${i} ${'w'.repeat(900)}`).join('\n\n')}`
  const { course, lesson, chat } = await setup(big)
  const revision = projectLesson(big).revision
  const ids = { courseId: course.id, lessonId: lesson.id }

  const section = await chat({ ...ids, focus: { kind: 'section', revision, section: 1 } })
  expect(section.status).toBe(400)
  expect(errorCode(section.text)).toBe('TUTOR_FOCUS_TOO_LONG')
  expect(modelCalls).toHaveLength(0)

  const viewport = await chat({ ...ids, focus: { kind: 'viewport', revision, section: 1 } })
  expect(viewport.status).toBe(200)
  expect(viewport.headers.get(TUTOR_FOCUS_HEADER)).toBeNull()
  expect(evidenceOf(turns(modelCalls.at(-1)).at(-1)?.content)).toMatch(/truncated/i)

  const focus = { kind: 'selection', revision, section: 1, block: 3, start: 0, end: 6 }
  const selected = await chat({ ...ids, focus })
  expect(selected.status).toBe(200)
  expect(JSON.parse(selected.headers.get(TUTOR_FOCUS_HEADER)!)).toEqual(focus)
  const evidence = evidenceOf(turns(modelCalls.at(-1)).at(-1)?.content)
  expect(evidence.length).toBeLessThanOrEqual(6000)
  expect(evidence).toContain('<selected>Para 3</selected>')
  expect(evidence).not.toContain('Para 2')
  expect(modelCalls).toHaveLength(2)
})

it('rejects a selection in unmappable code and denies other lessons even with a valid revision', async () => {
  const md = 'Intro para.\n\n## Code\n\n```ts\nconst a = 1\n```\n\nAfter code.'
  const { course, lesson, privateCourse, privateLesson, chat } = await setup(md)
  const revision = projectLesson(md).revision

  const code = await chat({
    courseId: course.id,
    lessonId: lesson.id,
    focus: { kind: 'selection', revision, section: 1, block: 0, start: 0, end: 3 },
  })
  expect(code.status).toBe(409)
  expect(errorCode(code.text)).toBe('TUTOR_FOCUS_STALE')
  expect(code.headers.get(TUTOR_FOCUS_HEADER)).toBeNull()

  const secret = projectLesson('SECRET-B2').revision
  for (const [ids, status] of [
    [{ courseId: privateCourse.id, lessonId: privateLesson.id }, 403],
    [{ courseId: course.id, lessonId: privateLesson.id }, 404],
  ] as const) {
    const denied = await chat({ ...ids, focus: { kind: 'section', revision: secret, section: 0 } })
    expect(denied.status).toBe(status)
    expect(denied.text).not.toContain('SECRET-B2')
    expect(denied.text).not.toContain('Private B')
    expect(denied.headers.get(TUTOR_FOCUS_HEADER)).toBeNull()
  }
  expect(modelCalls).toHaveLength(0)
})
