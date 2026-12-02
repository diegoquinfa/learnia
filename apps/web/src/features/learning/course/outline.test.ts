import { describe, expect, it } from 'vitest'
import { adjacentSteps, courseSteps, type OutlineModule } from './outline'

const modules: OutlineModule[] = [
  {
    id: 'm1',
    title: 'One',
    lessons: [
      { id: 'a', title: 'A', quiz: { title: 'Quiz A' } },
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

  it('moves between lessons, quizzes and modules', () => {
    expect(titles('lesson', 'a')).toEqual([undefined, 'Quiz A'])
    expect(titles('quiz', 'a')).toEqual(['A', 'B'])
    expect(titles('lesson', 'b')).toEqual(['Quiz A', 'C'])
    expect(titles('lesson', 'c')).toEqual(['B', undefined])
    expect(titles('lesson', 'gone')).toEqual([undefined, undefined])
  })
})
