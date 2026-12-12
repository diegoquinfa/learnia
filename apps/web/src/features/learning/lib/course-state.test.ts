import { describe, expect, it } from 'vitest'
import { courseState } from './course-state'

const course = (completedCount: number, totalLessons: number, lastActivityAt: string | null) => ({
  completedCount,
  totalLessons,
  lastActivityAt,
})

describe('course state', () => {
  it('is completed only when the course has lessons and all of them are done', () => {
    expect(courseState(course(3, 3, '2026-12-01T00:00:00.000Z'))).toBe('completed')
    expect(courseState(course(4, 3, null))).toBe('completed')
    expect(courseState(course(0, 0, null))).toBe('notStarted')
  })

  it('is started when a lesson is done or there was activity', () => {
    expect(courseState(course(1, 3, null))).toBe('started')
    expect(courseState(course(0, 3, '2026-12-01T00:00:00.000Z'))).toBe('started')
    expect(courseState(course(0, 0, '2026-12-01T00:00:00.000Z'))).toBe('started')
  })

  it('is not started with no completed lessons and no activity', () => {
    expect(courseState(course(0, 3, null))).toBe('notStarted')
  })
})
