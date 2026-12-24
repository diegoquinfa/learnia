import { describe, expect, it } from 'vitest'
import { courseState, currentCourse } from './course-state'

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

const overview = (id: string, next: object | null, lastActivityAt: string | null) => ({
  id,
  next,
  lastActivityAt,
})

describe('currentCourse', () => {
  it('opens the latest course in progress, skipping finished ones', () => {
    const courses = [
      overview('old', {}, '2026-01-01'),
      overview('recent', {}, '2026-02-01'),
      overview('done', null, '2026-03-01'),
    ]
    expect(currentCourse(courses)?.id).toBe('recent')
  })

  it('falls back to the first with something left, then to none', () => {
    const done = overview('done', null, '2026-03-01')
    expect(currentCourse([done, overview('new', {}, null)])?.id).toBe('new')
    expect(currentCourse([done])).toBeUndefined()
  })
})
