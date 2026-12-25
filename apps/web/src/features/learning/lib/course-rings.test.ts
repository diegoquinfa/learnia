import { describe, expect, it } from 'vitest'
import { contourPath, courseRings, foldRings, ringOf } from './course-rings'

describe('course rings', () => {
  it('draws one ring per lesson, in its real state', () => {
    const next = { kind: 'lesson' as const, lessonId: 'b', title: 'B' }
    expect(courseRings([true, false, true, false], next)).toEqual(['done', 'next', 'done', 'todo'])
  })

  it('keeps a finished lesson done while its quiz is the next step', () => {
    const next = { kind: 'quiz' as const, lessonId: 'a', title: 'Quiz' }
    expect(courseRings([true, false], next)).toEqual(['done', 'todo'])
    expect(courseRings([true, true], null)).toEqual(['done', 'done'])
  })

  it('folds long courses without claiming unfinished lessons', () => {
    expect(foldRings(['done', 'done', 'done', 'next', 'todo', 'todo'], 3)).toEqual([
      'done',
      'next',
      'todo',
    ])
    expect(foldRings(['done', 'todo', 'done', 'done'], 2)).toEqual(['todo', 'done'])
    expect(foldRings(['done', 'todo'], 10)).toEqual(['done', 'todo'])
    expect(foldRings([], 10)).toEqual([])
  })

  it('finds the folded ring of every lesson', () => {
    expect([0, 1, 2, 3, 4].map((lesson) => ringOf(lesson, 5, 2))).toEqual([0, 0, 0, 1, 1])
    expect(ringOf(4, 5, 10)).toBe(4)
  })

  it('gives each course its own stable shape', () => {
    expect(contourPath('a')).toBe(contourPath('a'))
    expect(contourPath('a')).not.toBe(contourPath('b'))
    expect(contourPath('a')).not.toContain('NaN')
  })
})
