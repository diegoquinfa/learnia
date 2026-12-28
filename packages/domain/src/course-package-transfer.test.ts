import { describe, expect, it } from 'vitest'
import { PACKAGE_LIMITS, packageDigests, parsePackage } from './course-package'
import { exportPackage, type SourceCourse } from './course-package-export'
import { planInstall } from './course-package-install'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const quiz = {
  title: 'Check',
  questions: [
    { prompt: 'p1', options: ['a', 'b'], correctIndex: 1, explanation: 'why' },
    { prompt: 'p2', options: ['c', 'd'], correctIndex: 0, explanation: '' },
  ],
}

const source = (n = 1): SourceCourse => ({
  id: id(n),
  sourceKey: null,
  title: 'Bread',
  description: 'All about bread',
  coverColor: 'clay',
  brief: 'For beginners',
  modules: [
    {
      id: id(n + 1),
      sourceKey: 'kept-module',
      title: 'Dough',
      lessons: [
        {
          id: id(n + 2),
          sourceKey: null,
          title: 'Flour',
          objective: 'Pick a flour',
          contentMarkdown: '# Flour',
          quizzes: [quiz],
        },
        {
          id: id(n + 3),
          sourceKey: null,
          title: 'Water',
          objective: '',
          contentMarkdown: '',
          quizzes: [],
        },
      ],
    },
  ],
})

const exported = async (...args: Parameters<typeof exportPackage>) => {
  const result = await exportPackage(...args)
  if (!result.ok) throw new Error(JSON.stringify(result.problem))
  return result
}

describe('exportPackage', () => {
  it('writes a file the importer reads, without local ids', async () => {
    const { text, package: pkg } = await exported({ course: source() })
    expect(parsePackage(text)).toEqual({ ok: true, package: pkg })
    expect(text).not.toContain('00000000-0000')
    if (pkg.format !== 'learnia.course') throw new Error('Expected a course')
    const [mod] = pkg.course.modules
    expect(mod?.key).toBe('kept-module')
    expect(mod?.lessons.map((lesson) => lesson.title)).toEqual(['Flour', 'Water'])
    expect(mod?.lessons[0]?.key).toMatch(/^[0-9a-f]{64}$/)
    expect(mod?.lessons[0]?.quiz).toEqual(quiz)
    expect(mod?.lessons[1]).not.toHaveProperty('quiz')
    expect((await exported({ course: source() })).text).toBe(text)
  })

  it('includes the AI notes only when asked', async () => {
    const without = (await exported({ course: source() })).text
    expect(without).not.toContain('For beginners')
    expect(without).not.toContain('Pick a flour')
    const notes = (await exported({ course: source() }, { includeAiNotes: true })).text
    expect(notes).toContain('For beginners')
    expect(notes).toContain('Pick a flour')
  })

  it('separates the keys of different kinds that share an id', async () => {
    const course = source()
    course.modules[0]!.sourceKey = null
    course.modules[0]!.id = course.id
    course.modules[0]!.lessons[0]!.id = course.id
    const { package: pkg } = await exported({
      program: { id: course.id, title: 'P', description: '', courses: [course] },
    })
    if (pkg.format !== 'learnia.program') throw new Error('Expected a program')
    const [first] = pkg.program.courses
    const [mod] = first!.modules
    const keys = [pkg.metadata?.packageId, first!.key, mod!.key, mod!.lessons[0]!.key]
    expect(new Set(keys).size).toBe(4)
  })

  it('keeps the package lineage and the given metadata', async () => {
    const own = (await exported({ course: source() }, { metadata: { credit: 'Ana' } })).package
    expect(own.metadata).toEqual({
      credit: 'Ana',
      packageId: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    const metadata = { packageId: 'original' }
    expect((await exported({ course: source() }, { metadata })).package.metadata).toEqual(metadata)
  })

  it('leaves unknown metadata out of the file', async () => {
    const metadata = { credit: 'Ana', privateNote: 'secret' }
    expect((await exported({ course: source() }, { metadata })).text).not.toContain('secret')
  })

  it('exports a program that holds a course and its installed copy', async () => {
    const program = { id: id(99), title: 'P', description: '', courses: [source(1)] }
    const keys = async (courses: SourceCourse[]) => {
      const { package: pkg } = await exported({ program: { ...program, courses } })
      if (pkg.format !== 'learnia.program') throw new Error('Expected a program')
      return pkg.program.courses.map((course) => course.key)
    }
    const [original] = await keys([source(1)])
    const copy = { ...source(11), sourceKey: original! }
    const both = await keys([source(1), copy])
    expect(both[1]).toBe(original)
    expect(new Set(both).size).toBe(2)
  })

  it('exports a program that holds two copies of one installed course', async () => {
    const copies = [source(1), source(11)].map((course) => ({ ...course, sourceKey: 'same' }))
    const { package: pkg } = await exported({
      program: { id: id(99), title: 'P', description: '', courses: copies },
    })
    if (pkg.format !== 'learnia.program') throw new Error('Expected a program')
    expect(pkg.program.courses[0]!.key).toBe('same')
    expect(pkg.program.courses[1]!.key).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses what the importer would refuse', async () => {
    const twoQuizzes = source()
    twoQuizzes.modules[0]!.lessons[0]!.quizzes = [quiz, quiz]
    expect(await exportPackage({ course: twoQuizzes })).toEqual({
      ok: false,
      problem: {
        reason: 'invalid',
        issues: [{ path: 'course.modules.0.lessons.0.quiz', code: 'multiple_quizzes' }],
      },
    })
    const huge = source()
    huge.modules[0]!.lessons[0]!.contentMarkdown = 'x'.repeat(PACKAGE_LIMITS.bytes)
    expect(await exportPackage({ course: huge })).toEqual({
      ok: false,
      problem: { reason: 'too_large', limit: 'bytes' },
    })
  })
})

describe('planInstall', () => {
  const now = new Date(0)

  it('plans a standalone course owned by the importer', async () => {
    const { package: pkg } = await exported({ course: source() }, { includeAiNotes: true })
    const plan = planInstall(pkg, { userId: 'u1', now })
    const [course] = plan.courses
    const [mod] = plan.modules
    const [flour, water] = plan.lessons
    expect(plan.program).toBeNull()
    expect(course).toMatchObject({
      title: 'Bread',
      description: 'All about bread',
      coverColor: 'clay',
      programId: null,
      position: 0,
      createdByUserId: 'u1',
    })
    expect(plan.members).toEqual([
      { courseId: course!.id, userId: 'u1', role: 'owner', canInvite: false, joinedAt: now },
    ])
    expect(plan.briefs).toEqual([{ courseId: course!.id, brief: 'For beginners', updatedAt: now }])
    expect(mod).toMatchObject({ courseId: course!.id, sourceKey: 'kept-module', position: 0 })
    expect(flour).toMatchObject({ moduleId: mod!.id, objective: 'Pick a flour', position: 0 })
    expect(water).toMatchObject({ moduleId: mod!.id, title: 'Water', objective: '', position: 1 })
    expect(plan.quizzes).toMatchObject([{ lessonId: flour!.id, title: 'Check' }])
    expect(plan.questions).toMatchObject([
      { quizId: plan.quizzes[0]!.id, optionsJson: '["a","b"]', correctIndex: 1, position: 0 },
      { quizId: plan.quizzes[0]!.id, prompt: 'p2', position: 1 },
    ])
  })

  it('plans a program with its courses in order and new ids every time', async () => {
    const program = { id: id(99), title: 'P', description: 'd', courses: [source(1), source(11)] }
    const { package: pkg } = await exported({ program })
    const plan = planInstall(pkg, { userId: 'u1', now })
    expect(plan.program).toMatchObject({ title: 'P', description: 'd', createdByUserId: 'u1' })
    expect(plan.courses.map(({ programId, position }) => [programId, position])).toEqual([
      [plan.program!.id, 0],
      [plan.program!.id, 1],
    ])
    expect(plan.members.map((member) => member.role)).toEqual(['owner', 'owner'])
    expect(plan.briefs).toEqual([])
    const ids = [plan, planInstall(pkg, { userId: 'u1', now })].flatMap((p) => [
      p.program!.id,
      ...[p.courses, p.modules, p.lessons, p.quizzes, p.questions].flat().map((row) => row.id),
    ])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('installs what a new export describes with the same content', async () => {
    const { package: pkg } = await exported({ course: source() })
    const plan = planInstall(pkg, { userId: 'u1', now })
    const again = await exported({
      course: {
        ...plan.courses[0]!,
        modules: plan.modules.map((mod) => ({
          ...mod,
          lessons: plan.lessons.map((lesson) => ({
            ...lesson,
            quizzes: plan.quizzes
              .filter((row) => row.lessonId === lesson.id)
              .map((row) => ({
                title: row.title,
                questions: plan.questions.map(({ optionsJson, ...question }) => ({
                  ...question,
                  options: JSON.parse(optionsJson),
                })),
              })),
          })),
        })),
      },
    })
    expect((await packageDigests(again.package)).contentDigest).toBe(
      (await packageDigests(pkg)).contentDigest,
    )
  })
})
