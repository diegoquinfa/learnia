import { describe, expect, it } from 'vitest'
import { studyDesk } from './study-desk'

function course(id: string, nextTitle: string | null, totalLessons = 3) {
  return {
    id,
    totalLessons,
    next: nextTitle ? { kind: 'lesson' as const, lessonId: id, title: nextTitle } : null,
  }
}

describe('study desk', () => {
  it('picks the first active course as the main one and queues the rest', () => {
    const desk = studyDesk([
      course('done', null),
      course('main', 'Next step'),
      course('queued', 'Later step'),
    ])
    expect(desk.main?.id).toBe('main')
    expect(desk.queue.map((item) => item.id)).toEqual(['queued'])
  })

  it('caps the queue at four and skips finished courses', () => {
    const desk = studyDesk([
      course('a', 'A'),
      course('done', null),
      course('b', 'B'),
      course('c', 'C'),
      course('d', 'D'),
      course('e', 'E'),
      course('f', 'F'),
    ])
    expect(desk.main?.id).toBe('a')
    expect(desk.queue.map((item) => item.id)).toEqual(['b', 'c', 'd', 'e'])
  })

  it('reports no main course when nothing is active', () => {
    const desk = studyDesk([course('done', null)])
    expect(desk.main).toBeNull()
    expect(desk.queue).toEqual([])
    expect(desk.hasLessons).toBe(true)
  })

  it('distinguishes courses without lessons from an empty list', () => {
    expect(studyDesk([course('empty', null, 0)]).hasLessons).toBe(false)
    expect(studyDesk([])).toEqual({ main: null, queue: [], hasLessons: false })
  })
})
