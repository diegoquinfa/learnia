import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { lessonQuery } from './lessons.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('keeps raw IDs in the lesson cache key and encodes both request path segments', async () => {
  const query = lessonQuery('course/one', 'lesson?#%')
  const data = { id: 'lesson?#%' }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(query.queryKey).toEqual(['studio', 'lesson', 'course/one', 'lesson?#%'])
  await expect(new QueryClient().fetchQuery(query)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/courses/course%2Fone/lessons/lesson%3F%23%25')
})
