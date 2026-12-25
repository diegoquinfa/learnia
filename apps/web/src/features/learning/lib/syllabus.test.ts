import { describe, expect, it } from 'vitest'
import type { OutlineModule, Step } from './outline'
import { syllabusModules } from './syllabus'

const modules: OutlineModule[] = [
  {
    id: 'm1',
    title: 'One',
    lessons: [
      { id: 'a', title: 'A', quiz: { title: 'Quiz A', questionCount: 3 } },
      { id: 'b', title: 'B', quiz: null },
    ],
  },
  {
    id: 'm2',
    title: 'Two',
    lessons: [{ id: 'c', title: 'C', quiz: { title: 'Quiz C', questionCount: 3 } }],
  },
]

const progress = (over: Partial<Parameters<typeof syllabusModules>[1]> = {}) => ({
  completedLessonIds: ['a'],
  attemptedQuizLessonIds: ['c'],
  quizScores: [{ lessonId: 'c', score: 2, maxScore: 3 }],
  next: { kind: 'lesson', lessonId: 'b', title: 'B' } as Step,
  ...over,
})

describe('syllabus modules', () => {
  it('counts completed lessons per module, quizzes excluded', () => {
    const [one, two] = syllabusModules(modules, progress())
    expect([one.done, one.total]).toEqual([1, 2])
    // The attempted quiz in module two does not count as a done lesson.
    expect([two.done, two.total]).toEqual([0, 1])
  })

  it('numbers lessons inside their module and leaves quizzes unnumbered', () => {
    const [one, two] = syllabusModules(modules, progress())
    expect(one.steps.map((step) => step.number)).toEqual(['1.1', null, '1.2'])
    expect(two.steps.map((step) => step.number)).toEqual(['2.1', null])
  })

  it('marks lesson steps done when completed and quiz steps done when attempted', () => {
    const [one, two] = syllabusModules(modules, progress())
    expect(one.steps.map((step) => step.done)).toEqual([true, false, false])
    expect(two.steps.map((step) => step.done)).toEqual([false, true])
  })

  it('gives quizzes their latest score and lessons none', () => {
    const [one, two] = syllabusModules(modules, progress())
    expect(one.steps.map((step) => step.score)).toEqual([null, null, null])
    expect(two.steps.map((step) => step.score)).toEqual([
      null,
      { lessonId: 'c', score: 2, maxScore: 3 },
    ])
  })

  it('tells how many questions each quiz has', () => {
    const [one] = syllabusModules(modules, progress())
    expect(one.steps.map((step) => step.questionCount)).toEqual([null, 3, null])
  })

  it('marks only the next step as current', () => {
    const [one, two] = syllabusModules(
      modules,
      progress({ next: { kind: 'quiz', lessonId: 'a', title: 'Quiz A' } }),
    )
    expect(one.steps.map((step) => step.current)).toEqual([false, true, false])
    expect(two.steps.every((step) => !step.current)).toBe(true)
    const none = syllabusModules(modules, progress({ next: null }))
    expect(none.every((module) => module.steps.every((step) => !step.current))).toBe(true)
  })
})
