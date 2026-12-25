import { expect, it } from 'vitest'
import { studyRhythm } from './study-rhythm'

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()

it('groups activity by local day, oldest first, and totals only the visible days', () => {
  const rhythm = studyRhythm(
    [
      { kind: 'lesson', at: at(23, 23) },
      { kind: 'quiz', at: at(23, 0) },
      { kind: 'lesson', at: at(21, 9) },
      { kind: 'lesson', at: at(20, 23) },
    ],
    new Date(2026, 11, 23, 12),
    3,
  )
  expect(
    rhythm.days.map(({ date, lessons, quizzes }) => [date.getDate(), lessons, quizzes]),
  ).toEqual([
    [21, 1, 0],
    [22, 0, 0],
    [23, 1, 1],
  ])
  expect(rhythm).toMatchObject({ lessons: 2, quizzes: 1, activeDays: 2, busiest: 2 })
})
