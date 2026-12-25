import { expect, it } from 'vitest'
import { courseMap } from './course-map'

it('numbers lessons by module and gives each one its ring', () => {
  const lesson = (id: string) => ({ id, title: id.toUpperCase() })
  const map = courseMap(
    [{ lessons: [lesson('a'), lesson('b')] }, { lessons: [] }, { lessons: [lesson('c')] }],
    {
      completedLessonIds: ['a'],
      next: { kind: 'lesson', lessonId: 'b', title: 'B' },
    },
  )
  expect(map.lessons.map(({ number, title }) => `${number} ${title}`)).toEqual([
    '1.1 A',
    '1.2 B',
    '3.1 C',
  ])
  expect(map.rings).toEqual(['done', 'next', 'todo'])
})
