import { describe, expect, it } from 'vitest'
import {
  adjacentSteps,
  courseSteps,
  lessonPosition,
  readingContext,
  type OutlineModule,
} from './outline'

const modules: OutlineModule[] = [
  {
    id: 'm1',
    title: 'One',
    lessons: [
      { id: 'a', title: 'A', quiz: { title: 'Quiz A', questionCount: 3 } },
      { id: 'b', title: 'B', quiz: null },
    ],
  },
  { id: 'empty', title: 'Empty', lessons: [] },
  { id: 'm2', title: 'Two', lessons: [{ id: 'c', title: 'C', quiz: null }] },
]

function titles(kind: 'lesson' | 'quiz', lessonId: string) {
  const { previous, next } = adjacentSteps(modules, { kind, lessonId })
  return [previous?.title, next?.title]
}

describe('course outline order', () => {
  it('puts each quiz right after its lesson', () => {
    expect(courseSteps(modules).map((step) => step.title)).toEqual(['A', 'Quiz A', 'B', 'C'])
  })

  it('reports a lesson position across modules, counting lessons only', () => {
    expect(lessonPosition(modules, 'a')).toEqual({ moduleTitle: 'One', number: 1, total: 3 })
    expect(lessonPosition(modules, 'b')).toEqual({ moduleTitle: 'One', number: 2, total: 3 })
    expect(lessonPosition(modules, 'c')).toEqual({ moduleTitle: 'Two', number: 3, total: 3 })
    expect(lessonPosition(modules, 'gone')).toBeNull()
  })

  it('builds the reading breadcrumb context for a lesson', () => {
    const context = readingContext(modules, { kind: 'lesson', lessonId: 'b' })
    expect(context.position).toEqual({ moduleTitle: 'One', number: 2, total: 3 })
    expect(context.module?.id).toBe('m1')
    expect(context.steps.map((step) => step.title)).toEqual(['A', 'Quiz A', 'B'])
    expect(context.modules.map((m) => [m.title, m.firstStep?.title ?? null, m.isCurrent])).toEqual([
      ['One', 'A', true],
      ['Empty', null, false],
      ['Two', 'C', false],
    ])
  })

  it('builds the reading breadcrumb context for a quiz in another module', () => {
    const context = readingContext(modules, { kind: 'quiz', lessonId: 'a' })
    expect(context.module?.id).toBe('m1')
    expect(context.steps.map((step) => `${step.kind}:${step.title}`)).toEqual([
      'lesson:A',
      'quiz:Quiz A',
      'lesson:B',
    ])
    expect(readingContext(modules, { kind: 'lesson', lessonId: 'gone' })).toEqual({
      module: null,
      steps: [],
      position: null,
      modules: [
        {
          id: 'm1',
          title: 'One',
          firstStep: { kind: 'lesson', lessonId: 'a', title: 'A' },
          isCurrent: false,
        },
        { id: 'empty', title: 'Empty', firstStep: null, isCurrent: false },
        {
          id: 'm2',
          title: 'Two',
          firstStep: { kind: 'lesson', lessonId: 'c', title: 'C' },
          isCurrent: false,
        },
      ],
    })
  })

  it('moves between lessons, quizzes and modules', () => {
    expect(titles('lesson', 'a')).toEqual([undefined, 'Quiz A'])
    expect(titles('quiz', 'a')).toEqual(['A', 'B'])
    expect(titles('lesson', 'b')).toEqual(['Quiz A', 'C'])
    expect(titles('lesson', 'c')).toEqual(['B', undefined])
    expect(titles('lesson', 'gone')).toEqual([undefined, undefined])
  })
})
