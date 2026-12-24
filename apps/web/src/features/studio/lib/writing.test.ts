import { expect, it } from 'vitest'
import { writingState } from './writing'

const lesson = (id: string, hasContent = false) => ({
  id,
  title: id,
  position: 0,
  hasContent,
  quiz: null,
})

it('separates what is left to write from what is ready to publish', () => {
  const state = writingState(
    [
      {
        id: 'm',
        title: 'm',
        position: 0,
        lessons: [
          lesson('empty'),
          lesson('mine', true),
          lesson('queued'),
          lesson('failed'),
          lesson('failed-then-mine', true),
          lesson('ready'),
          lesson('ready-over-mine', true),
        ],
      },
    ],
    {
      available: true,
      lessons: [
        { lessonId: 'queued', status: 'queued', hasQuiz: false },
        { lessonId: 'failed', status: 'failed', hasQuiz: false },
        { lessonId: 'failed-then-mine', status: 'failed', hasQuiz: false },
        { lessonId: 'ready', status: 'ready', hasQuiz: true },
        { lessonId: 'ready-over-mine', status: 'ready', hasQuiz: true },
      ],
    },
  )
  const ids = (lessons: Array<{ id: string }>) => lessons.map(({ id }) => id)
  expect(ids(state.toWrite)).toEqual(['empty', 'failed'])
  expect(ids(state.failed)).toEqual(['failed'])
  expect(state.status.has('failed-then-mine')).toBe(false)
  expect(ids(state.pending)).toEqual(['queued'])
  expect(ids(state.ready)).toEqual(['ready', 'ready-over-mine'])
  expect(ids(state.publishable)).toEqual(['ready'])
})
