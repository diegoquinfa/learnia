import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { inviteKeys } from '#/shared/invites'
import { invitesQuery, membersQuery } from './members.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('keeps the raw course ID in the member cache key and encodes it in the request path', async () => {
  const query = membersQuery('course/&?')
  const data = { members: [] }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(query.queryKey).toEqual(['studio', 'members', 'course/&?'])
  await expect(new QueryClient().fetchQuery(query)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/courses/course%2F%26%3F/members')
})

it('uses the shared course invite key and encodes the course ID in the search parameter', async () => {
  const query = invitesQuery({ courseId: 'course/&?' })
  const data = { invites: [] }
  vi.mocked(api.get).mockResolvedValueOnce(data)

  expect(query.queryKey).toEqual(inviteKeys.course('course/&?'))
  await expect(new QueryClient().fetchQuery(query)).resolves.toEqual(data)
  expect(api.get).toHaveBeenLastCalledWith('/invites?courseId=course%2F%26%3F')
})
