import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { courseQuery, forgetCourse, overviewQuery, progressQuery } from './courses.queries'
import { learningKeys } from './learning.keys'
import { noteQuery } from './lessons.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('puts overview and course progress under the learning key and encodes course IDs', async () => {
  const client = new QueryClient()
  const id = 'course/one?#'
  vi.mocked(api.get).mockResolvedValue({})

  expect(learningKeys.all).toEqual(['learning'])
  expect(overviewQuery.queryKey).toEqual([...learningKeys.all, 'overview'])
  expect(courseQuery(id).queryKey).toEqual([...learningKeys.all, 'course', id])
  expect(progressQuery(id).queryKey).toEqual([...courseQuery(id).queryKey, 'progress'])
  await client.fetchQuery(courseQuery(id))
  await client.fetchQuery(progressQuery(id))
  expect(api.get).toHaveBeenNthCalledWith(1, '/courses/course%2Fone%3F%23')
  expect(api.get).toHaveBeenNthCalledWith(2, '/courses/course%2Fone%3F%23/progress')
})

it('forgets the departed course subtree and invalidates only the overview', async () => {
  const client = new QueryClient()
  const departed = [
    courseQuery('left').queryKey,
    progressQuery('left').queryKey,
    noteQuery('left', 'lesson').queryKey,
  ]
  const overview = overviewQuery.queryKey
  const unrelated = [courseQuery('stayed').queryKey, ['studio', 'courses']]
  for (const key of [...departed, overview, ...unrelated]) client.setQueryData(key, {})

  await forgetCourse(client, 'left')

  for (const key of departed) expect(client.getQueryState(key)).toBeUndefined()
  expect(client.getQueryState(overview)?.isInvalidated).toBe(true)
  for (const key of unrelated) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})
