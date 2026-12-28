import { describe, expect, it } from 'vitest'
import { MAX_PROGRAM_COURSES, PACKAGE_LIMITS, packageDigests, parsePackage } from './course-package'

const lesson = (over: object = {}) => ({ title: 'Flour', contentMarkdown: '# Flour', ...over })
const course = (over: object = {}) => ({
  title: 'Bread',
  modules: [{ title: 'Dough', lessons: [lesson()] }],
  ...over,
})
const coursePackage = (over: object = {}, envelope: object = {}) => ({
  format: 'learnia.course',
  schemaVersion: 1,
  course: course(over),
  ...envelope,
})
const programPackage = (courses: object[]) => ({
  format: 'learnia.program',
  schemaVersion: 1,
  program: { title: 'Baking', courses },
})
const withLessons = (...lessons: object[]) =>
  coursePackage({ modules: [{ title: 'Dough', lessons }] })

const parse = (value: unknown) => parsePackage(JSON.stringify(value))
const issues = (value: unknown) => {
  const result = parse(value)
  return result.ok || result.problem.reason !== 'invalid' ? result : result.problem.issues
}
const parsed = (value: unknown) => {
  const result = parse(value)
  if (!result.ok) throw new Error(JSON.stringify(result.problem))
  return result.package
}

describe('parsePackage', () => {
  it('reads a course and a program, and fills in the defaults', () => {
    expect(parsed(coursePackage())).toMatchObject({
      format: 'learnia.course',
      course: { title: 'Bread', description: '', coverColor: 'ink' },
    })
    expect(parsed(programPackage([course(), course()]))).toMatchObject({
      format: 'learnia.program',
      program: { title: 'Baking', description: '', courses: [{}, {}] },
    })
  })

  it('names what it cannot read', () => {
    expect(parsePackage('{')).toEqual({ ok: false, problem: { reason: 'invalid_json' } })
    for (const value of [null, [], 'x', { format: 'other', schemaVersion: 1 }]) {
      expect(parse(value)).toEqual({ ok: false, problem: { reason: 'unsupported_format' } })
    }
    expect(parse(coursePackage({}, { schemaVersion: 2 }))).toEqual({
      ok: false,
      problem: { reason: 'unsupported_version', supported: [1] },
    })
  })

  it('rejects unknown content fields without repeating the input', () => {
    const secret = 'someone@example.com'
    const quiz = {
      title: 'Q',
      questions: [{ prompt: 'p', options: ['a', 'b'], correctIndex: 0, [secret]: 1 }],
    }
    const result = issues(
      coursePackage({ [secret]: 1, modules: [{ title: 'm', lessons: [lesson({ quiz })] }] }),
    )
    expect(result).toEqual([
      { path: 'course.modules.0.lessons.0.quiz.questions.0', code: 'unrecognized_keys' },
      { path: 'course', code: 'unrecognized_keys' },
    ])
    expect(JSON.stringify(result)).not.toContain(secret)
  })

  it('rejects a `__proto__` field, which the schema does not see', () => {
    const text = JSON.stringify(coursePackage({ secret: 1 })).replace('secret', '__proto__')
    expect(parsePackage(text)).toEqual({
      ok: false,
      problem: { reason: 'invalid', issues: [{ path: 'course', code: 'unrecognized_keys' }] },
    })
  })

  it('reports a bounded number of issues', () => {
    const lessons = Array.from({ length: 100 }, () => ({ title: 1 }))
    expect(issues(withLessons(...lessons))).toHaveLength(20)
  })

  it('checks quiz answers and metadata', () => {
    const quiz = { title: 'Q', questions: [{ prompt: 'p', options: ['a', 'b'], correctIndex: 2 }] }
    expect(issues(withLessons(lesson({ quiz })))).toEqual([
      { path: 'course.modules.0.lessons.0.quiz.questions.0.correctIndex', code: 'custom' },
    ])
    const valid = { homepage: 'https://example.com/course' }
    expect(parse(coursePackage({}, { metadata: valid })).ok).toBe(true)
    for (const homepage of ['http://example.com', 'javascript:alert(1)', 'https://', 'x']) {
      expect(issues(coursePackage({}, { metadata: { homepage } }))).toContainEqual({
        path: 'metadata.homepage',
        code: 'invalid_format',
      })
    }
    expect(issues(coursePackage({}, { metadata: { credit: 'x'.repeat(201) } }))).toMatchObject([
      { path: 'metadata.credit' },
    ])
  })

  it('requires keys to be opaque and unique in their scope', () => {
    expect(issues(withLessons(lesson({ key: 'not valid' })))).toMatchObject([
      { path: 'course.modules.0.lessons.0.key' },
    ])
    const modules = [
      { key: 'a', title: 'm', lessons: [lesson({ key: 'a' })] },
      { key: 'b', title: 'm', lessons: [lesson({ key: 'a' })] },
    ]
    expect(issues(coursePackage({ modules }))).toEqual([
      { path: 'course.modules.1.lessons.0.key', code: 'duplicate_key' },
    ])
    expect(
      issues(coursePackage({ modules: [modules[0], { ...modules[0], lessons: [] }] })),
    ).toEqual([{ path: 'course.modules.1.key', code: 'duplicate_key' }])
    const keyed = course({ key: 'c', modules: [modules[0]] })
    expect(issues(programPackage([keyed, keyed]))).toEqual([
      { path: 'program.courses.1.key', code: 'duplicate_key' },
    ])
    expect(parse(programPackage([keyed, { ...keyed, key: 'd' }])).ok).toBe(true)
  })

  it('accepts as many courses as a program can hold', () => {
    const courses = Array.from({ length: MAX_PROGRAM_COURSES + 1 }, () => course({ modules: [] }))
    expect(parse(programPackage(courses.slice(1))).ok).toBe(true)
    expect(issues(programPackage(courses))).toEqual([{ path: 'program.courses', code: 'too_big' }])
  })

  it('rejects content over the limits', () => {
    const tooLarge = (limit: string) => ({ ok: false, problem: { reason: 'too_large', limit } })
    // Two bytes per character: the limit counts UTF-8, not string length.
    const contentMarkdown = 'é'.repeat(PACKAGE_LIMITS.bytes / 2)
    expect(parse(withLessons(lesson({ contentMarkdown })))).toEqual(tooLarge('bytes'))
    const lessons = Array.from({ length: PACKAGE_LIMITS.rows - 2 }, () => ({ title: 'l' }))
    expect(parse(withLessons(...lessons)).ok).toBe(true)
    expect(parse(withLessons(...lessons, lesson()))).toEqual(tooLarge('rows'))
    const options = Array.from({ length: PACKAGE_LIMITS.rows * 20 }, () => 1)
    expect(parse(withLessons({ title: 'l', quiz: { options } }))).toEqual(tooLarge('rows'))
  })
})

describe('unsafe lesson content', () => {
  const codes = (contentMarkdown: string) => {
    const result = issues(withLessons(lesson({ contentMarkdown })))
    return Array.isArray(result) ? result : []
  }

  it.each([
    '[x](javascript:alert(1))',
    '[x](JaVaScRiPt:alert(1))',
    '[x](javascript&#58;alert(1))',
    '[x](javascript&colon;alert(1))',
    '[x](javascript\\:alert(1))',
    '[x](<java\tscript:alert(1)>)',
    '[x][y]\n\n[y]: vbscript:x',
    `[x](${' '.repeat(50)}javascript:alert(1))`,
    '<javascript:alert(1)>',
    '![x](data:image/svg+xml;base64,AAAA)',
  ])('rejects the URL in %s', (markdown) => {
    expect(codes(markdown)).toEqual([
      { path: 'course.modules.0.lessons.0.contentMarkdown', code: 'unsafe_url' },
    ])
  })

  it.each([
    'Hi <script>alert(1)</script>',
    '<IFRAME src="https://example.com"></IFRAME>',
    '<img src="x" onerror="alert(1)">',
  ])('rejects the HTML in %s', (markdown) => {
    expect(codes(markdown)).toEqual([
      { path: 'course.modules.0.lessons.0.contentMarkdown', code: 'unsafe_html' },
    ])
  })

  it('finds content after a code sample', () => {
    const markdown = '```html\n<script>\n```\n\n[x](javascript:alert(1))'
    expect(codes(markdown)).toMatchObject([{ code: 'unsafe_url' }])
  })

  it.each(['<', '<a ', ' on', '<a on', '`', '`` ` ', '](', '> ', '[', 'j ', '```\n', '~~~`\n'])(
    'stays fast on a lesson that repeats %j',
    (piece) => {
      const markdown = `<script>${piece.repeat(200_000 / piece.length)}`
      const start = performance.now()
      parse(withLessons(lesson({ contentMarkdown: markdown })))
      expect(performance.now() - start).toBeLessThan(500)
    },
  )

  it.each(['~'.repeat(200_000) + '\r', '~'.repeat(200_000) + '\u2028', `](${' '.repeat(200_000)}`])(
    'stays fast on one long run',
    (run) => {
      const start = performance.now()
      parse(withLessons(lesson({ contentMarkdown: `${run}\n<script>` })))
      expect(performance.now() - start).toBeLessThan(500)
    },
  )

  it.each([
    'Use `<script>` and `javascript:` with care',
    '```html\n<script>\n  button.onclick = run\n</script>\n<a onclick="run()">\n```',
    'The data: it is [here](https://example.com/data:1), [there](#data) and [above](/x)',
    '![Oven](https://example.com/oven.png)',
    '- Item\n\n  ~~~~\n  <script>\n  ~~~\n  <iframe>\n  ~~~~',
    '```html\r\n<script>\r\n```\r\nText',
    'A span with ``a ` and <script>`` inside',
    'Set `x` on = 1, and a < b',
  ])('accepts %s', (markdown) => {
    expect(parse(withLessons(lesson({ contentMarkdown: markdown }))).ok).toBe(true)
  })
})

describe('packageDigests', () => {
  const digests = (value: unknown) => packageDigests(parsed(value))

  it('does not depend on field order or on written defaults', async () => {
    const one = await digests(coursePackage({ description: '', coverColor: 'ink' }))
    const { title, modules } = course()
    expect(
      await digests({ course: { modules, title }, schemaVersion: 1, format: 'learnia.course' }),
    ).toEqual(one)
    expect(one.contentDigest).toMatch(/^[0-9a-f]{64}$/)
  })

  it('ignores keys and metadata in the content digest only', async () => {
    const plain = await digests(withLessons(lesson()))
    const keyed = await digests(withLessons(lesson({ key: 'a' })))
    const credited = await digests({ ...withLessons(lesson()), metadata: { credit: 'Ana' } })
    expect(keyed.contentDigest).toBe(plain.contentDigest)
    expect(credited.contentDigest).toBe(plain.contentDigest)
    expect(new Set([plain, keyed, credited].map((d) => d.previewDigest)).size).toBe(3)
  })

  it('changes with the content, its order and the AI notes', async () => {
    const a = lesson({ title: 'A' })
    const b = lesson({ title: 'B' })
    const variants = await Promise.all(
      [
        withLessons(a, b),
        withLessons(b, a),
        withLessons(a, lesson({ title: 'B', contentMarkdown: '# Flour ' })),
        withLessons(a, { ...b, objective: 'Pick' }),
        { ...withLessons(a, b), course: { ...withLessons(a, b).course, brief: 'Home' } },
      ].map(digests),
    )
    expect(new Set(variants.map((d) => d.contentDigest)).size).toBe(variants.length)
  })

  it('ignores the export date', async () => {
    const dated = { ...coursePackage(), metadata: { exportedAt: '2026-12-27T00:00:00Z' } }
    const undated = { ...coursePackage(), metadata: {} }
    expect(await digests(dated)).toEqual(await digests(undated))
  })
})
