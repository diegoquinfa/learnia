import { QueryClient, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { inviteKeys } from '#/shared/invites'
import { allCoursesQuery, courseQuery, myCoursesQuery, useRefresh } from './courses.queries'
import { lessonQuery } from './lessons.queries'
import { membersQuery } from './members.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
}))

it('fetches my courses', async () => {
  const data = { courses: [] }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(myCoursesQuery.queryKey).toEqual(['studio', 'courses'])
  await expect(new QueryClient().fetchQuery(myCoursesQuery)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/courses')
})

it('fetches all courses under a distinct cache key', async () => {
  const data = { courses: [] }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(allCoursesQuery.queryKey).toEqual(['studio', 'courses', 'all'])
  await expect(new QueryClient().fetchQuery(allCoursesQuery)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/courses?scope=all')
})

it('keeps the raw course ID in the cache key and encodes it in the request path', async () => {
  const query = courseQuery('course/one?#%')
  const data = { modules: [] }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(query.queryKey).toEqual(['studio', 'course', 'course/one?#%'])
  await expect(new QueryClient().fetchQuery(query)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/courses/course%2Fone%3F%23%25')
})

it('refreshes only Studio, Learning, and the session', async () => {
  const client = new QueryClient()
  vi.mocked(useQueryClient).mockReturnValue(client)

  const affected: QueryKey[] = [
    myCoursesQuery.queryKey,
    allCoursesQuery.queryKey,
    courseQuery('course-1').queryKey,
    lessonQuery('course-1', 'lesson-1').queryKey,
    membersQuery('course-1').queryKey,
    ['learning', 'course', 'course-1'],
    meQuery.queryKey,
  ]
  const unaffected = [['admin', 'users'], inviteKeys.course('course-1')]
  for (const key of [...affected, ...unaffected]) client.setQueryData(key, {})

  await useRefresh()()

  for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of unaffected) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})
